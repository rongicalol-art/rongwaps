/**
 * Quiz race rules, shared by the games Worker (authority) and the app (types).
 * The room never sends questions: every player builds the same mixed quiz locally from
 * `selection` and `seed`, and reports only progress counts.
 */
import { RACE_BOOKS } from './courseAccess';

export const RACE_TYPES = ['meaning', 'listen', 'hanzi', 'match', 'pinyin', 'build'] as const;
export type RaceType = typeof RACE_TYPES[number];

/** Old typing picks are Pinyin; retired True or false picks fall out (no remaining picks means Mixed). */
export function normalizeQuizTypes(value: unknown): RaceType[] {
  if (!Array.isArray(value)) return [];
  const types = value.map((type: unknown) => type === 'typing' ? 'pinyin' : type);
  return [...new Set(types.filter((type): type is RaceType => RACE_TYPES.some((id) => id === type)))];
}
/** Profile avatar palette keys a player may show; anything else becomes the first. */
export const SOCIAL_COLORS = ['blue', 'honey', 'jade', 'plum', 'ink'] as const;
export type SocialColor = typeof SOCIAL_COLORS[number];
export const socialColor = (value: unknown): SocialColor => SOCIAL_COLORS.find(color => color === value) ?? 'blue';
/** Display names are self-chosen profile names, trimmed and capped. */
/** Drops control characters (newlines too unless `keepNewlines`). */
export const stripControl = (text: string, keepNewlines = false) => Array.from(text)
  .filter((char) => { const code = char.charCodeAt(0); return (code >= 32 && code !== 127) || (keepNewlines && code === 10); }).join('');
export const socialName = (value: unknown): string => typeof value === 'string' ? stripControl(value).trim().slice(0, 30) : '';
export const MAX_SOCIAL_IMAGE_LENGTH = 2048;
/** Whose photo this may be: an account's own uploads, and only the Google photo its sign-in carries. */
export interface ImageOwner { uid: string; google?: string }
/**
 * Only provider avatars and signed profile-media URLs (avatar, or the cover a visit card shows) are shared. With
 * `owner` (every photo a client sends), a Google photo must be that account's own and an upload must sit in its
 * own folder: anyone could otherwise show a Blogger image or another learner's photo as their face.
 */
export function socialImage(value: unknown, supabaseUrl?: string, file: 'avatar' | 'cover' = 'avatar', owner?: ImageOwner): string | undefined {
  if (typeof value !== 'string' || !value || value.length > MAX_SOCIAL_IMAGE_LENGTH) return undefined;
  try {
    const image = new URL(value);
    if (image.protocol !== 'https:' || image.username || image.password || image.hash) return undefined;
    const providerAvatar = file === 'avatar' && (image.hostname === 'googleusercontent.com' || image.hostname.endsWith('.googleusercontent.com'))
      && (!owner || (!!owner.google && image.href === new URL(owner.google).href));
    let profileAvatar = false;
    if (supabaseUrl) {
      const storage = new URL(supabaseUrl);
      const folder = /^\/storage\/v1\/object\/sign\/profile-media\/([^/]+)\/(?:avatar|cover)\.webp$/.exec(image.pathname)?.[1];
      profileAvatar = image.origin === storage.origin && image.pathname.endsWith(`/${file}.webp`) && !!folder
        && (!owner || decodeURIComponent(folder) === owner.uid);
    }
    return providerAvatar || profileAvatar ? image.href : undefined;
  } catch { return undefined; }
}
export const MAX_PLAYERS = 20;
/** A room listing carries this many faces; `count` says how many players there are. */
export const SUMMARY_FACES = 6;
/** Offered beside the room's socket protocol by app versions that read `RaceCounts` frames. */
export const COUNTS_PROTOCOL = 'quiz-race.counts';
export const DISCONNECT_GRACE_MS = 60_000;
/** How long a seat may be offline before the host can start the round without it. */
export const CONNECT_GRACE_MS = 5000;
export const REVIEW_GRACE_MS = 5 * 60_000;
export const ROOM_CODE = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;
const ROOM_TTL_MS = 30 * 60_000;
const RACE_MS = 10 * 60_000;
export const PREPARATION_TIMEOUT_MS = 60_000;
const MAX_WORDS = 2000;

