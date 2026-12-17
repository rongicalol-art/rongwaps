import { useMemo } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ActionButton, AppIcon, Avatar, AvatarStack, PlayfulNavIcon } from '../../../lib/widgets';
import { useAppStore } from '../../../store/useAppStore';
import { countedIn, socialUnread, unreadTotal } from '../../../store/slices/socialSlice';
import type { ChatMessage } from '../../../../shared/lobby';
import { socialColor } from '../../../../shared/quizRace';
import { isStudying } from '../presence';

const NO_LINES: ChatMessage[] = [];
const SETTLE = [0.22, 1, 0.36, 1] as const;

/**
 * New messages: the app's chat bubble, filled, with the count inside. On a face stack it sits on the corner like
 * an app-icon badge, so it never reads as the online number beside it. `edge`: the colour behind it, drawn as an
 * outline that follows the bubble so it stands clear of the faces.
 */
export function UnreadBadge({ count, edge, className = '' }: { count: number; edge?: string; className?: string }) {
  return (
    <span className={`relative inline-grid h-6 w-6 shrink-0 place-items-center ${className}`}>
      <AppIcon name="chatFill" size={24} className="absolute inset-0 text-brand-primary"
        style={edge ? { stroke: edge, strokeWidth: 26, paintOrder: 'stroke' } : undefined} />
      <span className="relative text-[10px] font-black leading-none tabular-nums text-brand-on-primary">{count > 9 ? '9+' : count}</span>
    </span>
  );
}

/**
 * The header button goes to what's new: the party chat when it has new lines (or, in a party, when nothing else is
 * new); otherwise the Chats list (Everyone, Add friends, requests, conversations), even before any friends.
 */
export function openSocial() {
  const state = useAppStore.getState();
  const unread = socialUnread(state);
  const party = !!state.race && (unread.party > 0 || unread.chats === 0);
  state.setSocial({ socialPanel: party ? { kind: 'partyChat' } : { kind: 'people', tab: 'chat' } });
}

/** The badge's outline is the colour behind the header: practice windows sit on their own canvas. */
const BADGE_EDGE = 'var(--header-canvas, var(--color-ui-canvas))';

/**
 * Every header's study-together button (the shared headers place it; see `HeaderSocial`). One count, `unreadTotal`,
 * on every screen: class chat, private messages, friend requests and, in a party, its chat.
 */
export function GlobalPresenceButton() {
  const inParty = useAppStore(state => !!state.race);
  return inParty ? <PartyButton /> : <PresenceButton />;
}

/**
 * In a party the faces are the party's; the bubble still counts everything new. During the race itself it is only
 * the chat button: the bar already shows the party, and faces with "+16" beside a message count read as a mess.
 */
function PartyButton() {
  const me = useAppStore(state => state.socialMe);
  const players = useAppStore(state => state.race?.players);
  const racing = useAppStore(state => state.racePlaying);
  const unread = useAppStore(unreadTotal);
  const party = (players ?? []).filter(player => !player.left && player.id !== me);
  if (racing) return (
    <button type="button" aria-label={`${unread > 0 ? `${unread} new ${unread === 1 ? 'message' : 'messages'}. ` : ''}Open chat.`} onClick={openSocial}
      className="mr-1 grid h-11 w-11 place-items-center rounded-control text-ui-muted-strong outline-none transition-colors hover:bg-ui-hover focus-ring">
      {/* New lines fill the same bubble and put the count inside it: one chat shape, never a bubble on a bubble. */}
      {unread > 0 ? <UnreadBadge count={unread} /> : <AppIcon name="chat" size={24} />}
    </button>
  );
  return (
    <button type="button" aria-label={`${party.length ? `${party.length} in your party` : 'Party'}${unread > 0 ? `, ${unread} new ${unread === 1 ? 'message' : 'messages'}` : ''}. Open chat.`}
      onClick={openSocial}
      className={`relative mr-1 flex h-11 items-center rounded-control pl-1.5 outline-none transition-colors hover:bg-ui-hover focus-ring ${unread > 0 ? 'pr-3.5' : 'pr-1.5'}`}>
      <span className="relative flex">
        {party.length
          ? <AvatarStack people={party.map(player => ({ name: player.name, color: socialColor(player.color), src: player.image }))} total={party.length} max={3} size="md" />
          : <AppIcon name="party" size={22} className="text-ui-muted-strong" />}
        {unread > 0 && <span className="absolute -right-3 -top-2.5 z-10 flex"><UnreadBadge count={unread} edge={BADGE_EDGE} /></span>}
      </span>
    </button>
  );
}

