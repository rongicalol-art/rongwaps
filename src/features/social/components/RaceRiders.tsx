import { useState } from 'react';
import { Avatar, avatarStyle } from '../../../lib/widgets';
import { useAppStore } from '../../../store/useAppStore';
import { useProfileAvatar } from '../../../hooks/useProfileAvatar';
import { socialColor, teamScores, TEAM_COLORS, type RacePlayer, type SocialColor } from '../../../../shared/quizRace';
import { RaceStandings } from './RaceStandings';
import { TEAM_FILL, teamOf } from './TeamRace';

/** Solid fill per profile colour. */
export const FILL: Record<SocialColor, string> = {
  blue: 'bg-brand-primary',
  honey: 'bg-feedback-warning',
  jade: 'bg-feedback-success',
  plum: 'bg-[var(--color-avatar-plum-ink)]',
  ink: 'bg-ui-ink-strong',
};

/** Past this many players only two riders show: more faces than this pile up under a phone's bar. */
const FACES_MAX = 6;
const suffix = (place: number) => (place % 100 >= 11 && place % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][place % 10] ?? 'th');
const RIDER = 'absolute top-[calc(50%+0.75rem)] flex h-7 transition-[left] duration-500 ease-out motion-reduce:transition-none';
/** A rider's left edge: centred under its share of the bar, kept inside the lane. */
const under = (share: number, width: number) => `clamp(0px, calc(${share * 100}% - ${width / 2}px), calc(100% - ${width}px))`;
/** My square is 32 px wide, a face 28 px; in a big race they keep 4 px of air between them. */
const SQUARE = 32;
const FACE = 28;
const AIR = 4;

/** True while a race is on: the header hands its progress bar over to `RaceBar`. */
export const useRaceFill = () => useAppStore((state) => state.racePlaying);

/** A rider's ring: its team's colour in a team race, else the player's own. */
const ringOf = (player: RacePlayer) => {
  const team = teamOf(player);
  return team === null ? FILL[socialColor(player.color)] : TEAM_FILL[team];
};

function FaceRider({ player, left, src, front }: { player: RacePlayer; left: string; src?: string; front: boolean }) {
  return (
    <span className={`${RIDER} w-7 ${front ? 'z-20' : 'z-10'}`} style={{ left }}>
      <span className={`grid h-7 w-7 place-items-center rounded-full border-2 border-ui-surface p-px ${ringOf(player)}`}>
        <Avatar name={player.name} color={socialColor(player.color)} size="sm" src={src} className="size-full! ring-0!" />
      </span>
    </span>
  );
}

/**
 * One solid bar in my colour with every player's face just below their position. A big room has no room for faces
 * on a phone, so the others ride under the bar as small dots in one quiet colour, and two riders sit over them:
 * the leader's face, and mine as a square in my colours that wears my place. The two never touch: the leader's
 * face steps right, and at the end of the lane my square steps left. Tapping the bar opens everyone by place.
 * In a team race the bar and my square wear my team's colour, faces ring in theirs, and the bar opens the teams.
 */
