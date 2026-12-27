import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ActionButton, AppIcon, Avatar, Drawer, IconActionButton, PlayfulNavIcon, SegmentedControl, ToggleSwitch, WorkspaceWindow, type PlayfulNavIconName } from '../../../lib/widgets';
import { LOCKED_BOOK_LESSON_TITLES, SAMPLE_LESSONS } from '../../../data/books';
import { useAppStore } from '../../../store/useAppStore';
import { partyUnread } from '../../../store/slices/socialSlice';
import { useModalFocus } from '../../../hooks/useModalFocus';
import { useProfileAvatar } from '../../../hooks/useProfileAvatar';
import { RACE_BOOKS } from '../../../../shared/courseAccess';
import { MAX_PLAYERS, RACE_TYPES, socialColor, type RacePlayer, type RaceSelection, type RaceSnapshot, type RaceType } from '../../../../shared/quizRace';
import { leaveRace, raceSend } from '../raceController';
import { lessonsSummary, typeLabel } from '../socialText';
import { PanelTabs } from './SocialBits';
import { PartyChatThread } from './ChatThread';
import { TeamResults, TeamSeats } from './TeamRace';

const BOOKS = Object.keys(RACE_BOOKS).map(Number);
/** The book's own lesson title ("The New Classmate"), without the Chinese half. */
const lessonTitle = (book: number, id: number) => id === 0 ? 'Getting Started'
  : (book === 1 ? SAMPLE_LESSONS.find((lesson) => lesson.id === id)?.title.split('·')[0].trim() : LOCKED_BOOK_LESSON_TITLES[book]?.[id - 1]) ?? `Lesson ${id}`;
const lessonIds = (book: number) => {
  const range = RACE_BOOKS[book] ?? RACE_BOOKS[1];
  return Array.from({ length: range.last - range.first + 1 }, (_, index) => range.first + index);
};
const ORDINAL = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth'];
/** "first" to "sixth" as before; a big room goes on with 7th to 20th. */
const ordinal = (place: number) => ORDINAL[place] ?? `${place}th`;
/** Up to five players keep the six big seats; a fuller room packs into small faces, five to a row. */
const BIG_SEATS = 6;

function Row({ icon, label, value, onClick }: { icon: PlayfulNavIconName; label: string; value: string; onClick?: () => void }) {
  const body = (
    <>
      <PlayfulNavIcon name={icon} className="h-8 w-8" />
      <span className="min-w-0 flex-1 text-left">
        <span className="block text-base font-black text-ui-ink-strong">{label}</span>
      </span>
      <span className="truncate text-sm font-extrabold text-ui-ink-strong">{value}</span>
    </>
  );
  if (!onClick) return <div className="flex min-h-16 items-center gap-3.5 rounded-control border-2 border-ui-divider px-4 py-2.5">{body}</div>;
  return (
    <ActionButton variant="secondary" size="lg" fullWidth onClick={onClick} className="min-h-16 justify-start gap-3.5 normal-case tracking-normal">
      {body}
      <AppIcon name="next" size={18} className="text-ui-ink-strong" />
    </ActionButton>
  );
}

