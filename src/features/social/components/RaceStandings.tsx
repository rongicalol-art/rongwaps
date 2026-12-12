import { useEffect, useRef } from 'react';
import { Avatar, avatarStyle, Drawer } from '../../../lib/widgets';
import { cn } from '../../../utils/cn';
import { socialColor, type RacePlayer } from '../../../../shared/quizRace';

export interface Standing {
  player: RacePlayer;
  /** 0 to 1 of the quiz answered. */
  progress: number;
  place: number;
}

/**
 * Everyone in a big race by place: the faces a phone's bar has no room for. It reads the live race, so rows move
 * while it is open; the quiz behind keeps going.
 */
export function RaceStandings({ open, onClose, standings, me, photo, fillClassName }: {
  open: boolean; onClose: () => void; standings: readonly Standing[]; me: string | null; photo?: string; fillClassName: string;
}) {
  const mine = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (open) mine.current?.scrollIntoView({ block: 'nearest' });
  }, [open]);
  return (
    <Drawer
      isOpen={open}
      onClose={onClose}
      title={`Race · ${standings.length} players`}
      closeLabel="Close the standings"
      mdPlacement="side"
      phoneSheet
      heightClassName="max-h-[85dvh]"
      contentClassName="px-4 pb-sheet-safe"
    >
      <ol>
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
      </ol>
    </Drawer>
  );
}