/** One book (`RACE_BOOKS`), its lessons ("0" = Introduction) to their picked parts (1–3); `types` empty = Mixed. */
export interface RaceSelection { book: number; lessons: Record<string, number[]>; types: RaceType[] }
export interface RacePlayer {
  id: string; name: string; color: string; image?: string;
  answered: number; total: number; correct: number;
  finishedAt: number | null; place: number | null; left: boolean;
  preparedAt?: number | null;
  planHash?: string;
  reviewFlow?: number;
  leftReason?: 'left' | 'disconnected' | 'preparation-timeout' | 'removed';
  /** Null while connected; persisted so eviction cannot reset a disconnected seat's grace period. */
  disconnectedAt?: number | null;
  /** In a team race: which of the two teams (`TEAM_COLORS`) this seat plays for. */
  team?: TeamId;
}
export interface RaceRoomState {
  code: string; hostId: string; open: boolean; announced: boolean; selection: RaceSelection; seed: string;
  phase: 'lobby' | 'preparing' | 'race' | 'review' | 'results'; players: RacePlayer[]; prepareError?: 'not-ready' | 'content-mismatch' | 'client-mismatch';
  startedAt: number | null; deadline: number; reviewDeadline?: number; prepareDeadline?: number; expiresAt: number; round: number;
  revision?: number;
  /** Players the host removed; they cannot rejoin this room. */
  removed?: string[];
  /** Team race: the room plays as two even teams, scored by right answers. Absent = everyone for themselves. */
  teams?: boolean;
}
export type RaceSnapshot = RaceRoomState & { serverTime: number; connected: string[] };
/**
 * Answer counts of the players who moved since the last frame, as `[id, answered, correct, total]`. During a race
 * the room sends these instead of the whole room: with 20 players a full snapshot per answer is about 100 times the data.
 */
export interface RaceCounts { type: 'counts'; round: number; players: Array<[id: string, answered: number, correct: number, total: number]> }
export type RaceAction =
  | { type: 'settings'; selection: RaceSelection; open: boolean; teams?: boolean }
  | { type: 'start' | 'rematch' | 'leave' | 'shuffle' }
  | { type: 'remove'; id: string }
  | { type: 'ready'; planHash: string; reviewFlow: 0 | 1 }
  | { type: 'progress'; answered: number; total: number; correct: number; reviewComplete: boolean };
export type RaceFrame = RaceAction & { round: number };

/** Room listing shown in the Rooms tab and in invites. */
export interface RaceRoomSummary {
  code: string; host: string; hostColor: string; hostImage?: string; players: Array<{ name: string; color: string; image?: string }>;
  /** Players in the room; `players` holds only the first few faces. Absent from older rooms. */
  count?: number;
  selection: RaceSelection; open: boolean; joinable: boolean;
  /** A team race room. */
  teams?: boolean;
  expiresAt?: number; revision?: number;
}

const isCount = (value: unknown): value is number => Number.isInteger(value) && Number(value) >= 0 && Number(value) <= MAX_WORDS;

export function parseSelection(value: unknown): RaceSelection {
  const data = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  // Older clients send no book: their picks are Book 1.
  const book = data.book === undefined ? 1 : Number(data.book);
  const range = RACE_BOOKS[book];
  if (!range) throw new Error('Pick a book everyone can open.');
  const lessons: Record<string, number[]> = {};
  const input = data.lessons && typeof data.lessons === 'object' ? data.lessons as Record<string, unknown> : {};
  for (const [key, parts] of Object.entries(input)) {
    const lesson = Number(key);
    if (!Number.isInteger(lesson) || lesson < range.first || lesson > range.last || !Array.isArray(parts)) continue;
    const picked = [...new Set(parts.filter((part): part is number => Number.isInteger(part) && part >= 1 && part <= (lesson === 0 ? 1 : 3)))].sort();
    if (picked.length) lessons[String(lesson)] = picked;
  }
  if (!Object.keys(lessons).length) throw new Error('Pick at least one lesson part.');
  return { book, lessons, types: normalizeQuizTypes(data.types) };
}