/**
 * The faces in the top bar are the chat button. The number beside them is always who's online; new lines get a
 * chat bubble with the count on the faces' corner, and whoever wrote since you last looked moves to the front. While studying
 * the faces stay still.
 */
function PresenceButton() {
  const samples = useAppStore(state => state.socialFaces);
  const me = useAppStore(state => state.socialMe);
  const total = useAppStore(state => Math.max(0, state.socialOnlineTotal - (state.showOnline && state.socialStatus === 'live' ? 1 : 0)));
  const unread = useAppStore(unreadTotal);
  const lines = useAppStore(state => state.socialChat?.messages ?? NO_LINES);
  const read = useAppStore(state => state.socialChatRead);
  const still = useAppStore(isStudying);
  const reduce = useReducedMotion();
  const animate = !still && !reduce;
  const faces = useMemo(() => {
    const writers = unread > 0 ? [...lines].reverse().filter(line => line.id > read && line.u !== me && line.t) : [];
    const seen = new Set<string>();
    return [...writers.map(line => ({ id: line.u, name: line.n, color: line.c, src: line.i })), ...samples.filter(person => person.u !== me).map(person => ({ id: person.u, name: person.n, color: person.c, src: person.i }))]
      .filter(face => !seen.has(face.id) && seen.add(face.id)).slice(0, 3);
  }, [lines, read, me, samples, unread]);
  const label = unread > 0 ? `${unread} new ${unread === 1 ? 'message' : 'messages'}. Open chat.` : total === 0 ? 'Study together. Open chat.' : `${total} people online. Open chat.`;
  return <button type="button" aria-label={label}
    onClick={openSocial}
    className="tap-area relative flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-control px-1 text-ui-muted-strong outline-none transition-colors hover:bg-ui-hover focus-ring-inline">
    <span className="relative flex">
    {faces.length && (total > 0 || unread > 0) ? (
      <span className="flex">
        <AnimatePresence initial={false} mode="popLayout">
          {faces.map((face, index) => (
            <motion.span key={face.id} layout={animate ? 'position' : false}
              initial={animate ? { opacity: 0, scale: 0.4 } : false} animate={{ opacity: 1, scale: 1 }} exit={animate ? { opacity: 0, scale: 0.5 } : { opacity: 0, transition: { duration: 0 } }}
              transition={{ duration: 0.45, ease: SETTLE }}
              style={{ zIndex: faces.length - index }} className={`relative flex ${index ? '-ml-2' : ''}`}>
              <Avatar name={face.name} color={face.color} src={face.src} size="sm" />
            </motion.span>
          ))}
        </AnimatePresence>
      </span>
    ) : <AppIcon name="family" size={22} />}
      {unread > 0 && (
        <motion.span key={unread} initial={animate ? { scale: 0.6 } : false} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 520, damping: 18, delay: animate ? 0.12 : 0 }} className="absolute -right-3 -top-2.5 z-10 flex">
          <UnreadBadge count={unread} edge={BADGE_EDGE} />
        </motion.span>
      )}
    </span>
    {total > 0 && <span className={`text-xs font-black tabular-nums ${unread > 0 ? 'ml-3.5' : ''}`}>{total > 99 ? '99+' : total}</span>}
  </button>;
}

