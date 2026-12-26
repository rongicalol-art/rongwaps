import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ActionButton, AppIcon, Avatar, PlayfulNavIcon, SmartSentence, useReadingStyle } from '../../../lib/widgets';
import { useAppStore } from '../../../store/useAppStore';
import { CHAT_MAX, chatText, nextChatRate, type ChatRate, type ChatMessage, type MentionNotice } from '../../../../shared/lobby';
import { maskChat } from '../../../../shared/nameFilter';
import { loadThread, markThreadRead, sendDirect } from '../friendsController';
import { updateOpen } from '../socialUpdate';
import type { ReportPlace } from '../../../services/safetyService';
import { lobby } from '../lobbyController';
import { joinRace, markPartyChatRead, partySend } from '../raceController';
import { useSocialIdentity } from '../useSocialLifecycle';
import { describeSelection, linePhoto } from '../socialText';
import { EmptyNote } from './SocialBits';
import { updateMentionTokens, type MentionToken } from '../mentionTokens';
import { openSafety } from '../safety';
import { useClassmates, useCurrentLesson, useLessonTotal } from '../useClassmates';
import { GLOBAL_CHAT, type Person } from '../../../../shared/lobby';
import { socialColor, type SocialColor } from '../../../../shared/quizRace';

const HAN = /\p{Script=Han}/u;
/** The @everyone choice in the class chat's mention list (its token id is never an account). */
const EVERYONE: Person = { u: '*', n: 'everyone', c: 'ink', l: null, a: null };
/** A message of only a few emoji shows large, without a bubble. */
const EMOJI_ONLY = /^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\uFE0F|\u200D){1,8}$/u;

const clock = (ts: number) => new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
function dayLabel(ts: number) {
  const day = new Date(ts).setHours(0, 0, 0, 0);
  const today = new Date().setHours(0, 0, 0, 0);
  if (day === today) return 'Today';
  if (today - day <= 86_400_000 * 1.5) return 'Yesterday';
  return new Date(ts).toLocaleDateString([], { month: 'short', day: 'numeric' });
}

/** Where a writer was: "Lesson 3", with the book when it isn't the reader's ("Book 1 · Lesson 14"). */
function whereTag(lesson: number, myBook: number) {
  const book = Math.floor(lesson / 100);
  const label = lesson % 100 === 0 ? 'Introduction' : `Lesson ${lesson % 100}`;
  return book === myBook ? label : `Book ${book} · ${label}`;
}

/** Consecutive lines from one person share one face and name; a new day gets its own label; `newFrom` gets the New line. */
function groups(messages: ChatMessage[], newFrom: number | null | undefined) {
  const out: Array<{ key: string | number; u: string; n: string; c: ChatMessage['c']; i?: string; w?: number; lines: ChatMessage[] } | { key: number; room: ChatMessage } | { key: string; day: string } | { key: string; fresh: true }> = [];
  let lastDay = '';
  for (const message of messages) {
    if (message.id === newFrom) out.push({ key: 'new', fresh: true });
    const day = dayLabel(message.ts);
    if (day !== lastDay) { out.push({ key: `day-${message.id}`, day }); lastDay = day; }
    if (message.r) { out.push({ key: message.id, room: message }); continue; }
    const last = out[out.length - 1];
    if (last && 'lines' in last && last.u === message.u) last.lines.push(message);
    else out.push({ key: message.id, u: message.u, n: message.n, c: message.c, i: message.i, w: message.w, lines: [message] });
  }
  return out;
}

/** The same bounded message UI serves the class chat, private conversations and party chat. */
export function ChatThread() {
  const chat = useAppStore(state => state.socialChat?.lesson === GLOBAL_CHAT ? state.socialChat.messages : null);
  const more = useAppStore(state => !!state.socialChat?.more);
  const ready = useAppStore(state => state.socialStatus === 'live');
  // @mentions reach people online now.
  const current = useCurrentLesson();
  const { classmates } = useClassmates(useAppStore(state => state.socialPeople), useAppStore(state => state.socialOnline), current, useLessonTotal(current));
  return <MessageThread chat={chat} ready={ready} candidates={classmates} everyone send={(text, mentions, all) => lobby.say(GLOBAL_CHAT, text, mentions, all)} report={id => { lobby.report(id); }}
    onTop={more && updateOpen() ? lobby.older : undefined} />;
}