export function parseRaceAction(value: unknown): RaceFrame {
  if (!value || typeof value !== 'object') throw new Error('Invalid action.');
  const data = value as Record<string, unknown>;
  if (!Number.isSafeInteger(data.round) || Number(data.round) < 1) throw new Error('Rejoin the room to update your connection.');
  const round = Number(data.round);
  if (data.type === 'start' || data.type === 'rematch' || data.type === 'leave' || data.type === 'shuffle') return { type: data.type, round };
  if (data.type === 'remove' && typeof data.id === 'string' && data.id.length > 0 && data.id.length <= 64) return { type: 'remove', id: data.id, round };
  if (data.type === 'ready' && typeof data.planHash === 'string' && /^[a-f\d]{64}$/i.test(data.planHash)) return { type: 'ready', planHash: data.planHash.toLowerCase(), reviewFlow: data.reviewFlow === 1 ? 1 : 0, round };
  // Older apps send no `teams`: their host's change keeps the room's mode.
  if (data.type === 'settings') return { type: 'settings', selection: parseSelection(data.selection), open: data.open === true, ...(typeof data.teams === 'boolean' ? { teams: data.teams } : {}), round };
  if (data.type === 'progress' && isCount(data.answered) && isCount(data.total) && isCount(data.correct)) {
    return { type: 'progress', answered: data.answered, total: data.total, correct: Math.min(data.correct, data.answered), reviewComplete: data.reviewComplete === true, round };
  }
  throw new Error('Invalid action.');
}

export function newRaceRoom(code: string, selection: RaceSelection, open: boolean, seed: string, now: number): RaceRoomState {
  return { code, hostId: '', open, announced: false, selection, seed, phase: 'lobby', players: [], prepareError: undefined, startedAt: null, deadline: 0, reviewDeadline: 0, prepareDeadline: 0, expiresAt: now + ROOM_TTL_MS, round: 1 };
}

const fresh = (player: RacePlayer): RacePlayer => ({ ...player, answered: 0, total: 0, correct: 0, finishedAt: null, place: null, preparedAt: null, planHash: undefined, reviewFlow: undefined, leftReason: undefined });

/** The seat colour: the player's profile colour when nobody in the room has it, else the first free one. */
function seatColor(room: RaceRoomState, wanted: string): SocialColor {
  const taken = new Set(room.players.filter(player => !player.left).map(player => player.color));
  const profile = socialColor(wanted);
  return !taken.has(profile) ? profile : SOCIAL_COLORS.find(color => !taken.has(color)) ?? profile;
}

export function enterRace(room: RaceRoomState, id: string, name: string, color: string, now: number, image?: string): RacePlayer {
  advanceRace(room, now);
  if (now >= room.expiresAt) throw new Error('This room has expired.');
  if (room.removed?.includes(id)) throw new Error('The host removed you from this room.');
  const existing = room.players.find(player => player.id === id);
  if (existing) {
    let rejoining = false;
    if (existing.left) {
      if (room.phase !== 'results') throw new Error('This round is already underway. Rejoin after the room is ready for another round.');
      existing.left = false;
      existing.leftReason = undefined;
      rejoining = true;
    }
    existing.name = name; existing.image = image;
    if (rejoining) existing.disconnectedAt = null;
    return existing;
  }
  if (room.phase !== 'lobby') throw new Error('This race has already started.');
  if (room.players.length >= MAX_PLAYERS) throw new Error('This room is full.');
  const player: RacePlayer = fresh({ id, name, color: seatColor(room, color), image, answered: 0, total: 0, correct: 0, finishedAt: null, place: null, left: false, disconnectedAt: null });
  room.players.push(player);
  if (!room.hostId) room.hostId = id;
  balanceTeams(room);
  return player;
}