/** One book per race; one row per lesson. A picked lesson shows its own parts, so each lesson can narrow separately. */
function WordsSheet({ selection, onChange, onClose }: { selection: RaceSelection; onChange: (next: RaceSelection) => void; onClose: () => void }) {
  const book = selection.book ?? 1;
  const toggleLesson = (id: number) => {
    const lessons = { ...selection.lessons };
    if (lessons[id]) { if (Object.keys(lessons).length > 1) delete lessons[id]; } else lessons[id] = id === 0 ? [1] : [1, 2, 3];
    onChange({ ...selection, lessons });
  };
  const togglePart = (id: number, part: number) => {
    const parts = selection.lessons[id];
    const next = parts.includes(part) ? (parts.length > 1 ? parts.filter((value) => value !== part) : parts) : [...parts, part].sort();
    onChange({ ...selection, lessons: { ...selection.lessons, [id]: next } });
  };
  const pickBook = (next: string) => {
    const id = Number(next);
    if (id !== book) onChange({ ...selection, book: id, lessons: { [Math.max(1, RACE_BOOKS[id].first)]: [1, 2, 3] } });
  };
  return (
    <Drawer isOpen onClose={onClose} title={<Drawer.Title>Words</Drawer.Title>} tone="practice" size="md" mdPlacement="side" heightClassName="max-h-[85vh] md:max-h-full">
      <SegmentedControl ariaLabel="Book" value={String(book)} onChange={pickBook} options={BOOKS.map((id) => ({ value: String(id), label: `Book ${id}` }))} className="mb-2" />
      <ul>
        {lessonIds(book).map((id) => {
          const parts = selection.lessons[id];
          const withParts = Boolean(parts) && id > 0;
          return (
            <li key={id} className="flex items-center gap-1.5 border-b-2 border-ui-divider last:border-b-0">
              <button type="button" role="checkbox" aria-checked={Boolean(parts)} onClick={() => toggleLesson(id)}
                className="-ml-2 flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-compact px-2 py-1.5 text-left outline-none hover:bg-ui-hover focus-ring-inline">
                <span className={`grid h-[34px] min-w-9 shrink-0 place-items-center rounded-sm px-1.5 text-[15px] font-black tabular-nums ${parts ? 'bg-brand-primary text-brand-on-primary' : 'bg-ui-hover text-ui-ink'}`}>{id === 0 ? 'Intro' : id}</span>
                <span className={`min-w-0 flex-1 truncate text-[15px] font-extrabold ${parts ? 'text-ui-ink-strong' : 'text-ui-ink'}`}>{lessonTitle(book, id)}</span>
                {!withParts && (
                  <span aria-hidden className={`grid h-[26px] w-[26px] shrink-0 place-items-center rounded-xs border-2 ${parts ? 'border-brand-primary-edge bg-brand-primary text-brand-on-primary' : 'border-ui-border'}`}>
                    {parts && <AppIcon name="check" size={16} />}
                  </span>
                )}
              </button>
              {withParts && (
                <span role="group" aria-label={`Parts of lesson ${id}`} className="flex shrink-0 gap-1">
                  {[1, 2, 3].map((part) => (
                    <ActionButton key={part} size="sm" variant="secondary" aria-pressed={parts.includes(part)} aria-label={`Part ${part}`} onClick={() => togglePart(id, part)}
                      className={`!h-[34px] !w-9 !px-0 ${parts.includes(part) ? '!border-brand-primary-edge !bg-brand-primary !text-brand-on-primary' : ''}`}>P{part}</ActionButton>
                  ))}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <div className="sticky -bottom-4 bg-ui-practice-canvas pb-4 pt-4"><ActionButton fullWidth size="lg" onClick={onClose}>Done</ActionButton></div>
    </Drawer>
  );
}

/** A classmate's seat as a screen reader hears it: the button's label replaces the crown and Host / Offline text. */
function seatLabel(name: string, online: boolean, hosting: boolean) {
  return `${name}${hosting ? ', host' : ''}${online ? '' : ', offline'}: options`;
}

/** A seat's options: a classmate's profile, and Remove for the host before a round. */
function SeatSheet({ player, canRemove, onClose }: { player: RacePlayer; canRemove: boolean; onClose: () => void }) {
  const online = useAppStore((state) => state.race?.connected.includes(player.id) ?? false);
  const visit = () => {
    onClose();
    useAppStore.getState().setSocial({ socialPanel: { kind: 'people', tab: 'online', visit: { u: player.id, n: player.name, c: socialColor(player.color), l: null, a: 'race', ...(player.image ? { i: player.image } : {}) } } });
  };
  const remove = () => {
    raceSend({ type: 'remove', id: player.id });
    useAppStore.getState().showFeedbackToast(`${player.name} was removed from the room`);
    onClose();
  };
  return (
    <Drawer isOpen onClose={onClose} title={<Drawer.Title><span translate="no">{player.name}</span></Drawer.Title>} tone="practice" size="sm" mdPlacement="side" heightClassName="max-h-[60vh] md:max-h-full"
      className="top-auto h-auto rounded-t-3xl md:h-full md:rounded-none" contentClassName="pb-8">
      <div className="flex items-center gap-3.5">
        <Avatar name={player.name} color={socialColor(player.color)} src={player.image} size="xl" live={online} className="h-16 w-16 text-2xl" />
        <span className="text-sm font-extrabold text-ui-muted-strong">{online ? 'In this room' : 'Offline'}</span>
      </div>
      <div className="mt-5 grid gap-2.5">
        <ActionButton fullWidth size="lg" variant="secondary" onClick={visit}>View profile</ActionButton>
        {canRemove && <ActionButton fullWidth size="lg" variant="secondary" onClick={remove}>Remove from room</ActionButton>}
      </div>
    </Drawer>
  );
}

function TypesSheet({ types, onChange, onClose }: { types: RaceType[]; onChange: (next: RaceType[]) => void; onClose: () => void }) {
  const toggle = (type: RaceType) => onChange(types.includes(type) ? types.filter((value) => value !== type) : [...types, type]);
  const option = (label: string, on: boolean, onClick: () => void) => (
    <ActionButton key={label} variant="secondary" size="lg" fullWidth aria-pressed={on} onClick={onClick}
      className={`justify-start gap-3 normal-case tracking-normal ${on ? '!border-brand-primary !bg-brand-primary-soft' : ''}`}>
      <span className={`grid h-5 w-5 place-items-center rounded-xs border-2 ${on ? 'border-brand-primary bg-brand-primary text-brand-on-primary' : 'border-ui-border'}`}>{on && <AppIcon name="check" size={12} />}</span>
      {label}
    </ActionButton>
  );
  return (
    <Drawer isOpen onClose={onClose} title={<Drawer.Title>Quiz type</Drawer.Title>} tone="practice" size="md" mdPlacement="side" heightClassName="max-h-[80vh] md:max-h-full">
      <div className="grid gap-2.5">
        {option('Mixed', types.length === 0, () => onChange([]))}
        {RACE_TYPES.map((type) => option(typeLabel([type]), types.includes(type), () => toggle(type)))}
      </div>
      <div className="pt-4"><ActionButton fullWidth size="lg" onClick={onClose}>Done</ActionButton></div>
    </Drawer>
  );
}

function Results({ race, me }: { race: RaceSnapshot; me: string | null }) {
  const myPhoto = useProfileAvatar();
  const ranked = [...race.players].sort((a, b) => (a.place ?? 99) - (b.place ?? 99) || b.answered - a.answered);
  const mine = race.players.find((player) => player.id === me);
  const waiting = race.phase === 'race' || race.phase === 'review';
  const headline = race.prepareError ? 'Race didn’t start' : waiting ? 'Waiting for the others' : mine?.place === 1 ? 'You came first' : mine?.place ? `You came ${ordinal(mine.place)}` : 'Race over';
  return (
    <>
      <div className="text-center">
        <PlayfulNavIcon name="reward" className="mx-auto h-16 w-16" />
        <h2 className="mt-2 text-3xl font-black text-ui-ink-strong">{headline}</h2>
        {race.prepareError && <p role="status" className="mt-2 text-sm font-bold text-ui-muted-strong">{race.prepareError === 'content-mismatch' ? 'Players have different quiz data. Update the app and start another room.' : race.prepareError === 'client-mismatch' ? 'Someone is using an older app version. Refresh everyone’s app and try again.' : 'Fewer than two players loaded the first question in time. Try again after it’s ready.'}</p>}
      </div>
      <ol className="mt-6 grid min-w-0 gap-2.5">
        {ranked.map((player) => (
          <li key={player.id} className={`flex min-w-0 items-center gap-3.5 rounded-control border-2 px-4 py-3 ${player.id === me ? 'border-brand-primary bg-brand-primary-soft' : 'border-ui-divider bg-ui-surface'}`}>
            <span className="w-6 shrink-0 text-lg font-black tabular-nums text-ui-ink-strong">{player.place ?? (waiting ? '' : '–')}</span>
            <Avatar name={player.name} color={socialColor(player.color)} size="md" src={player.id === me ? myPhoto : player.image} />
            <span className="min-w-0 flex-1 truncate text-base font-black text-ui-ink-strong">{player.id === me ? 'You' : player.name}</span>
            <span className="shrink-0 text-sm font-extrabold tabular-nums text-ui-ink-strong">{player.left ? 'Left' : player.finishedAt !== null ? `${player.correct}/${player.total || '–'}` : player.total > 0 && player.answered >= player.total ? 'Reviewing' : !waiting ? 'Not finished' : `${player.correct}/${player.total || '–'}`}</span>
          </li>
        ))}
      </ol>
    </>
  );
}

/** The quiz room: seats, then Words, Quiz type and Open room, then Start. Guests see it read-only. */
export function RoomWindow({ race }: { race: RaceSnapshot }) {
  const ref = useRef<HTMLDivElement>(null);
  // Focus starts on the window itself: on Leave room, Enter or Space would leave it. Escape leaves before or after a
  // race, never while the learner waits for the others to finish.
  const modalFocus = useModalFocus({ containerRef: ref, initialFocusRef: ref, isActive: true, onEscape: race.phase === 'lobby' || race.phase === 'results' ? leaveRace : undefined });
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // Escape closes an open word tooltip first (its own listener does that).
    if (event.key === 'Escape' && document.querySelector('[data-sentence-word-tooltip]')) return;
    // Escape while writing a message leaves the box; a second Escape leaves the room.
    if (event.key === 'Escape' && event.target instanceof HTMLInputElement && !event.defaultPrevented && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229) {
      event.preventDefault();
      event.stopPropagation();
      ref.current?.focus();
      return;
    }
    modalFocus.onKeyDown(event);
  };
  const me = useAppStore((state) => state.socialMe);
  const myPhoto = useProfileAvatar();
  const [sheet, setSheet] = useState<'words' | 'types' | null>(null);
  const [seat, setSeat] = useState<string | null>(null);
  const tab = useAppStore(state => state.socialReadingParty === race.code ? 'chat' : 'party');
  const setTab = (next: 'party' | 'chat') => useAppStore.getState().setSocial({ socialReadingParty: next === 'chat' ? race.code : null });
  const chatUnread = useAppStore(partyUnread);
  useEffect(() => () => {
    if (useAppStore.getState().socialReadingParty === race.code) useAppStore.getState().setSocial({ socialReadingParty: null });
  }, [race.code]);
  const status = useAppStore(state => state.raceStatus);
  const live = status === 'live';
  const isHost = race.hostId === me;
  const host = race.players.find((player) => player.id === race.hostId);
  const present = race.players.filter((player) => !player.left);
  const seatPlayer = present.find((player) => player.id === seat && player.id !== me);
  const settings = (selection: RaceSelection, open = race.open, teams = !!race.teams) => raceSend({ type: 'settings', selection, open, teams });
  // Offline players don't hold the room back: the round starts without them.
  const ready = present.filter(player => race.connected.includes(player.id)).length >= 2;
  const copy = () => {
    const link = `${location.origin}/?room=${race.code}`;
    const fallback = () => useAppStore.getState().showFeedbackToast(`Share room code ${race.code}`);
    if (!navigator.clipboard) { fallback(); return; }
    void navigator.clipboard.writeText(link).then(() => useAppStore.getState().showFeedbackToast('Invite link copied')).catch(fallback);
  };
  const foot = !live ? <p role="status" className="py-4 text-center text-base font-extrabold text-ui-muted-strong">Reconnecting to your room…</p> : race.phase === 'lobby'
    ? (isHost ? ready ? <ActionButton fullWidth size="lg" onClick={() => raceSend({ type: 'start' })}>Start</ActionButton> : <p role="status" className="py-4 text-center text-base font-extrabold text-ui-muted-strong">{present.length < 2 ? 'Invite someone to start' : 'Waiting for players to reconnect'}</p>
      : <p className="py-4 text-center text-base font-extrabold text-ui-ink-strong">Waiting for {host?.name ?? 'the host'} to start</p>)
    : race.phase === 'results'
      ? <div className="grid gap-2.5">{isHost && race.prepareError !== 'content-mismatch' && <ActionButton fullWidth size="lg" onClick={() => raceSend({ type: 'rematch' })}>Play again</ActionButton>}<ActionButton fullWidth size="lg" variant="secondary" onClick={leaveRace}>Back to lesson</ActionButton></div>
      : null;
  return (
    <WorkspaceWindow ref={ref} role="dialog" aria-modal="true" aria-label="Quiz room" tabIndex={-1} onKeyDown={handleKeyDown} layer="window" tone="practice">
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="mx-auto flex min-h-0 w-full max-w-[35rem] flex-1 flex-col px-4 pb-6 pt-6 md:pt-14">
          <div className="flex items-center gap-3">
            <IconActionButton size="lg" label="Leave room" onClick={leaveRace} icon={<AppIcon name="close" size={22} />} />
            <h1 className="min-w-0 flex-1 truncate text-2xl font-black text-ui-ink-strong">{isHost ? 'Your room' : `${host?.name ?? 'Quiz'}’s room`}</h1>
            <ActionButton size="sm" variant="secondary" onClick={copy} aria-label="Copy invite link" className="gap-1.5 tracking-widest"><AppIcon name="link" size={16} />{race.code}</ActionButton>
          </div>
          <div className="mt-4 shrink-0"><PanelTabs label="Party" value={tab} onChange={setTab} tabs={[{ id: 'party', label: 'Party' }, { id: 'chat', label: 'Chat', badge: tab !== 'chat' && chatUnread > 0 ? chatUnread : undefined }]} /></div>
          {tab === 'chat' ? <PartyChatThread /> : <div className="flex min-h-0 flex-1 flex-col overflow-y-auto custom-scrollbar">
          {race.phase === 'lobby' ? (
            <>
              {race.teams ? <TeamSeats race={race} me={me} isHost={isHost} live={live} onSeat={setSeat} /> : present.length >= BIG_SEATS ? (
                <div className="mt-5 grid grid-cols-5 gap-x-1.5 gap-y-3">
                  {present.map((player) => {
                    const mine = player.id === me;
                    const online = race.connected.includes(player.id);
                    const hosting = player.id === race.hostId;
                    const body = <>
                      <Avatar name={player.name} color={socialColor(player.color)} size="xl" src={mine ? myPhoto : player.image} live={online} className={online ? '' : 'opacity-50'} />
                      <span className={`flex max-w-full items-center gap-0.5 px-0.5 text-xs font-black ${online ? 'text-ui-ink-strong' : 'text-ui-muted'}`}>
                        {hosting && <AppIcon name="crown" size={12} className="shrink-0 text-brand-primary-text" />}
                        <span className="truncate">{mine ? 'You' : player.name}</span>
                        {hosting && <span className="sr-only">, host</span>}
                      </span>
                    </>;
                    return mine ? <div key={player.id} className="flex min-w-0 flex-col items-center gap-1.5 py-1">{body}</div> : (
                      <button key={player.id} type="button" onClick={() => setSeat(player.id)} aria-label={seatLabel(player.name, online, hosting)}
                        className="flex min-w-0 flex-col items-center gap-1.5 rounded-compact py-1 outline-none hover:bg-ui-hover focus-ring-inline">{body}</button>
                    );
                  })}
                  {isHost && present.length < MAX_PLAYERS && (
                    <button type="button" onClick={() => useAppStore.getState().setSocial({ socialPanel: { kind: 'challenge', tab: 'online' } })}
                      className="flex min-w-0 flex-col items-center gap-1.5 rounded-compact py-1 text-xs font-black text-ui-muted outline-none hover:bg-ui-hover focus-ring-inline">
                      <span className="grid h-12 w-12 place-items-center rounded-full border-2 border-dashed border-ui-border"><AppIcon name="plus" size={18} /></span>
                      Invite
                    </button>
                  )}
                </div>
              ) : <div className="mt-5 grid grid-cols-3 gap-2.5">
                {Array.from({ length: BIG_SEATS }, (_, index) => present[index]).map((player, index) => {
                  if (!player) return isHost ? (
                    <button key={`open-${index}`} type="button" onClick={() => useAppStore.getState().setSocial({ socialPanel: { kind: 'challenge', tab: 'online' } })}
                      className="flex min-h-[8.5rem] flex-col items-center justify-center gap-1.5 rounded-control border-2 border-dashed border-ui-border text-sm font-extrabold text-ui-muted outline-none focus-ring">
                      <span className="grid h-11 w-11 place-items-center rounded-full border-2 border-dashed border-ui-border"><AppIcon name="plus" size={18} /></span>
                      Invite
                    </button>
                  ) : (
                    <div key={`open-${index}`} className="flex min-h-[8.5rem] flex-col items-center justify-center gap-1.5 rounded-control border-2 border-dashed border-ui-border text-sm font-extrabold text-ui-muted">
                      <span className="h-11 w-11 rounded-full border-2 border-dashed border-ui-border" />
                      Open
                    </div>
                  );
                  const mine = player.id === me;
                  const online = race.connected.includes(player.id);
                  const hosting = player.id === race.hostId;
                  const body = <>
                    <Avatar name={player.name} color={socialColor(player.color)} size="xl" src={mine ? myPhoto : player.image} live={online} className="h-16 w-16 text-2xl" />
                    <span className="max-w-full truncate px-1 text-[15px] font-black text-ui-ink-strong">{mine ? 'You' : player.name}</span>
                    <span className={`flex max-w-full items-center gap-1 truncate px-1 text-xs font-black ${hosting ? 'text-brand-primary-text' : 'text-ui-muted'}`}>
                      {hosting && <AppIcon name="crown" size={13} />}{!online ? 'Offline' : hosting ? 'Host' : 'Ready'}
                    </span>
                  </>;
                  return mine ? (
                    <div key={player.id} className="flex min-h-[8.5rem] min-w-0 flex-col items-center justify-center gap-1.5 rounded-control border-2 border-b-[5px] border-ui-border bg-ui-surface">{body}</div>
                  ) : (
                    <ActionButton key={player.id} variant="secondary" fullWidth onClick={() => setSeat(player.id)} aria-label={seatLabel(player.name, online, hosting)}
                      className="min-h-[8.5rem] min-w-0 flex-col gap-1.5 !px-1 normal-case tracking-normal">{body}</ActionButton>
                  );
                })}
              </div>}
              <div className="mt-6 grid gap-3">
                <Row icon="curriculum" label="Words" value={lessonsSummary(race.selection)} onClick={isHost && live ? () => setSheet('words') : undefined} />
                <Row icon="quiz" label="Quiz type" value={typeLabel(race.selection.types)} onClick={isHost && live ? () => setSheet('types') : undefined} />
                {isHost && live && (
                  <button type="button" role="switch" aria-checked={!!race.teams} onClick={() => settings(race.selection, race.open, !race.teams)}
                    className="flex min-h-16 items-center gap-3.5 rounded-control border-2 border-ui-divider px-4 py-2.5 text-left outline-none focus-ring">
                    <span className="min-w-0 flex-1">
                      <span className="block text-base font-black text-ui-ink-strong">Team race</span>
                      <span className="block text-xs font-bold text-ui-muted">{race.teams ? 'Two even teams. Every right answer scores' : 'Everyone races for first place'}</span>
                    </span>
                    <ToggleSwitch checked={!!race.teams} />
                  </button>
                )}
                {isHost && live && (
                  <button type="button" role="switch" aria-checked={race.open} onClick={() => settings(race.selection, !race.open)}
                    className="flex min-h-16 items-center gap-3.5 rounded-control border-2 border-ui-divider px-4 py-2.5 text-left outline-none focus-ring">
                    <span className="min-w-0 flex-1">
                      <span className="block text-base font-black text-ui-ink-strong">Open room</span>
                      <span className="block text-xs font-bold text-ui-muted">{race.open ? 'Shows in Rooms and this lesson’s chat' : 'Join with your room code or invite link'}</span>
                    </span>
                    <ToggleSwitch checked={race.open} />
                  </button>
                )}
              </div>
            </>
          ) : <div className="mt-8">{race.teams && !race.prepareError ? <TeamResults race={race} me={me} /> : <Results race={race} me={me} />}</div>}
          {/* Stays in reach under a full room: twenty seats push the settings below the fold on a phone. */}
          <div className="sticky bottom-0 mt-auto bg-ui-practice-canvas pt-6 md:mt-7">{foot}</div>
          </div>}
        </div>
      </div>
      {isHost && live && race.phase === 'lobby' && sheet === 'words' && <WordsSheet selection={race.selection} onChange={(next) => settings(next)} onClose={() => setSheet(null)} />}
      {seatPlayer && <SeatSheet player={seatPlayer} canRemove={isHost && live && (race.phase === 'lobby' || race.phase === 'results')} onClose={() => setSeat(null)} />}
      {isHost && live && race.phase === 'lobby' && sheet === 'types' && <TypesSheet types={race.selection.types} onChange={(types) => settings({ ...race.selection, types })} onClose={() => setSheet(null)} />}
    </WorkspaceWindow>
  );
}
