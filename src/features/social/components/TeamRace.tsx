import { Fragment } from 'react';
import { LayoutGroup, motion, useReducedMotion } from 'motion/react';
import { ActionButton, AppIcon, Avatar, PlayfulNavIcon } from '../../../lib/widgets';
import { useAppStore } from '../../../store/useAppStore';
import { useProfileAvatar } from '../../../hooks/useProfileAvatar';
import { cn } from '../../../utils/cn';
import { MAX_PLAYERS, TEAM_NAMES, socialColor, teamScores, winningTeam, type RacePlayer, type RaceSnapshot, type TeamId, type TeamScore } from '../../../../shared/quizRace';
import { raceSend } from '../raceController';

/** Team colours: the profile palette's blue and plum inks, the same in every book theme. */
export const TEAM_FILL = ['bg-[var(--color-avatar-blue-ink)]', 'bg-[var(--color-avatar-plum-ink)]'] as const;
export const TEAM_INK = ['text-[var(--color-avatar-blue-ink)]', 'text-[var(--color-avatar-plum-ink)]'] as const;
const TEAMS = [0, 1] as const;
export const teamOf = (player: RacePlayer | undefined): TeamId | null => player?.team === 0 || player?.team === 1 ? player.team : null;

/** True while a team race is on: the header's counter shows both team scores. */
export const useTeamRacing = () => useAppStore((state) => state.racePlaying && !!state.race?.teams);

/** "Blue team 10": the name in its team's colour, then a count. */
function TeamHeading({ team, children }: { team: TeamId; children?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <span className={cn('text-base font-black', TEAM_INK[team])}>{TEAM_NAMES[team]} team</span>
      {children}
    </div>
  );
}

/** The counter slot in a team race: Blue's score, then Plum's, each in its colour. */
export function RaceTeamScore() {
  const race = useAppStore((state) => (state.racePlaying && state.race?.teams ? state.race : null));
  const me = useAppStore((state) => state.socialMe);
  if (!race) return null;
  const scores = teamScores(race);
  const mine = teamOf(race.players.find((player) => player.id === me));
  return (
    <span data-practice-counter className="flex items-baseline whitespace-nowrap text-base font-black tabular-nums tracking-wide">
      <span className="sr-only">{`${mine === null ? '' : `You are on ${TEAM_NAMES[mine]}. `}${TEAM_NAMES[0]} ${scores[0].score}, ${TEAM_NAMES[1]} ${scores[1].score}`}</span>
      <span aria-hidden className={TEAM_INK[0]}>{scores[0].score}</span>
      <span aria-hidden className="px-1 text-ui-muted">–</span>
      <span aria-hidden className={TEAM_INK[1]}>{scores[1].score}</span>
    </span>
  );
}

/**
 * The lobby's seats as two teams. Shuffle sits between them and deals everyone again; faces fly to their new side,
 * so the learner sees who moved. The Invite seat sits in the team the next player will join.
 */
export function TeamSeats({ race, me, isHost, live, onSeat }: {
  race: RaceSnapshot; me: string | null; isHost: boolean; live: boolean; onSeat: (id: string) => void;
}) {
  const myPhoto = useProfileAvatar();
  const reduce = useReducedMotion();
  const present = race.players.filter((player) => !player.left);
  const members = (team: TeamId) => present.filter((player) => teamOf(player) === team);
  const nextTeam: TeamId = members(1).length < members(0).length ? 1 : 0;
  const invite = () => useAppStore.getState().setSocial({ socialPanel: { kind: 'challenge', tab: 'online' } });
  return (
    <LayoutGroup id={`teams-${race.code}`}>
      <div className="mt-5">
        {TEAMS.map((team) => (
          <Fragment key={team}>
            {team === 1 && (
              <div className="my-4 flex items-center gap-3">
                <span aria-hidden className="h-0.5 flex-1 rounded-full bg-ui-divider" />
                {isHost && live && (
                  <ActionButton size="sm" variant="secondary" onClick={() => raceSend({ type: 'shuffle' })} disabled={present.length < 2} className="gap-1.5 normal-case tracking-normal">
                    <AppIcon name="shuffle" size={16} />Shuffle
                  </ActionButton>
                )}
                {isHost && live && <span aria-hidden className="h-0.5 flex-1 rounded-full bg-ui-divider" />}
              </div>
            )}
            <section aria-label={`${TEAM_NAMES[team]} team`}>
              <TeamHeading team={team}><span className="text-sm font-extrabold tabular-nums text-ui-muted">{members(team).length}</span></TeamHeading>
              <div className="mt-3 grid grid-cols-5 gap-x-1.5 gap-y-3">
                {members(team).map((player) => {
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
                  const seat = 'flex min-w-0 flex-col items-center gap-1.5 rounded-compact py-1';
                  return (
                    <motion.div key={player.id} layout={reduce ? false : 'position'} layoutId={reduce ? undefined : `seat-${player.id}`} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }} className="min-w-0">
                      {mine ? <div className={seat}>{body}</div> : (
                        <button type="button" onClick={() => onSeat(player.id)} aria-label={`${player.name}${hosting ? ', host' : ''}${online ? '' : ', offline'}: options`}
                          className={`${seat} w-full outline-none hover:bg-ui-hover focus-ring-inline`}>{body}</button>
                      )}
                    </motion.div>
                  );
                })}
                {isHost && team === nextTeam && present.length < MAX_PLAYERS && (
                  <motion.div layout={reduce ? false : 'position'} layoutId={reduce ? undefined : 'seat-invite'} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }} className="min-w-0">
                    <button type="button" onClick={invite}
                      className="flex w-full min-w-0 flex-col items-center gap-1.5 rounded-compact py-1 text-xs font-black text-ui-muted outline-none hover:bg-ui-hover focus-ring-inline">
                      <span className="grid h-12 w-12 place-items-center rounded-full border-2 border-dashed border-ui-border"><AppIcon name="plus" size={18} /></span>
                      Invite
                    </button>
                  </motion.div>
                )}
              </div>
            </section>
          </Fragment>
        ))}
      </div>
    </LayoutGroup>
  );
}