function finishIfDone(room: RaceRoomState, now: number) {
  if (room.phase !== 'race' && room.phase !== 'review') return;
  const racing = room.players.filter(player => !player.left);
  if (racing.every(player => player.finishedAt !== null)) { room.phase = 'results'; return; }
  if (room.phase === 'race' && now >= room.deadline) {
    room.phase = 'review';
    room.reviewDeadline = room.deadline + REVIEW_GRACE_MS;
    room.expiresAt = Math.max(room.expiresAt, room.reviewDeadline);
  }
  if (room.phase === 'review' && now >= (room.reviewDeadline ?? room.deadline)) room.phase = 'results';
}

function beginRace(room: RaceRoomState, now: number) {
  const players = room.players.filter(player => !player.left);
  if (room.phase !== 'preparing' || players.length < 2 || players.some(player => player.preparedAt == null || player.disconnectedAt != null)) return false;
  if (players.some(player => player.reviewFlow !== 1)) {
    room.phase = 'results'; room.prepareError = 'client-mismatch'; room.prepareDeadline = 0;
    return false;
  }
  room.phase = 'race'; room.startedAt = now; room.deadline = now + RACE_MS; room.reviewDeadline = 0; room.prepareDeadline = 0;
  room.expiresAt = Math.max(room.expiresAt, room.deadline + 5 * 60_000);
  return true;
}