export function RaceBar() {
  const race = useAppStore((state) => (state.racePlaying ? state.race : null));
  const me = useAppStore((state) => state.socialMe);
  const photo = useProfileAvatar();
  const [standingsOpen, setStandingsOpen] = useState(false);
  if (!race) return null;
  const riders = race.players
    .filter((player) => !player.left)
    .map((player) => {
      const progress = player.total > 0 ? Math.min(1, player.answered / player.total) : 0;
      return { player, progress, share: Math.max(0.04, Math.min(player.finishedAt === null && progress === 1 ? 0.97 : 1, progress)) };
    });
  const mine = riders.find((r) => r.player.id === me) ?? riders[0];
  if (!mine) return null;
  const crowd = riders.length > FACES_MAX;
  const myTeam = race.teams ? teamOf(mine.player) : null;
  const tappable = crowd || myTeam !== null;
  // Whoever is furthest along; a finished player outranks one still reviewing at the end of the bar.
  const leader = riders.reduce((best, r) => (r.share > best.share ? r : best), mine);
  const placeOf = (rider: (typeof riders)[number]) => rider.player.place ?? 1 + riders.filter((r) => r.player.place !== null || r.progress > rider.progress).length;
  const place = placeOf(mine);
  const fill = ringOf(mine.player);
  const squareStyle = avatarStyle(myTeam === null ? socialColor(mine.player.color) : TEAM_COLORS[myTeam]);
  const square = under(mine.share, SQUARE);
  return (
    <div className="pointer-events-none absolute inset-0">
      {tappable && (
        <button
          type="button"
          aria-label={myTeam !== null ? 'Team race standings' : `Race standings, you are ${place}${suffix(place)} of ${riders.length}`}
          onClick={() => setStandingsOpen(true)}
          className="pointer-events-auto absolute inset-0 rounded-control outline-none focus-ring"
        />
      )}
      <div aria-hidden className="absolute inset-0">
        <div className="absolute inset-x-0 top-1/2 h-5 -translate-y-1/2 overflow-hidden rounded-full">
          <span
            className={`absolute inset-y-0 left-0 rounded-full transition-[width] duration-500 ease-out motion-reduce:transition-none ${fill}`}
            style={{ width: `${mine.share * 100}%` }}
          >
            {/* Shine lives inside the fill so it can never run ahead of it. */}
            <span className="absolute inset-x-2 top-1 h-1.5 rounded-full bg-white/30" />
          </span>
        </div>
        {/* The pack rides in the riders' row, behind my square and the leader's face (the owner's pick). Two players
            on one spot show darker. */}
        {crowd && riders.map(({ player, share }) => player === mine.player || player === leader.player ? null : (
          <span
            key={player.id}
            className="absolute top-[calc(50%+0.75rem+14px)] size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ui-ink-strong/55 ring-[1.5px] ring-ui-practice-canvas transition-[left] duration-500 ease-out motion-reduce:transition-none"
            style={{ left: `clamp(4px, ${share * 100}%, calc(100% - 4px))` }}
          />
        ))}
        {crowd ? (
          <>
            <span className={`${RIDER} z-20 w-8`} style={{ left: leader === mine ? square : `min(${square}, calc(100% - ${FACE + AIR + SQUARE}px))` }}>
              <span className={`grid size-full place-items-center rounded-sm border-2 border-ui-surface p-px ${fill}`}>
                <span className="flex size-full items-baseline justify-center rounded-xs pt-1 text-xs font-black leading-none tabular-nums" style={squareStyle}>
                  {/* A team race is won together: my square says where I am, not my place. */}
                  {myTeam !== null ? <span className="text-[10px]">You</span> : <>{place}<span className="text-[8px]">{suffix(place)}</span></>}
                </span>
              </span>
            </span>
            {leader !== mine && (
              <FaceRider
                player={leader.player}
                left={`min(calc(100% - ${FACE}px), max(${under(leader.share, FACE)}, calc(${square} + ${SQUARE + AIR}px)))`}
                src={leader.player.image}
                front={false}
              />
            )}
          </>
        ) : riders.map(({ player, share }) => (
          <FaceRider key={player.id} player={player} left={under(share, FACE)} src={player === mine.player ? photo : player.image} front={player === mine.player} />
        ))}
      </div>
      {tappable && (
        <RaceStandings
          open={standingsOpen}
          onClose={() => setStandingsOpen(false)}
          standings={riders.map((rider) => ({ player: rider.player, progress: rider.progress, place: placeOf(rider) })).sort((a, b) => a.place - b.place)}
          me={mine.player.id}
          photo={photo}
          fillClassName={fill}
          teams={myTeam !== null ? teamScores(race) : undefined}
        />
      )}
    </div>
  );
}