/** "Plum had one player fewer…": only when the sizes differ, since the score then is not a plain sum. */
function evenedNote(scores: readonly [TeamScore, TeamScore]) {
  const [a, b] = scores;
  if (!a.size || !b.size || a.size === b.size) return null;
  const small = a.size < b.size ? a : b;
  const gap = Math.abs(a.size - b.size);
  return `${TEAM_NAMES[small.team]} had ${gap === 1 ? 'one player' : `${gap} players`} fewer, so its answers count a little more.`;
}

/**
 * The end of a team race: who won, the two scores the header carried during the race (now large), then each team
 * with every player's right answers, the learner's own team first.
 */
export function TeamResults({ race, me }: { race: RaceSnapshot; me: string | null }) {
  const myPhoto = useProfileAvatar();
  const scores = teamScores(race);
  const waiting = race.phase === 'race' || race.phase === 'review';
  const winner = waiting ? null : winningTeam(scores);
  const mine = teamOf(race.players.find((player) => player.id === me));
  const headline = waiting ? 'Waiting for the others'
    : winner === null ? 'It’s a tie' : winner === mine ? 'Your team won' : `${TEAM_NAMES[winner]} team won`;
  const note = evenedNote(scores);
  const order: TeamId[] = mine === 1 ? [1, 0] : [0, 1];
  return (
    <>
      <div className="text-center">
        <PlayfulNavIcon name="reward" className="mx-auto h-16 w-16" />
        <h2 className="mt-2 text-3xl font-black text-ui-ink-strong">{headline}</h2>
        {note && <p className="mt-2 text-sm font-bold text-ui-muted-strong">{note}</p>}
      </div>
      <div role="group" aria-label={`${TEAM_NAMES[0]} ${scores[0].score}, ${TEAM_NAMES[1]} ${scores[1].score}`} className="mt-5 grid grid-cols-[1fr_auto_1fr] items-end gap-3">
        {TEAMS.map((team) => (
          <div key={team} className={cn('flex flex-col', team === 0 ? 'col-start-1 items-end' : 'col-start-3 items-start')}>
            <span className={cn('flex items-center gap-1 text-sm font-black', TEAM_INK[team])}>
              {winner === team && team === 1 && <AppIcon name="crown" size={14} />}
              {TEAM_NAMES[team]}
              {winner === team && team === 0 && <AppIcon name="crown" size={14} />}
            </span>
            <span className={cn('text-4xl font-black tabular-nums leading-tight', TEAM_INK[team])}>{scores[team].score}</span>
          </div>
        ))}
        <span aria-hidden className="col-start-2 row-start-1 pb-2 text-2xl font-black text-ui-muted">–</span>
      </div>
      <div className="mt-6 grid gap-6">
        {order.map((team) => {
          const players = race.players.filter((player) => teamOf(player) === team)
            .sort((a, b) => Number(a.left) - Number(b.left) || b.correct - a.correct || b.answered - a.answered);
          return (
            <section key={team} aria-label={`${TEAM_NAMES[team]} team`}>
              <TeamHeading team={team} />
              <ol className="mt-2.5 grid min-w-0 gap-2.5">
                {players.map((player) => {
                  const isMine = player.id === me;
                  const status = player.left ? 'Left'
                    : player.finishedAt === null && player.total > 0 && player.answered >= player.total ? 'Reviewing'
                      : player.finishedAt === null && !waiting ? 'Not finished' : null;
                  return (
                    <li key={player.id} className={`flex min-w-0 items-center gap-3.5 rounded-control border-2 px-4 py-3 ${isMine ? 'border-brand-primary bg-brand-primary-soft' : 'border-ui-divider bg-ui-surface'}`}>
                      <Avatar name={player.name} color={socialColor(player.color)} size="md" src={isMine ? myPhoto : player.image} />
                      <span className="min-w-0 flex-1 truncate text-base font-black text-ui-ink-strong">{isMine ? 'You' : player.name}</span>
                      {status && <span className="shrink-0 text-xs font-extrabold text-ui-muted">{status}</span>}
                      <span className="shrink-0 text-sm font-extrabold tabular-nums text-ui-ink-strong">
                        {player.correct}<span className="sr-only"> right</span>
                        {player.total > 0 && <span className="text-ui-muted">/{player.total}</span>}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </section>
          );
        })}
      </div>
    </>
  );
}