/** Applies one validated action from `userId`; throws a readable error for the client. */
export function applyRaceAction(room: RaceRoomState, userId: string, action: RaceAction & { round?: number }, now: number, newSeed: () => string, random: () => number = Math.random) {
  advanceRace(room, now);
  if (now >= room.expiresAt) throw new Error('This room has expired.');
  if (action.type !== 'leave' && action.round !== room.round) throw new Error('This round has ended.');
  const player = room.players.find(entry => entry.id === userId);
  if (!player || player.left) throw new Error('Join the room first.');
  const isHost = room.hostId === userId;
  if (action.type === 'settings') {
    if (!isHost || room.phase !== 'lobby') throw new Error('Only the host can change the quiz.');
    room.selection = action.selection; room.open = action.open;
    if (action.teams !== undefined && action.teams !== !!room.teams) {
      if (action.teams) room.teams = true; else delete room.teams;
      balanceTeams(room, random);
    }
  } else if (action.type === 'shuffle') {
    if (!isHost || room.phase !== 'lobby' || !room.teams) throw new Error('Only the host can shuffle the teams.');
    shuffleTeams(room, random);
  } else if (action.type === 'start') {
    if (!isHost || room.phase !== 'lobby') throw new Error('Only the host can start.');
    if (room.players.filter(entry => entry.disconnectedAt == null).length < 2) throw new Error('Wait for at least two players to connect.');
    // A seat is offline for a moment while its player joins or reconnects: never start over someone on their way in.
    if (room.players.some(entry => entry.disconnectedAt != null && now - entry.disconnectedAt < CONNECT_GRACE_MS)) throw new Error('Someone is still connecting. Try again in a few seconds.');
    // In a big room someone is always offline: the round starts without them instead of waiting out their minute.
    for (const entry of [...room.players]) if (entry.disconnectedAt != null) depart(room, entry.id, now, 'disconnected');
    balanceTeams(room);
    room.phase = 'preparing'; room.prepareError = undefined; room.startedAt = null; room.deadline = 0; room.reviewDeadline = 0; room.prepareDeadline = now + PREPARATION_TIMEOUT_MS;
    for (const entry of room.players) if (!entry.left) { entry.preparedAt = null; entry.planHash = undefined; entry.reviewFlow = undefined; }
  } else if (action.type === 'ready') {
    if (room.phase !== 'preparing') return;
    const otherPlanHash = room.players.find(entry => !entry.left && entry.planHash)?.planHash;
    if (otherPlanHash && otherPlanHash !== action.planHash) {
      room.phase = 'results'; room.prepareError = 'content-mismatch'; room.prepareDeadline = 0;
      return;
    }
    player.planHash = action.planHash;
    player.reviewFlow = action.reviewFlow;
    player.preparedAt ??= now;
    beginRace(room, now);
  } else if (action.type === 'progress') {
    if ((room.phase !== 'race' && room.phase !== 'review') || player.finishedAt !== null) return;
    if (!action.total || (player.total && player.total !== action.total)) throw new Error('The quiz deck changed. Leave and start a new race.');
    const reported = Math.min(action.answered, action.total);
    if (action.reviewComplete && reported < action.total) throw new Error('The review is not complete.');
    // Order-independent: a lost, merged or early frame never costs points. The latest counts win, capped by answered.
    const answered = Math.max(player.answered, reported);
    player.correct = Math.max(player.correct, Math.min(action.correct, answered));
    player.total = action.total;
    player.answered = answered;
    if (player.total > 0 && player.answered >= player.total && action.reviewComplete) {
      player.finishedAt = now;
      player.place = room.players.filter(entry => entry.place !== null).length + 1;
    }
    finishIfDone(room, now);
  } else if (action.type === 'leave') {
    depart(room, userId, now);
    failPreparationIfUnderstaffed(room);
  } else if (action.type === 'remove') {
    if (!isHost || (room.phase !== 'lobby' && room.phase !== 'results')) throw new Error('Only the host can remove players before a round.');
    const target = room.players.find(entry => entry.id === action.id && !entry.left);
    if (!target || target.id === userId) throw new Error('That player is not in this room.');
    room.removed = [...new Set([...(room.removed ?? []), target.id])];
    depart(room, target.id, now, 'removed');
  } else if (action.type === 'rematch') {
    if (!isHost || room.phase !== 'results') throw new Error('Only the host can start a rematch.');
    room.players = room.players.filter(entry => !entry.left).map(fresh);
    room.phase = 'lobby'; room.prepareError = undefined; room.startedAt = null; room.deadline = 0; room.reviewDeadline = 0; room.prepareDeadline = 0; room.round += 1; room.seed = newSeed();
    balanceTeams(room);
    room.expiresAt = now + ROOM_TTL_MS;
  }
}

function depart(room: RaceRoomState, userId: string, now: number, reason: RacePlayer['leftReason'] = 'left') {
  if (room.phase === 'lobby') { room.players = room.players.filter(entry => entry.id !== userId); balanceTeams(room); }
  else { const player = room.players.find(entry => entry.id === userId); if (player) { player.left = true; player.leftReason = reason; } }
  if (room.hostId === userId) room.hostId = room.players.find(entry => !entry.left && entry.disconnectedAt == null)?.id
    ?? room.players.find(entry => !entry.left)?.id ?? '';
  if (!room.players.some(entry => !entry.left)) { room.expiresAt = now; room.open = false; room.hostId = ''; }
  finishIfDone(room, now);
}

function failPreparationIfUnderstaffed(room: RaceRoomState) {
  if (room.phase !== 'preparing' || room.players.filter(player => !player.left).length >= 2) return;
  room.phase = 'results'; room.prepareError = 'not-ready'; room.prepareDeadline = 0;
}

/**
 * Counts only ever grow, so a late, repeated or merged frame is harmless. Returns `race` itself when nothing changed.
 * The app also uses it for the learner's own answer, which then shows without waiting for the room.
 */