/** Others in one lesson (from the Lobby's per-lesson counts), without me. */
function useLessonOthers(lesson: number | null) {
  const entry = useAppStore((state) => (lesson === null ? undefined : state.socialCounts[lesson]));
  const me = useAppStore((state) => state.socialMe);
  const mePresent = useAppStore(state => countedIn(state, lesson));
  return useMemo(() => {
    if (!entry) return { faces: [], total: 0 };
    const others = entry.f.filter((person) => person.u !== me);
    const meHere = mePresent || entry.f.some((person) => person.u === me);
    return { faces: others.map((person) => ({ name: person.n, color: person.c, src: person.i })), total: Math.max(others.length, entry.n - (meHere ? 1 : 0)) };
  }, [entry, me, mePresent]);
}

/** Faces on a Books lesson tile: who's studying it now. Fades in; renders nothing when nobody is. */
export function LessonFaces({ lesson }: { lesson: number }) {
  const { faces, total } = useLessonOthers(lesson);
  const reduce = useReducedMotion();
  if (total === 0) return null;
  return (
    <motion.span initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }} className="shrink-0" aria-label={`${total} studying now`}>
      <AvatarStack people={faces} total={total} size="sm" />
    </motion.span>
  );
}

/** Lesson window: "N here" opens who's here. Hidden while nobody else is in the lesson. */
export function HereButton({ lesson }: { lesson: number }) {
  const { faces, total } = useLessonOthers(lesson);
  if (total === 0) return null;
  return (
    <button
      type="button"
      onClick={() => useAppStore.getState().setSocial({ socialPanel: { kind: 'people', tab: 'online' } })}
      className="group mt-4 flex items-center gap-2.5 rounded-control py-1 pr-1 text-left outline-none focus-ring-inline"
    >
      <AvatarStack people={faces} max={3} size="sm" />
      <span className="text-base font-black text-ui-muted-strong transition-colors group-hover:text-ui-ink-strong">{total} here</span>
    </button>
  );
}

/** Practice hub: Challenge sits under Quiz; a quiet row like Quiz, with a live online line. Hidden when study together is off. */
export function ChallengeCard({ onOpen }: { onOpen: () => void }) {
  // Hidden only when study together is off (a brief reconnect keeps it in place).
  const live = useAppStore((state) => state.socialStatus !== 'off');
  const counts = useAppStore((state) => state.socialCounts);
  const me = useAppStore((state) => state.socialMe);
  const total = useAppStore(state => Math.max(0, state.socialOnlineTotal - (state.showOnline ? 1 : 0)));
  const online = useMemo(() => {
    const people = Object.values(counts).flatMap((entry) => entry.f).filter((person) => person.u !== me);
    return { faces: people.slice(0, 3).map((person) => ({ name: person.n, color: person.c, src: person.i })), total };
  }, [counts, me, total]);
  if (!live) return null;
  return (
    <ActionButton
      variant="secondary"
      size="lg"
      fullWidth
      edgeColor="var(--color-ui-border)"
      onClick={() => { onOpen(); useAppStore.getState().setSocial({ socialPanel: { kind: 'challenge', tab: 'online' } }); }}
      className="min-h-[5rem] justify-start gap-3.5 normal-case tracking-normal !border-ui-border !text-ui-ink-strong"
    >
      <PlayfulNavIcon name="challenge" className="h-8 w-8" />
      <span className="min-w-0 flex-1 text-left">
        <span className="block text-lg font-black">Challenge</span>
        <span className="flex items-center gap-1.5 text-sm font-bold text-ui-muted-strong">
          {online.total > 0 && <span className="h-2 w-2 shrink-0 rounded-full bg-feedback-success" />}
          <span className="truncate">{online.total > 0 ? `${online.total} online · race or join a room` : 'Race friends or join a room'}</span>
        </span>
      </span>
      {online.total > 0 && <AvatarStack people={online.faces} size="sm" max={3} />}
      <AppIcon name="next" size={18} className="shrink-0 text-ui-muted-strong" />
    </ActionButton>
  );
}
