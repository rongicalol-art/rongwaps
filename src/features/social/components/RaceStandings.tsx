import { useEffect, useRef } from 'react';
import { Avatar, avatarStyle, Drawer } from '../../../lib/widgets';
import { cn } from '../../../utils/cn';
import { socialColor, TEAM_NAMES, type RacePlayer, type TeamScore } from '../../../../shared/quizRace';
import { TEAM_FILL, TEAM_INK, teamOf } from './TeamRace';

export interface Standing {
  player: RacePlayer;
  /** 0 to 1 of the quiz answered. */
  progress: number;
  place: number;
}

/**
 * Everyone in a big race by place: the faces a phone's bar has no room for. It reads the live race, so rows move
 * while it is open; the quiz behind keeps going. In a team race it lists the two teams with their scores, each
 * player with their right answers so far.
 */
export function RaceStandings({ open, onClose, standings, me, photo, fillClassName, teams }: {
  open: boolean; onClose: () => void; standings: readonly Standing[]; me: string | null; photo?: string; fillClassName: string;
  teams?: readonly [TeamScore, TeamScore];
}) {
  const mine = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (open) mine.current?.scrollIntoView({ block: 'nearest' });
  }, [open]);
  return (
    <Drawer
      isOpen={open}
      onClose={onClose}
      title={teams ? `Team race · ${standings.length} players` : `Race · ${standings.length} players`}
      closeLabel="Close the standings"
      mdPlacement="side"
      phoneSheet
      heightClassName="max-h-[85dvh]"
      contentClassName="px-4 pb-sheet-safe"
    >
      {teams ? teams.map(({ team, score }) => (
        <section key={team} aria-label={`${TEAM_NAMES[team]} team, ${score} points`} className="mb-4 last:mb-0">
          <div className="flex items-center gap-2 px-2 pb-1">
            <span aria-hidden className={cn('size-3.5 rounded-xs', TEAM_FILL[team])} />
            <span className="text-base font-black text-ui-ink-strong">{TEAM_NAMES[team]} team</span>
            <span className={cn('ml-auto text-xl font-black tabular-nums', TEAM_INK[team])}>{score}</span>
          </div>
          <ol>
            {standings.filter(({ player }) => teamOf(player) === team)
              .sort((a, b) => b.player.correct - a.player.correct || b.progress - a.progress)
              .map(({ player, progress }) => {
                const isMine = player.id === me;
                const color = socialColor(player.color);
                return (
                  <li
                    key={player.id}
                    ref={isMine ? mine : undefined}
                    className={cn('grid min-h-11 grid-cols-[1.5rem_minmax(0,1fr)_4.5rem_1.5rem] items-center gap-3 rounded-compact px-2', !isMine && player.disconnectedAt != null && 'opacity-50')}
                    style={isMine ? avatarStyle(color) : undefined}
                  >
                    <Avatar name={player.name} color={color} size="sm" src={isMine ? photo : player.image} />
                    <span className={cn('truncate text-base font-extrabold', !isMine && 'text-ui-ink-strong')}>{isMine ? 'You' : player.name}</span>
                    <span aria-hidden className={cn('h-2 overflow-hidden rounded-full', isMine ? 'bg-ui-surface' : 'bg-brand-primary-track')}>
                      <span className={cn('block h-full rounded-full transition-[width] duration-500 ease-out motion-reduce:transition-none', isMine ? fillClassName : 'bg-ui-muted')} style={{ width: `${progress * 100}%` }} />
                    </span>
                    <span className={cn('text-right text-sm font-black tabular-nums', !isMine && 'text-ui-muted-strong')}>
                      {player.correct}<span className="sr-only"> right{player.total > 0 ? `, ${player.answered} of ${player.total} answered` : ''}</span>
                    </span>
                  </li>
                );
              })}
          </ol>
        </section>
      )) : <ol>
        {standings.map(({ player, progress, place }) => {
          const isMine = player.id === me;
          const color = socialColor(player.color);
          return (
            <li
              key={player.id}
              ref={isMine ? mine : undefined}
              className={cn('grid min-h-11 grid-cols-[1.5rem_1.5rem_minmax(0,1fr)_4.5rem] items-center gap-3 rounded-compact px-2', !isMine && player.disconnectedAt != null && 'opacity-50')}
              style={isMine ? avatarStyle(color) : undefined}
            >
              <span className={cn('text-right text-sm font-black tabular-nums', !isMine && 'text-ui-muted-strong')}>{place}</span>
              <Avatar name={player.name} color={color} size="sm" src={isMine ? photo : player.image} />
              <span className={cn('truncate text-base font-extrabold', !isMine && 'text-ui-ink-strong')}>{isMine ? 'You' : player.name}</span>
              <span aria-hidden className={cn('h-2 overflow-hidden rounded-full', isMine ? 'bg-ui-surface' : 'bg-brand-primary-track')}>
                <span className={cn('block h-full rounded-full transition-[width] duration-500 ease-out motion-reduce:transition-none', isMine ? fillClassName : 'bg-ui-muted')} style={{ width: `${progress * 100}%` }} />
              </span>
              {player.total > 0 && <span className="sr-only">{player.answered} of {player.total} answered</span>}
            </li>
          );
        })}
      </ol>}
    </Drawer>
  );
}