export function applyRaceCounts<T extends RaceRoomState>(race: T, counts: Pick<RaceCounts, 'round' | 'players'>): T {
  if (race.round !== counts.round || (race.phase !== 'race' && race.phase !== 'review')) return race;
  let changed = false;
  const players = race.players.map((player) => {
    const entry = counts.players.find(([id]) => id === player.id);
    if (!entry || player.left || player.finishedAt !== null) return player;
    const [, reported, right, total] = entry;
    const answered = Math.max(player.answered, Math.min(reported, total));
    const correct = Math.max(player.correct, Math.min(right, answered));
    if (answered === player.answered && correct === player.correct && total === player.total) return player;
    changed = true;
    return { ...player, answered, correct, total };
  });
  return changed ? { ...race, players } : race;
}

/** The two teams' colours, from the profile palette (fixed across book themes, never answer-feedback green or amber). */
export const TEAM_COLORS = ['blue', 'plum'] as const satisfies readonly SocialColor[];
export type TeamId = 0 | 1;
export const TEAM_NAMES = ['Blue', 'Plum'] as const;

/**
 * Before a round every seat has a team and the two differ by at most one player: a newcomer joins the smaller team
 * (Blue on a tie), and when someone leaves, the newest player of the bigger team moves over. During a round nobody
 * moves. Without team race the seats carry no team.
 */
function balanceTeams(room: RaceRoomState, random: () => number = Math.random) {
  if (!room.teams) { for (const player of room.players) delete player.team; return; }
  if (room.phase !== 'lobby') return;
  const present = room.players.filter(player => !player.left);
  const size = (team: TeamId) => present.filter(player => player.team === team).length;
  const unplaced = present.filter(player => player.team !== 0 && player.team !== 1);
  // Turning team race on deals everyone at random; a single newcomer just fills the smaller side.
  if (unplaced.length > 1) shuffleInPlace(unplaced, random);
  for (const player of unplaced) player.team = size(1) < size(0) ? 1 : 0;
  for (;;) {
    const [small, big]: TeamId[] = size(0) < size(1) ? [0, 1] : [1, 0];
    if (size(big) - size(small) <= 1) return;
    const newest = present.filter(player => player.team === big).at(-1);
    if (!newest) return;
    newest.team = small;
  }
}

function shuffleInPlace<T>(items: T[], random: () => number) {
  for (let index = items.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [items[index], items[other]] = [items[other], items[index]];
  }
  return items;
}

/** The host's Shuffle: a fresh even split, and a different one whenever the room has more than one way to split. */
function shuffleTeams(room: RaceRoomState, random: () => number) {
  const present = room.players.filter(player => !player.left);
  const before = present.map(player => player.team).join();
  const order = shuffleInPlace([...present], random);
  const half = Math.ceil(order.length / 2);
  // On an odd count the extra player lands on either side.
  const firstTeam: TeamId = random() < 0.5 ? 0 : 1;
  order.forEach((player, index) => { player.team = (index < half ? firstTeam : 1 - firstTeam) as TeamId; });
  if (present.map(player => player.team).join() !== before) return;
  // The deal came out the same: two players swap sides, so Shuffle always visibly does something.
  const a = order.find(player => player.team === 0);
  const b = order.find(player => player.team === 1);
  if (a && b) { a.team = 1; b.team = 0; }
}

export interface TeamScore {
  team: TeamId;
  /** Players who raced for this team, including any who left during the round. */
  size: number;
  /** Right answers of the team's players added up. */
  correct: number;
  /** What the teams are compared by: right answers, evened out when this team had fewer players. */
  score: number;
}

/**
 * A team's score is its right answers; speed earns nothing. When one team has fewer players (an odd room, or a seat
 * that never loaded the round) each of its answers counts a little more, so both teams can reach the same score.
 * A player who leaves mid-round keeps the answers already given, and the team plays on a player short; one who left
 * before a first answer (or never loaded the round) counts as never having played.
 */