/** A private conversation with a friend (stored in the database; the Lobby only pings). */
export function DirectThread({ friend }: { friend: { u: string; n: string; c: SocialColor; i?: string } }) {
  const self = useAppStore(state => state.currentUser?.id ?? state.socialMe);
  const identity = useSocialIdentity();
  const thread = useAppStore(state => state.socialThreads[friend.u]);
  useEffect(() => { void loadThread(friend.u); }, [friend.u]);
  const lastId = thread?.messages.at(-1)?.id;
  useEffect(() => {
    if (lastId === undefined) return;
    const mark = () => { if (document.visibilityState === 'visible') void markThreadRead(friend.u); };
    mark();
    document.addEventListener('visibilitychange', mark);
    return () => document.removeEventListener('visibilitychange', mark);
  }, [friend.u, lastId]);
  const chat = useMemo<ChatMessage[] | null>(() => thread ? thread.messages.map(line => {
    const mine = line.from === self;
    return { id: line.id, l: -1, u: line.from, n: mine ? identity.name : friend.n, c: mine ? socialColor(identity.color) : friend.c, t: line.t, ts: line.ts, ...(!mine && friend.i ? { i: friend.i } : {}) };
  }) : null, [thread, self, identity.name, identity.color, friend.n, friend.c, friend.i]);
  return <MessageThread chat={chat} ready place="message" candidates={[]} send={text => sendDirect(friend.u, maskChat(text))} report={() => {}}
    onTop={thread?.more ? () => { void loadThread(friend.u, true); } : undefined} empty={`You and ${friend.n} are friends. Say hi.`} />;
}

export function PartyChatThread() {
  const chat = useAppStore(state => state.socialPartyChat?.code === state.race?.code ? state.socialPartyChat?.messages ?? null : null);
  const ready = useAppStore(state => state.raceStatus === 'live');
  const race = useAppStore(state => state.race);
  const lastId = chat?.[chat.length - 1]?.id;
  useEffect(() => {
    if (!race?.code) return;
    const mark = () => { if (document.visibilityState === 'visible') markPartyChatRead(race.code); };
    mark();
    document.addEventListener('visibilitychange', mark);
    return () => document.removeEventListener('visibilitychange', mark);
  }, [race?.code, lastId]);
  const candidates: Person[] = (race?.players ?? []).filter(player => !player.left).map(player => ({ u: player.id, n: player.name, c: socialColor(player.color), l: null, a: null, i: player.image }));
  return <MessageThread chat={chat} ready={ready} candidates={candidates} place="party" send={(text, mentions) => partySend({ type: 'chat', text, mentions })} report={id => { partySend({ type: 'chat-report', id }); }} />;
}