export function teamScores(room: Pick<RaceRoomState, 'players'>): [TeamScore, TeamScore] {
  const racing = room.players.filter(player => (player.team === 0 || player.team === 1) && (!player.left || (player.leftReason !== 'preparation-timeout' && player.leftReason !== 'removed' && player.total > 0)));
  const sizes = ([0, 1] as const).map(team => racing.filter(player => player.team === team).length);
  const largest = Math.max(...sizes);
  return ([0, 1] as const).map(team => {
    const correct = racing.filter(player => player.team === team).reduce((sum, player) => sum + player.correct, 0);
    const size = sizes[team];
    return { team, size, correct, score: size && size < largest ? Math.round(correct * largest / size) : correct };
  }) as [TeamScore, TeamScore];
}

/** The winning team, or null for a tie. */
export function winningTeam(scores: readonly [TeamScore, TeamScore]): TeamId | null {
  return scores[0].score === scores[1].score ? null : scores[0].score > scores[1].score ? 0 : 1;
}

/** One quiz party round for the owner's play counts: no names, account IDs or answers. */
export interface RaceTally {
  code: string; round: number; startedAt: number; players: number; finished: number; ended: boolean;
  book: number; mixed: boolean; open: boolean;
  /** A team race round. */
  teams?: boolean;
}

/** What a change from `previous` to `room` adds to the play counts: a round that began racing or reached its results. */
export function raceTally(previous: RaceRoomState, room: RaceRoomState): RaceTally | null {
  const sameRound = previous.round === room.round;
  // A rematch can land before the old round's results were ever saved: count that round's end from its last saved state.
  if (!sameRound && previous.startedAt != null && (previous.phase === 'race' || previous.phase === 'review')) return tallyOf(previous, true);
  if (room.startedAt == null || room.prepareError) return null;
  const started = room.phase === 'race' && (!sameRound || previous.phase !== 'race');
  const ended = room.phase === 'results' && (!sameRound || previous.phase !== 'results');
  if (!started && !ended) return null;
  return tallyOf(room, ended);
}

function tallyOf(room: RaceRoomState, ended: boolean): RaceTally {
  return {
    code: room.code, round: room.round, startedAt: room.startedAt ?? 0, players: room.players.filter(player => !player.left).length, ended,
    finished: room.players.filter(player => player.finishedAt !== null).length,
    book: room.selection.book, mixed: room.selection.types.length === 0, open: room.open, ...(room.teams ? { teams: true } : {}),
  };
}

/** Deadlines and lost connections progress even when every browser has gone away. */
export function advanceRace(room: RaceRoomState, now: number) {
  for (const player of [...room.players]) {
    if (!player.left && player.disconnectedAt != null && now - player.disconnectedAt >= DISCONNECT_GRACE_MS) depart(room, player.id, now, 'disconnected');
  }
  failPreparationIfUnderstaffed(room);
  if (room.phase === 'preparing' && now >= (room.prepareDeadline ?? 0)) {
    for (const player of [...room.players]) if (!player.left && (player.preparedAt == null || player.disconnectedAt != null)) depart(room, player.id, now, 'preparation-timeout');
    if (!beginRace(room, now) && room.players.some(player => !player.left)) {
      room.phase = 'results'; room.prepareError = 'not-ready'; room.prepareDeadline = 0;
    } else if (room.phase === 'preparing') {
      room.phase = 'results'; room.prepareError = 'not-ready'; room.prepareDeadline = 0;
    }
  } else beginRace(room, now);
  finishIfDone(room, now);
}

export function summarizeRoom(room: RaceRoomState): RaceRoomSummary {
  const host = room.players.find(player => player.id === room.hostId);
  const present = room.players.filter(player => !player.left);
  return {
    code: room.code, host: host?.name ?? '', hostColor: host?.color ?? '', hostImage: host?.image,
    players: present.slice(0, SUMMARY_FACES).map(player => ({ name: player.name, color: player.color, image: player.image })),
    count: present.length,
    selection: room.selection, open: room.open, ...(room.teams ? { teams: true } : {}),
    joinable: room.phase === 'lobby' && present.length > 0 && present.length < MAX_PLAYERS,
    expiresAt: room.expiresAt, revision: room.revision ?? 0,
  };
}