/** `place`: the class chat ('chat'), a private conversation ('message') or a party; `onTop`: load older lines. */
function MessageThread({ chat, ready, candidates, place = 'chat', everyone = false, send, report, onTop, empty = 'Say hi to everyone.' }: {
  chat: ChatMessage[] | null; ready: boolean; candidates: Person[]; place?: Exclude<ReportPlace, 'profile'>; everyone?: boolean;
  /** false: not connected (nothing sent). A private message answers later; if it's refused the text comes back. */
  send: (text: string, mentions: string[], all: boolean) => boolean | Promise<boolean>; report: (id: number) => void; onTop?: () => void; empty?: string;
}) {
  const zhuyin = useReadingStyle() === 'zhuyin';
  const party = place === 'party';
  const classChat = place === 'chat';
  const me = useAppStore((state) => state.socialMe);
  const myBook = useAppStore((state) => state.activeBookId);
  const racePending = useAppStore((state) => state.racePending);
  const identity = useSocialIdentity();
  const target = useAppStore(state => state.socialMentionTarget);
  const [open, setOpen] = useState<number | null>(null);
  const [draft, setDraft] = useState('');
  const [tokens, setTokens] = useState<MentionToken[]>([]);
  const [caret, setCaret] = useState(0);
  const [choice, setChoice] = useState(0);
  const [dismissed, setDismissed] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLDivElement>(null);
  const edit = useRef<{ start: number; end: number; inputType: string } | undefined>(undefined);
  const composing = useRef(false);
  const compositionEndedAt = useRef(0);
  const scroller = useRef<HTMLDivElement>(null);
  const mentions = useAppStore(state => state.socialMentions);
  const channel = useAppStore(state => state.socialChat?.lesson);
  const raceCode = useAppStore(state => state.race?.code);
  // Mentions already read when the thread opened are old news; unread ones and any that arrive later get the jump chip.
  const oldMentions = useRef<Set<string> | null>(null);
  oldMentions.current ??= new Set(mentions.filter(item => item.read).map(item => item.key));
  const seenMentions = useRef<Set<string>>(new Set());
  const [aboveMention, setAboveMention] = useState<MentionNotice | null>(null);
  const [flash, setFlash] = useState<number | null>(null);
  const scrolledTarget = useRef<string | null>(null);
  const rate = useRef<ChatRate | null>(null);
  const targetLine = target && place !== 'message' && (party ? target.room && target.room === useAppStore.getState().race?.code : !target.room && target.channel === useAppStore.getState().socialChat?.lesson) ? target.message : null;
  const blocks = useAppStore(state => state.socialBlocks);
  const saved = useAppStore(state => state.socialSaved);
  const blockedIds = useMemo(() => (blocks?.length ? new Set(blocks.map(person => person.u)) : null), [blocks]);
  const visible = useMemo(() => {
    const all = targetLine && chat && !chat.some(line => line.id === targetLine.id) ? [targetLine, ...chat] : chat ?? [];
    // The Lobby already leaves blocked people out; this also covers party rooms and the moment before it catches up.
    return blockedIds ? all.filter(line => !blockedIds.has(line.u)) : all;
  }, [targetLine, chat, blockedIds]);
  // Class chat: the New line sits before the first line from someone else that arrived after the last visit.
  const [newFrom, setNewFrom] = useState<number | null | undefined>(undefined);
  useLayoutEffect(() => {
    if (!classChat || newFrom !== undefined || !chat) return;
    const read = useAppStore.getState().socialChatRead;
    setNewFrom(chat.find(line => line.id > read && line.u !== me && (line.t || line.r))?.id ?? null);
  }, [classChat, newFrom, chat, me]);
  // Seen while on screen: the count clears and the Lobby keeps the spot for every device.
  const lastId = chat?.[chat.length - 1]?.id;
  useEffect(() => {
    if (!classChat || newFrom === undefined || !chat) return;
    const mark = () => {
      if (document.visibilityState !== 'visible') return;
      if (lastId !== undefined) lobby.markChatRead(lastId);
      else if (useAppStore.getState().socialChatUnread > 0) useAppStore.getState().setSocial({ socialChatUnread: 0 });
    };
    mark();
    document.addEventListener('visibilitychange', mark);
    return () => document.removeEventListener('visibilitychange', mark);
  }, [classChat, newFrom, chat, lastId]);
  const prefix = draft.slice(0, caret);
  const match = /(?:^|\s)@([^@\s]*)$/.exec(prefix);
  const mentionQuery = match?.[1]?.toLocaleLowerCase() ?? null;
  const people = useMemo(() => new Map(candidates.map(person => [person.u, person])), [candidates]);
  const suggestions = useMemo(
    () => (mentionQuery !== null && !dismissed && !composing.current
      ? [...(everyone && EVERYONE.n.startsWith(mentionQuery) ? [EVERYONE] : []), ...[...people.values()].filter(person => person.u !== me && person.n.toLocaleLowerCase().includes(mentionQuery))].slice(0, 8)
      : []),
    [mentionQuery, dismissed, people, me, everyone],
  );
  const select = (person: Person) => {
    if (!match) return;
    const start = caret - match[1].length - 1;
    const text = `@${person.n}`;
    const next = `${draft.slice(0, start)}${text} ${draft.slice(caret)}`;
    setTokens([...updateMentionTokens(draft, next, tokens), { id: person.u, start, end: start + text.length, text }]);
    setDraft(next); setCaret(start + text.length + 1); setDismissed(true);
    requestAnimationFrame(() => { input.current?.focus(); input.current?.setSelectionRange(start + text.length + 1, start + text.length + 1); });
  };

  useEffect(() => { picker.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }); }, [choice, suggestions.length]);

  // "Mention" on a classmate's profile opens chat with their name already in the composer.
  const mentionDraft = useAppStore(state => state.socialMentionDraft);
  useEffect(() => {
    if (!mentionDraft || !classChat) return;
    useAppStore.getState().setSocial({ socialMentionDraft: null });
    const text = `@${mentionDraft.n}`;
    setDraft(`${text} `); setTokens([{ id: mentionDraft.u, start: 0, end: text.length, text }]); setCaret(text.length + 1); setDismissed(true);
    requestAnimationFrame(() => { input.current?.focus(); input.current?.setSelectionRange(text.length + 1, text.length + 1); });
  }, [mentionDraft, classChat]);
  // Online people open with where they are; after the privacy update anyone in the chat opens, offline too.
  const visit = (u: string) => {
    const line = visible.find(item => item.u === u);
    const person = people.get(u) ?? (line && updateOpen() ? { u, n: line.n, c: line.c, l: null, a: null, ...(line.i ? { i: line.i } : {}) } : undefined);
    if (person) useAppStore.getState().setSocial({ socialPanel: { kind: 'people', tab: 'online', visit: person } });
  };

  // Opens at the New line (or the bottom); afterwards new lines scroll into view only while the reader is at the
  // bottom, and older lines loaded above keep the reader's place.
  const pinned = useRef(true);
  const placedNew = useRef(false);
  const shown = useRef<{ first?: number; height: number }>({ height: 0 });
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const before = shown.current;
    shown.current = { first: visible[0]?.id, height: el.scrollHeight };
    if (before.first !== undefined && visible[0]?.id !== before.first && visible.some(line => line.id === before.first)) {
      el.scrollTop += el.scrollHeight - before.height;
      return;
    }
    if (targetLine && target && scrolledTarget.current !== target.key) {
      el.querySelector(`[data-message-id="${targetLine.id}"]`)?.scrollIntoView({ block: 'center' });
      scrolledTarget.current = target.key;
      return;
    }
    if (targetLine) return;
    scrolledTarget.current = null;
    const line = newFrom && !placedNew.current ? el.querySelector('[data-new-line]') : null;
    if (line) {
      placedNew.current = true;
      el.scrollTop += line.getBoundingClientRect().top - el.getBoundingClientRect().top - 12;
      pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    } else if (pinned.current || visible[visible.length - 1]?.u === me) el.scrollTop = el.scrollHeight;
    shown.current.height = el.scrollHeight;
  }, [visible, targetLine, target, newFrom, me]);

  const checkMentions = () => {
    const el = scroller.current;
    if (!el || place === 'message') return;
    const top = el.getBoundingClientRect().top;
    const bottom = el.getBoundingClientRect().bottom;
    let above: MentionNotice | null = null;
    for (const item of mentions) {
      if (oldMentions.current?.has(item.key) || seenMentions.current.has(item.key)) continue;
      if (party ? item.room !== raceCode : item.room || item.channel !== channel) continue;
      const node = el.querySelector(`[data-message-id="${item.message.id}"]`);
      if (!node) continue;
      const rect = node.getBoundingClientRect();
      if (rect.bottom <= top + 4) above = item;
      else if (rect.top < bottom) seenMentions.current.add(item.key);
    }
    setAboveMention(above);
  };
  useEffect(checkMentions, [mentions, visible.length, channel, party, place, raceCode]);

  const jumpToMention = (item: MentionNotice) => {
    const node = scroller.current?.querySelector(`[data-message-id="${item.message.id}"]`);
    node?.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    seenMentions.current.add(item.key);
    setAboveMention(null);
    setFlash(item.message.id);
    window.setTimeout(() => setFlash(null), 1400);
  };

  const say = (text: string) => {
    const value = chatText(text);
    if (!value || !ready) return;
    const next = nextChatRate(rate.current, value, Date.now());
    if (!next) { useAppStore.getState().showFeedbackToast('Please wait before sending another message.'); return; }
    const picked = [...new Set(tokens.filter(token => draft.slice(token.start, token.end) === token.text).map(token => token.id))];
    const sent = send(value, picked.filter(id => id !== EVERYONE.u), picked.includes(EVERYONE.u));
    if (sent === false) { useAppStore.getState().showFeedbackToast('Reconnecting. Try again in a moment.'); return; }
    rate.current = next;
    setDraft(''); setTokens([]); setCaret(0); setDismissed(false);
    if (sent !== true) void sent.then(ok => { if (!ok) setDraft(current => current || value); });
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="relative flex min-h-0 flex-1 flex-col">
      {aboveMention && (
        <div className="pointer-events-none absolute inset-x-0 top-2 z-10 flex justify-center">
          <ActionButton size="sm" variant="primary" className="pointer-events-auto" onClick={() => jumpToMention(aboveMention)}>
            <AppIcon name="back" size={16} className="rotate-90" />Mentioned by {aboveMention.message.n}
          </ActionButton>
        </div>
      )}
      <div ref={scroller} onScroll={() => { const el = scroller.current; if (el) { pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; if (el.scrollTop < 80) onTop?.(); } checkMentions(); }} className="min-h-0 flex-1 flex flex-col overflow-y-auto overscroll-contain pb-3 pr-2 pt-4 custom-scrollbar [mask-image:linear-gradient(to_bottom,transparent,black_1rem)]">
        {chat === null ? <EmptyNote>Loading messages…</EmptyNote> : visible.length === 0 ? <EmptyNote>{empty}</EmptyNote> : (
          <div className="mt-auto flex flex-col gap-4">
            {groups(visible, newFrom).map((group) => 'fresh' in group ? (
              <div key={group.key} data-new-line className="flex items-center gap-3 text-xs font-black text-brand-primary-text">
                <span aria-hidden className="h-0.5 flex-1 rounded-full bg-brand-primary-soft-edge" />New<span aria-hidden className="h-0.5 flex-1 rounded-full bg-brand-primary-soft-edge" />
              </div>
            ) : 'day' in group ? (
              <p key={group.key} className="self-center text-xs font-extrabold text-ui-muted">{group.day}</p>
            ) : 'room' in group ? (
              <div key={group.key} className="flex items-center gap-3 rounded-feature border-2 border-brand-primary-soft-edge bg-brand-primary-soft py-3 pl-3.5 pr-3">
                <PlayfulNavIcon name="challenge" className="h-7 w-7" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-base font-black text-ui-ink-strong">{group.room.u === me ? 'You' : group.room.n} opened a room</span>
                  <span className="block truncate text-sm font-extrabold text-ui-ink-strong">{describeSelection(group.room.r!.selection)}</span>
                </span>
                {group.room.u !== me && group.room.r!.joinable && (
                  <ActionButton size="sm" variant="primary" loading={racePending} loadingLabel="Join" onClick={() => { void joinRace(identity, group.room.r!.code); }}>Join</ActionButton>
                )}
              </div>
            ) : (
              <div key={group.key} className={`flex flex-col gap-0.5 ${group.u === me ? 'items-end' : 'items-start'}`}>
                {group.u !== me && place !== 'message' && <span className="mb-0.5 ml-14 max-w-[80%] truncate text-xs font-extrabold text-ui-muted-strong">{group.n}{group.w !== undefined && <span className="font-bold text-ui-muted"> · {whereTag(group.w, myBook)}</span>}</span>}
                {group.lines.map((line, index) => {
                  const mine = line.u === me;
                  const isOpen = open === line.id;
                  // Lines in a run tuck their corners toward the sender, so the run reads as one block.
                  const first = index === 0;
                  const last = index === group.lines.length - 1;
                  const tuck = mine
                    ? `${first ? '' : 'rounded-tr-xs'} ${last ? '' : 'rounded-br-xs'}`
                    : `${first ? '' : 'rounded-tl-xs'} ${last ? '' : 'rounded-bl-xs'}`;
                  // The face sits beside the run's last line, so opening a line's help never moves it.
                  const face = !last ? <span aria-hidden className="w-8 shrink-0" />
                    : !classChat ? <Avatar name={group.n} color={group.c} size="md" src={linePhoto(group, saved)} />
                    : <button type="button" onClick={() => visit(group.u)} aria-label={`Visit ${group.n}'s profile`} className="shrink-0 rounded-full outline-none focus-ring"><Avatar name={group.n} color={group.c} size="md" src={linePhoto(group, saved)} /></button>;
                  const emoji = EMOJI_ONLY.test(line.t.replace(/\s/g, ''));
                  const time = last && <span className="shrink-0 pb-1.5 text-xs font-bold text-ui-muted">{clock(line.ts)}</span>;
                  return (
                    <div key={line.id} data-message-id={line.id} className={`flex flex-col ${mine ? 'max-w-[calc(80%+3rem)] items-end' : 'max-w-[calc(80%+5.5rem)] items-start'}`}>
                      <div className="flex max-w-full items-end gap-2">
                        {mine ? time : face}
                        <button
                          type="button"
                          translate="no"
                          onClick={() => setOpen(isOpen ? null : line.id)}
                          className={`min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere] text-left focus-ring font-chinese ${emoji ? 'px-0.5 text-4xl leading-tight' : `rounded-control ${tuck} border-2 border-b-4 px-3.5 py-1.5 text-base font-semibold leading-snug ${mine ? 'border-brand-primary-edge bg-brand-primary text-brand-on-primary' : 'border-ui-border bg-ui-surface text-ui-ink-strong'}`} ${targetLine?.id === line.id || flash === line.id ? 'rounded-control outline-2 outline-offset-2 outline-brand-primary' : 'outline-none'}`}
                        >
                          {isOpen && HAN.test(line.t) && !mine ? <SmartSentence text={line.t} className="font-chinese" /> : line.t}
                        </button>
                        {!mine && time}
                      </div>
                      {isOpen && !mine && (
                        <div className="mb-1 ml-14 mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs font-extrabold text-ui-muted [&>*]:whitespace-nowrap">
                          {HAN.test(line.t) && <span>{zhuyin ? 'Tap a word for zhuyin' : 'Tap a word for pinyin'}</span>}
                          <button type="button" className="outline-none hover:text-ui-ink focus-ring-inline" onClick={() => { report(line.id); setOpen(null); openSafety({ kind: 'report', person: { u: line.u, n: line.n, c: line.c }, place, message: line.t, messageId: line.id, photo: line.i }); }}>Report</button>
                          <button type="button" className="outline-none hover:text-ui-ink focus-ring-inline" onClick={() => { setOpen(null); openSafety({ kind: 'block', person: { u: line.u, n: line.n, c: line.c }, place }); }}>Block</button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </div>
      </div>
      <div className="relative flex flex-col gap-1.5 pt-2">
        {suggestions.length > 0 && <div role="listbox" ref={picker} id="mention-suggestions" aria-label="Mention someone" className="absolute bottom-full left-0 right-0 z-popover mb-2 max-h-60 overflow-y-auto rounded-control border-2 border-ui-border bg-ui-surface p-1">
          {suggestions.map((person, index) => <button key={person.u} id={`mention-option-${index}`} type="button" role="option" aria-selected={index === choice % suggestions.length} onMouseDown={event => event.preventDefault()} onClick={() => select(person)} className={`flex w-full items-center gap-2 rounded-control px-3 py-2 text-left font-bold text-ui-ink-strong ${index === choice % suggestions.length ? 'bg-brand-primary-soft' : 'hover:bg-ui-canvas'}`}>{person === EVERYONE ? <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-ui-hover text-ui-muted-strong"><AppIcon name="family" size={16} /></span> : <Avatar name={person.n} color={person.c} size="sm" src={person.i} />}<span>{person.n}</span>{person === EVERYONE && <span className="text-xs text-ui-muted">The whole class</span>}{suggestions.filter(other => other.n === person.n).length > 1 && <span className="text-xs text-ui-muted">Classmate {suggestions.filter(other => other.n === person.n).findIndex(other => other.u === person.u) + 1}</span>}</button>)}
        </div>}
        {!ready && <p role="status" className="text-center text-xs font-bold text-ui-muted-strong">Reconnecting…</p>}
        <form className="flex items-center gap-2 rounded-control border-2 border-ui-border bg-ui-surface py-1 pl-4 pr-1 focus-within:border-brand-primary" onSubmit={(event) => { event.preventDefault(); if (!composing.current && Date.now() - compositionEndedAt.current > 100) say(draft); }}>
          <input
            ref={input}
            role="combobox"
            aria-expanded={suggestions.length > 0}
            aria-controls={suggestions.length ? "mention-suggestions" : undefined}
            aria-activedescendant={suggestions.length ? `mention-option-${choice % suggestions.length}` : undefined}
            value={draft}
            onChange={(event) => { const next = event.target.value; setTokens(updateMentionTokens(draft, next, tokens, edit.current)); edit.current = undefined; setDraft(next); setCaret(event.target.selectionStart ?? next.length); setChoice(0); setDismissed(false); }}
            onSelect={event => setCaret(event.currentTarget.selectionStart ?? 0)}
            onBeforeInput={event => { edit.current = { start: event.currentTarget.selectionStart ?? 0, end: event.currentTarget.selectionEnd ?? 0, inputType: (event.nativeEvent as InputEvent).inputType ?? '' }; }}
            onCompositionStart={() => { composing.current = true; }}
            onCompositionEnd={() => { composing.current = false; compositionEndedAt.current = Date.now(); }}
            onKeyDown={event => {
              edit.current = { start: event.currentTarget.selectionStart ?? 0, end: event.currentTarget.selectionEnd ?? 0, inputType: event.key === 'Backspace' ? 'deleteContentBackward' : event.key === 'Delete' ? 'deleteContentForward' : '' };
              if (composing.current || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) { if (event.key === 'Enter') event.preventDefault(); return; }
              if (!suggestions.length) return;
              if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); setChoice((choice + (event.key === 'ArrowDown' ? 1 : suggestions.length - 1)) % suggestions.length); }
              else if (event.key === 'Enter' || event.key === 'Tab') { event.preventDefault(); select(suggestions[choice % suggestions.length]); }
              else if (event.key === 'Escape') { event.preventDefault(); setDismissed(true); }
            }}
            maxLength={CHAT_MAX}
            disabled={!ready}
            placeholder="Message"
            aria-label="Message"
            className="h-10 min-w-0 flex-1 bg-transparent font-chinese text-base font-semibold text-ui-ink-strong outline-none placeholder:text-ui-muted"
          />
          <ActionButton type="submit" size="sm" variant="primary" aria-label="Send" disabled={!ready}><AppIcon name="send" size={18} /></ActionButton>
        </form>
      </div>
    </div>
  );
}
