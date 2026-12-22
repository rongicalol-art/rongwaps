import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceRace, applyRaceAction, applyRaceCounts, CONNECT_GRACE_MS, DISCONNECT_GRACE_MS, MAX_PLAYERS, enterRace, newRaceRoom, parseRaceAction, parseSelection, raceTally, REVIEW_GRACE_MS, socialImage, summarizeRoom, teamScores, winningTeam, type RaceRoomState } from '../../shared/quizRace';
import { chatText, nextChatRate, parseLobbyMessage, type ChatRate } from '../../shared/lobby';
import { RACE_TYPES } from '../../shared/quizRace';
import type { QuizTypeId } from '../../src/utils/vocabulary/quizDirector';

const seed = () => 'next';
const planHash = 'a'.repeat(64);
const ready = (room: ReturnType<typeof newRaceRoom>, ids: string[], now: number) => {
  for (const id of ids) applyRaceAction(room, id, { type: 'ready', planHash, reviewFlow: 1, round: room.round }, now++, seed);
};

test('race types stay in step with the quiz director', () => {
  const ids: readonly QuizTypeId[] = RACE_TYPES;
  assert.equal(ids.length, 6);
});

test('selection keeps only beta lessons and real parts', () => {
  assert.deepEqual(parseSelection({ lessons: { 0: [1], 8: [3, 3, 2], 9: [1], 16: [1, 2, 3], 17: [1], x: [1], 2: [0, 4] }, types: ['build', 'bad'] }), { book: 1, lessons: { 0: [1], 8: [2, 3], 9: [1], 16: [1, 2, 3] }, types: ['build'] });
  assert.throws(() => parseSelection({ lessons: { 2: [] } }));
  assert.deepEqual(parseSelection({ lessons: { 1: [1] }, types: ['true-false'] }).types, []);
  assert.deepEqual(parseSelection({ lessons: { 1: [1] }, types: ['true-false', 'typing', 'pinyin', 'build'] }).types, ['pinyin', 'build']);
});

test('social profile images only allow Google avatars and signed profile avatar URLs', () => {
  const storage = 'https://project.supabase.co';
  assert.equal(socialImage('https://lh3.googleusercontent.com/a/photo=s96-c', storage), 'https://lh3.googleusercontent.com/a/photo=s96-c');
  assert.equal(socialImage('https://project.supabase.co/storage/v1/object/sign/profile-media/user/avatar.webp?token=secret', storage), 'https://project.supabase.co/storage/v1/object/sign/profile-media/user/avatar.webp?token=secret');
  assert.equal(socialImage('http://lh3.googleusercontent.com/a/photo', storage), undefined);
  assert.equal(socialImage('https://evil.example/avatar.png', storage), undefined);
  assert.equal(socialImage('https://project.supabase.co/storage/v1/object/sign/profile-media/user/cover.webp?token=secret', storage), undefined);
  assert.equal(socialImage(`https://lh3.googleusercontent.com/${'a'.repeat(2100)}`, storage), undefined);
});

test('a photo a client sends must be its own: its sign-in Google photo or its own upload folder', () => {
  const storage = 'https://project.supabase.co';
  const google = 'https://lh3.googleusercontent.com/a/me=s96-c';
  const owner = { uid: 'user', google };
  assert.equal(socialImage(google, storage, 'avatar', owner), google);
  assert.equal(socialImage('https://blogger.googleusercontent.com/img/anything.png', storage, 'avatar', owner), undefined, 'any other Google-hosted image');
  assert.equal(socialImage(google, storage, 'avatar', { uid: 'user' }), undefined, 'no Google photo in the sign-in');
  const own = 'https://project.supabase.co/storage/v1/object/sign/profile-media/user/avatar.webp?token=secret';
  assert.equal(socialImage(own, storage, 'avatar', owner), own);
  assert.equal(socialImage(own.replace('/user/', '/someone-else/'), storage, 'avatar', owner), undefined, 'a classmate’s photo');
  const cover = own.replace('avatar.webp', 'cover.webp');
  assert.equal(socialImage(cover, storage, 'cover', { uid: 'user' }), cover);
  assert.equal(socialImage(cover.replace('/user/', '/x/'), storage, 'cover', { uid: 'user' }), undefined);
});

test('visit cards may carry only a signed profile cover URL', () => {
  const storage = 'https://project.supabase.co';
  const cover = 'https://project.supabase.co/storage/v1/object/sign/profile-media/user/cover.webp?token=secret';
  assert.equal(socialImage(cover, storage, 'cover'), cover);
  assert.equal(socialImage('https://project.supabase.co/storage/v1/object/sign/profile-media/user/avatar.webp?token=secret', storage, 'cover'), undefined);
  assert.equal(socialImage('https://lh3.googleusercontent.com/a/photo=s96-c', storage, 'cover'), undefined);
});

test('visit card messages keep only bounded, known fields', () => {
  const card = { cv: 'jade', b: 1, w: 214, k: 168, st: 12, s: 1788220800000, ci: 'https://x.test/cover.webp', extra: 'dropped' };
  assert.deepEqual(parseLobbyMessage({ t: 'card', to: 'user-b', v: card }), { t: 'card', to: 'user-b', v: { cv: 'jade', b: 1, w: 214, k: 168, st: 12, s: 1788220800000, ci: 'https://x.test/cover.webp' } });
  assert.deepEqual(parseLobbyMessage({ t: 'card', to: 'user-b', v: { ...card, cv: 'neon' } }), { t: 'card', to: 'user-b', v: null });
  assert.deepEqual(parseLobbyMessage({ t: 'card', to: 'user-b', v: { ...card, w: -1 } }), { t: 'card', to: 'user-b', v: null });
  assert.deepEqual(parseLobbyMessage({ t: 'card-ask', u: 'user-b' }), { t: 'card-ask', u: 'user-b' });
  assert.throws(() => parseLobbyMessage({ t: 'card-ask', u: '' }));
  assert.throws(() => parseLobbyMessage({ t: 'card', to: 'x'.repeat(65), v: card }));
});

test('race places are awarded only after all missed words are corrected', () => {
  const room = newRaceRoom('ABCDEF', parseSelection({ lessons: { 1: [1] } }), false, 's', 0);
  enterRace(room, 'a', 'A', 'blue', 0); enterRace(room, 'b', 'B', 'jade', 0);
  applyRaceAction(room, 'a', { type: 'start', round: 1 }, 1, seed);
  ready(room, ['a', 'b'], 2);
  applyRaceAction(room, 'a', { type: 'progress', round: 1, answered: 2, total: 2, correct: 1, reviewComplete: false }, 5, seed);
  assert.equal(room.players[0].finishedAt, null);
  assert.equal(room.players[0].place, null);
  assert.equal(room.phase, 'race');
  applyRaceAction(room, 'b', { type: 'progress', round: 1, answered: 2, total: 2, correct: 2, reviewComplete: true }, 6, seed);
  assert.equal(room.players[1].place, 1);
  assert.equal(room.phase, 'race', 'another player remains in review');
  applyRaceAction(room, 'a', { type: 'progress', round: 1, answered: 2, total: 2, correct: 1, reviewComplete: true }, 7, seed);
  assert.equal(room.players[0].place, 2);
  assert.equal(room.phase, 'results');
});

test('race deadline starts a bounded review window; old clients fail preparation safely', () => {
  const room = newRaceRoom('ABCDEF', parseSelection({ lessons: { 1: [1] } }), false, 's', 0);
  enterRace(room, 'a', 'A', 'blue', 0); enterRace(room, 'b', 'B', 'jade', 0);
  applyRaceAction(room, 'a', { type: 'start', round: 1 }, 1, seed);
  applyRaceAction(room, 'a', parseRaceAction({ type: 'ready', planHash, round: 1 }), 2, seed);
  applyRaceAction(room, 'b', parseRaceAction({ type: 'ready', planHash, round: 1 }), 3, seed);
  assert.equal(room.phase, 'results');
  assert.equal(room.prepareError, 'client-mismatch');

  const current = newRaceRoom('GHJKLM', parseSelection({ lessons: { 1: [1] } }), false, 's', 0);
  enterRace(current, 'a', 'A', 'blue', 0); enterRace(current, 'b', 'B', 'jade', 0);
  applyRaceAction(current, 'a', { type: 'start', round: 1 }, 1, seed);
  ready(current, ['a', 'b'], 2);
  advanceRace(current, current.deadline);
  assert.equal(current.phase, 'review');
  assert.equal(current.reviewDeadline, current.deadline + REVIEW_GRACE_MS);
  advanceRace(current, current.reviewDeadline!);
  assert.equal(current.phase, 'results');

  const delayed = newRaceRoom('NPQRST', parseSelection({ lessons: { 1: [1] } }), false, 's', 0);
  enterRace(delayed, 'a', 'A', 'blue', 0); enterRace(delayed, 'b', 'B', 'jade', 0);
  applyRaceAction(delayed, 'a', { type: 'start', round: 1 }, 1, seed);
  ready(delayed, ['a', 'b'], 2);
  advanceRace(delayed, delayed.deadline + REVIEW_GRACE_MS + 1);
  assert.equal(delayed.phase, 'results', 'a delayed alarm cannot extend the review deadline');
});

test('host leaving hands the room on; finishing order sets places; deadline ends the race', () => {
  const room = newRaceRoom('ABCDEF', parseSelection({ lessons: { 1: [1] } }), false, 's', 0);
  enterRace(room, 'a', 'A', 'blue', 0); enterRace(room, 'b', 'B', 'jade', 0); enterRace(room, 'c', 'C', 'plum', 0);
  assert.throws(() => applyRaceAction(room, 'b', { type: 'start', round: 1 }, 1, seed));
  applyRaceAction(room, 'a', { type: 'start', round: 1 }, 1, seed);
  assert.equal(room.phase, 'preparing');
  assert.equal(room.deadline, 0, 'the race clock waits for every player to prepare');
  assert.throws(() => enterRace(room, 'd', 'D', 'ink', 2), /started/);
  ready(room, ['a', 'b', 'c'], 3);
  assert.equal(room.phase, 'race');
  applyRaceAction(room, 'b', parseRaceAction({ type: 'progress', round: 1, answered: 3, total: 3, correct: 7, reviewComplete: true }), 6, seed);
  assert.equal(room.players[1].place, 1);
  assert.equal(room.players[1].correct, 3);
  applyRaceAction(room, 'a', { type: 'leave' }, 7, seed);
  assert.equal(room.hostId, 'b');
  assert.equal(room.phase, 'race');
  applyRaceAction(room, 'c', { type: 'progress', round: 1, answered: 1, total: 4, correct: 1, reviewComplete: false }, room.deadline + REVIEW_GRACE_MS + 1, seed);
  assert.equal(room.phase, 'results');
  assert.equal(summarizeRoom(room).joinable, false);
});

test('play counts: a round is tallied once when it starts and once when it ends, without names or IDs', () => {
  const room = newRaceRoom('ABCDEF', { book: 2, lessons: { 1: [1] }, types: [] }, true, 'seed', 0);
  enterRace(room, 'a', 'A', 'blue', 0); enterRace(room, 'b', 'B', 'jade', 0);
  const step = (change: () => void) => { const before = structuredClone(room); change(); return raceTally(before, room); };
  assert.equal(step(() => applyRaceAction(room, 'a', { type: 'start', round: 1 }, 1, seed)), null, 'preparing is not a game yet');
  const started = step(() => ready(room, ['a', 'b'], 2));
  assert.deepEqual(started, { code: 'ABCDEF', round: 1, startedAt: 3, players: 2, finished: 0, ended: false, book: 2, mixed: true, open: true });
  assert.equal(step(() => applyRaceAction(room, 'a', { type: 'progress', round: 1, answered: 2, total: 2, correct: 2, reviewComplete: true }, 5, seed)), null);
  const ended = step(() => applyRaceAction(room, 'b', { type: 'progress', round: 1, answered: 2, total: 2, correct: 1, reviewComplete: true }, 6, seed));
  assert.deepEqual([ended?.ended, ended?.finished, ended?.startedAt], [true, 2, 3]);
  assert.ok(!JSON.stringify(ended).match(/"[ab]"|"[AB]"/), 'no player IDs or names');
  assert.equal(step(() => advanceRace(room, 7)), null, 'results are counted once');
});

test('play counts: a rematch that arrives before results were saved still counts the old round as ended', () => {
  const room = newRaceRoom('ABCDEF', { book: 1, lessons: { 1: [1] }, types: [] }, false, 'seed', 0);
  enterRace(room, 'a', 'A', 'blue', 0); enterRace(room, 'b', 'B', 'jade', 0);
  applyRaceAction(room, 'a', { type: 'start', round: 1 }, 1, seed);
  ready(room, ['a', 'b'], 2);
  const saved = structuredClone(room);
  // Long after the deadline and review window, the host's rematch is the first request: results and rematch in one step.
  applyRaceAction(room, 'a', { type: 'rematch', round: 1 }, 3 + 20 * 60_000, seed);
  assert.equal(room.round, 2);
  assert.deepEqual(raceTally(saved, room), { code: 'ABCDEF', round: 1, startedAt: 3, players: 2, finished: 0, ended: true, book: 1, mixed: true, open: false });
});

test('play counts skip a round that never started racing', () => {
  const room = newRaceRoom('ABCDEF', { book: 1, lessons: { 1: [1] }, types: ['build'] }, false, 'seed', 0);
  enterRace(room, 'a', 'A', 'blue', 0); enterRace(room, 'b', 'B', 'jade', 0);
  applyRaceAction(room, 'a', { type: 'start', round: 1 }, 1, seed);
  const before = structuredClone(room);
  advanceRace(room, 1 + 61_000);
  assert.equal(room.phase, 'results');
  assert.equal(raceTally(before, room), null);
});

test('lobby frames are validated and trimmed', () => {
  assert.deepEqual(parseLobbyMessage({ t: 'here', l: 101, a: 'nope' }), { t: 'here', l: 101, a: null, show: true });
  assert.equal((parseLobbyMessage({ t: 'here', l: 101, a: 'lesson', i: 'https://lh3.googleusercontent.com/photo' }) as { i?: string }).i, 'https://lh3.googleusercontent.com/photo');
  assert.equal((parseLobbyMessage({ t: 'here', l: 101, a: 'lesson', i: 'x'.repeat(2050) }) as { i?: string }).i, undefined);
  assert.equal((parseLobbyMessage({ t: 'say', l: 1, text: `  ${'字'.repeat(400)}\u0007 ` }) as { text: string }).text.length, 300);
  assert.throws(() => parseLobbyMessage({ t: 'say', l: 1, text: '   ' }));
  assert.throws(() => parseLobbyMessage({ t: 'cheer', to: ['x'], p: 9 }));
  assert.throws(() => parseLobbyMessage({ t: 'cheer', to: 'x', p: 1 }));
  assert.throws(() => parseLobbyMessage({ t: 'invite', to: ['x'], code: 'abc' }));
});


test('a disconnected host keeps its seat for a minute, then ownership passes to a connected player', () => {
  const room = newRaceRoom('ABCDEF', parseSelection({ lessons: { 1: [1] } }), true, 's', 0);
  enterRace(room, 'a', 'A', 'jade', 0); enterRace(room, 'b', 'B', 'jade', 0);
  room.players[0].disconnectedAt = 10;
  enterRace(room, 'a', 'A', 'jade', 20);
  assert.equal(room.players[0].disconnectedAt, 10, 'HTTP ticket retries do not extend the grace period');
  advanceRace(room, DISCONNECT_GRACE_MS);
  assert.equal(room.hostId, 'a');
  advanceRace(room, DISCONNECT_GRACE_MS + 10);
  assert.equal(room.hostId, 'b');
  assert.deepEqual(room.players.map(p => p.id), ['b']);
  applyRaceAction(room, 'b', { type: 'leave' }, DISCONNECT_GRACE_MS + 11, seed);
  assert.equal(room.expiresAt, DISCONNECT_GRACE_MS + 11);
  assert.equal(summarizeRoom(room).joinable, false);
});

test('explicit departure during a race cannot be undone by a late reconnect', () => {
  const room = newRaceRoom('ABCDEF', parseSelection({ lessons: { 1: [1] } }), false, 's', 0);
  enterRace(room, 'a', 'A', 'blue', 0); enterRace(room, 'b', 'B', 'jade', 0);
  applyRaceAction(room, 'a', { type: 'start', round: 1 }, 1, seed);
  ready(room, ['a', 'b'], 2);
  applyRaceAction(room, 'a', { type: 'leave' }, 4, seed);
  assert.throws(() => enterRace(room, 'a', 'A', 'blue', 5), /underway/);
  assert.throws(() => applyRaceAction(room, 'a', { type: 'progress', round: 1, answered: 1, total: 1, correct: 1, reviewComplete: true }, 5, seed), /Join/);
  assert.equal(room.hostId, 'b');
});

test('a recently left participant can reclaim their results seat but cannot interrupt an active round', () => {
  const room = newRaceRoom('ABCDEF', parseSelection({ lessons: { 1: [1] } }), false, 's', 0);
  enterRace(room, 'a', 'A', 'blue', 0); enterRace(room, 'b', 'B', 'jade', 0);
  applyRaceAction(room, 'a', { type: 'start', round: 1 }, 1, seed);
  ready(room, ['a', 'b'], 2);
  applyRaceAction(room, 'a', { type: 'progress', round: 1, answered: 1, total: 1, correct: 1, reviewComplete: true }, 5, seed);
  applyRaceAction(room, 'a', { type: 'leave' }, 6, seed);
  assert.throws(() => enterRace(room, 'a', 'A', 'blue', 7), /underway/);
  applyRaceAction(room, 'b', { type: 'progress', round: 1, answered: 1, total: 1, correct: 1, reviewComplete: true }, 8, seed);
  assert.equal(room.phase, 'results');
  const restored = enterRace(room, 'a', 'A new name', 'plum', 9);
  assert.equal(restored.left, false);
  assert.equal(restored.place, 1);
  assert.equal(room.hostId, 'b', 'rejoining does not reclaim transferred host ownership');
});

test('a race needs two connected players; deadlines and round numbers reject late frames', () => {
  const room = newRaceRoom('ABCDEF', parseSelection({ lessons: { 1: [1] } }), false, 's', 0);
  enterRace(room, 'a', 'A', 'blue', 0);
  assert.throws(() => applyRaceAction(room, 'a', { type: 'start', round: 1 }, 1, seed), /two players/);
  enterRace(room, 'b', 'B', 'blue', 0);
  room.players[1].disconnectedAt = 0;
  assert.throws(() => applyRaceAction(room, 'a', { type: 'start', round: 1 }, 1, seed), /connect/);
  room.players[1].disconnectedAt = null;
  applyRaceAction(room, 'a', { type: 'start', round: 1 }, 2, seed);
  applyRaceAction(room, 'a', { type: 'ready', planHash, reviewFlow: 1, round: 1 }, 3, seed);
  assert.equal(room.phase, 'preparing', 'one ready player cannot start the clock');
  applyRaceAction(room, 'b', { type: 'ready', planHash, reviewFlow: 1, round: 1 }, 4, seed);
  assert.equal(room.startedAt, 4, 'the clock starts when the final player becomes ready');
  applyRaceAction(room, 'b', { type: 'progress', round: 1, answered: 1, total: 1, correct: 1, reviewComplete: true }, room.deadline + REVIEW_GRACE_MS + 1, seed);
  assert.equal(room.phase, 'results');
  assert.equal(room.players[1].place, null);
  applyRaceAction(room, 'a', { type: 'rematch', round: 1 }, room.deadline + 2, seed);
  assert.equal(room.round, 2);
  assert.throws(() => applyRaceAction(room, 'a', { type: 'start', round: 1 }, room.deadline + 3, seed), /round/);
  assert.throws(() => parseRaceAction({ type: 'start' }), /connection/);
  assert.throws(() => parseRaceAction({ type: 'ready', round: 1, planHash: 'different' }), /Invalid/);
});

test('progress freezes the deck size and never lets correct pass answered', () => {
  const room = newRaceRoom('ABCDEF', parseSelection({ lessons: { 1: [1] } }), false, 's', 0);
  enterRace(room, 'a', 'A', 'blue', 0); enterRace(room, 'b', 'B', 'jade', 0);
  applyRaceAction(room, 'a', { type: 'start', round: 1 }, 1, seed);
  ready(room, ['a', 'b'], 2);
  applyRaceAction(room, 'a', { type: 'progress', round: 1, answered: 2, total: 4, correct: 1, reviewComplete: false }, 2, seed);
  // A late frame for an answer already counted still adds its point.
  applyRaceAction(room, 'a', { type: 'progress', round: 1, answered: 2, total: 4, correct: 2, reviewComplete: false }, 3, seed);
  assert.equal(room.players[0].correct, 2);
  assert.throws(() => applyRaceAction(room, 'a', { type: 'progress', round: 1, answered: 3, total: 5, correct: 3, reviewComplete: false }, 4, seed), /deck changed/);
  applyRaceAction(room, 'a', { type: 'progress', round: 1, answered: 1, total: 4, correct: 1, reviewComplete: false }, 5, seed);
  assert.deepEqual([room.players[0].answered, room.players[0].correct], [2, 2]);
  applyRaceAction(room, 'a', parseRaceAction({ type: 'progress', round: 1, answered: 3, total: 4, correct: 4, reviewComplete: false }), 6, seed);
  assert.equal(room.players[0].correct, 3);
});

test('lost or merged progress frames never cost points: the final score is the phone\'s count', () => {
  const room = newRaceRoom('ABCDEF', parseSelection({ lessons: { 1: [1] } }), false, 's', 0);
  enterRace(room, 'a', 'A', 'blue', 0); enterRace(room, 'b', 'B', 'jade', 0);
  applyRaceAction(room, 'a', { type: 'start', round: 1 }, 1, seed);
  ready(room, ['a', 'b'], 2);
  // Answered ran ahead of correct (frames for those answers were lost on a reconnect)…
  applyRaceAction(room, 'a', { type: 'progress', round: 1, answered: 30, total: 44, correct: 18, reviewComplete: false }, 3, seed);
  // …then the review finished with 42 first-pass answers right.
  applyRaceAction(room, 'a', { type: 'progress', round: 1, answered: 44, total: 44, correct: 42, reviewComplete: true }, 4, seed);
  assert.deepEqual([room.players[0].correct, room.players[0].finishedAt], [42, 4]);
});

test('preparation timeout removes players who never finish loading, then closes a one-player race', () => {
  const room = newRaceRoom('ABCDEF', parseSelection({ lessons: { 1: [1] } }), false, 's', 0);
  enterRace(room, 'a', 'A', 'blue', 0); enterRace(room, 'b', 'B', 'jade', 0);
  applyRaceAction(room, 'a', { type: 'start', round: 1 }, 1, seed);
  applyRaceAction(room, 'a', { type: 'ready', planHash, reviewFlow: 1, round: 1 }, 2, seed);
  advanceRace(room, room.prepareDeadline!);
  assert.equal(room.phase, 'results');
  assert.equal(room.players.find(player => player.id === 'b')?.left, true);
  assert.equal(room.players.find(player => player.id === 'a')?.left, false);
  assert.equal(room.deadline, 0, 'the abandoned preparation did not start a timed race');
});

test('preparation timeout starts the ready players and removes only the slow player', () => {
  const room = newRaceRoom('ABCDEF', parseSelection({ lessons: { 1: [1] } }), false, 's', 0);
  enterRace(room, 'a', 'A', 'blue', 0); enterRace(room, 'b', 'B', 'jade', 0); enterRace(room, 'c', 'C', 'plum', 0);
  applyRaceAction(room, 'a', { type: 'start', round: 1 }, 1, seed);
  ready(room, ['a', 'b'], 2);
  const deadline = room.prepareDeadline!;
  advanceRace(room, deadline);
  assert.equal(room.phase, 'race');
  assert.equal(room.startedAt, deadline);
  assert.equal(room.players.find(player => player.id === 'c')?.leftReason, 'preparation-timeout');
  assert.ok(room.players.filter(player => !player.left).every(player => player.preparedAt != null));
});

test('a host leaving during preparation ends the round cleanly and identifies the failure', () => {
  const room = newRaceRoom('ABCDEF', parseSelection({ lessons: { 1: [1] } }), false, 's', 0);
  enterRace(room, 'a', 'A', 'blue', 0); enterRace(room, 'b', 'B', 'jade', 0);
  applyRaceAction(room, 'a', { type: 'start', round: 1 }, 1, seed);
  applyRaceAction(room, 'a', { type: 'ready', planHash, reviewFlow: 1, round: 1 }, 2, seed);
  applyRaceAction(room, 'a', { type: 'leave' }, 3, seed);
  assert.equal(room.hostId, 'b');
  assert.equal(room.phase, 'results');
  assert.equal(room.prepareError, 'not-ready');
});

test('players with different quiz data return to results instead of racing different cards', () => {
  const room = newRaceRoom('ABCDEF', parseSelection({ lessons: { 1: [1] } }), false, 's', 0);
  enterRace(room, 'a', 'A', 'blue', 0); enterRace(room, 'b', 'B', 'jade', 0);
  applyRaceAction(room, 'a', { type: 'start', round: 1 }, 1, seed);
  applyRaceAction(room, 'a', { type: 'ready', planHash, reviewFlow: 1, round: 1 }, 2, seed);
  applyRaceAction(room, 'b', { type: 'ready', planHash: 'b'.repeat(64), reviewFlow: 1, round: 1 }, 3, seed);
  assert.equal(room.phase, 'results');
  assert.equal(room.prepareError, 'content-mismatch');
  assert.equal(room.startedAt, null);
});


test('chat normalizes controls, preserves emoji boundaries and treats markup as text', () => {
  assert.equal(chatText('  hi\nthere\u202e\u0007  '), 'hi there');
  assert.equal(Array.from(chatText('😀'.repeat(400))).length, 300);
  assert.equal(chatText('<script>alert(1)</script>'), '<script>alert(1)</script>');
  assert.equal(chatText({ text: 'injected' }), '');
  assert.deepEqual(parseLobbyMessage({ t: 'say', l: 0, text: 'Hello everyone' }), { t: 'say', l: 0, text: 'Hello everyone' });
});

test('chat cooldown, burst and duplicate limits survive serialized state', () => {
  let rate: ChatRate | null = nextChatRate(null, 'first', 100_000);
  assert.equal(nextChatRate(rate, 'too soon', 100_999), null);
  for (let index = 1; index < 5; index++) rate = nextChatRate(rate, `line ${index}`, 100_000 + index * 1000);
  assert.ok(rate);
  assert.equal(nextChatRate(rate, 'sixth', 105_000), null);
  const restored = JSON.parse(JSON.stringify(rate)) as ChatRate;
  assert.equal(nextChatRate(restored, 'line 4', 111_000), null);
  assert.ok(nextChatRate(restored, 'new line', 111_000));
  assert.ok(nextChatRate(restored, 'line 4', 135_000));
});

test('a race uses one of Books 1–3; older frames default to Book 1', () => {
  assert.deepEqual(parseSelection({ lessons: { 1: [1] } }), { book: 1, lessons: { 1: [1] }, types: [] });
  assert.deepEqual(parseSelection({ book: 3, lessons: { 0: [1], 2: [1, 2], 17: [1] } }), { book: 3, lessons: { 2: [1, 2] }, types: [] });
  assert.deepEqual(parseSelection({ book: 2, lessons: { 16: [3] } }), { book: 2, lessons: { 16: [3] }, types: [] });
  assert.throws(() => parseSelection({ book: 4, lessons: { 1: [1] } }));
  assert.throws(() => parseSelection({ book: 5, lessons: { 1: [1] } }));
});

test('twenty players fit a room; the twenty-first is turned away', () => {
  const room = newRaceRoom('ABCDEF', parseSelection({ lessons: { 1: [1] } }), false, 's', 0);
  for (let index = 0; index < MAX_PLAYERS; index++) enterRace(room, `p${index}`, `P${index}`, 'blue', 0);
  assert.equal(room.players.length, 20);
  assert.throws(() => enterRace(room, 'late', 'Late', 'blue', 0), /full/);
  const summary = summarizeRoom(room);
  assert.equal(summary.count, 20, 'the listing says how many are in');
  assert.equal(summary.players.length, 6, 'and carries only a few faces, so the Rooms list stays small');
  assert.equal(summary.joinable, false);
});

test('the host starts without players who are offline, but never over someone still connecting', () => {
  const room = newRaceRoom('ABCDEF', parseSelection({ lessons: { 1: [1] } }), false, 's', 0);
  for (const id of ['a', 'b', 'c', 'd']) enterRace(room, id, id, 'blue', 0);
  room.players[2].disconnectedAt = 10_000;
  assert.throws(() => applyRaceAction(room, 'a', { type: 'start', round: 1 }, 10_000 + CONNECT_GRACE_MS - 1, seed), /still connecting/);
  assert.equal(room.players.length, 4, 'a refused start changes nothing');
  applyRaceAction(room, 'a', { type: 'start', round: 1 }, 10_000 + CONNECT_GRACE_MS, seed);
  assert.equal(room.phase, 'preparing');
  assert.deepEqual(room.players.map(player => player.id), ['a', 'b', 'd'], 'the offline seat is left out of the round');
  assert.throws(() => enterRace(room, 'c', 'c', 'blue', 20_000), /already started/, 'and waits for the next round');
});

test('answer counts only grow, stay inside their round and leave finished players alone', () => {
  const room = newRaceRoom('ABCDEF', parseSelection({ lessons: { 1: [1] } }), false, 's', 0);
  for (const id of ['a', 'b']) enterRace(room, id, id, 'blue', 0);
  assert.equal(applyRaceCounts(room, { round: 1, players: [['a', 3, 2, 10]] }), room, 'nothing moves before the race');
  applyRaceAction(room, 'a', { type: 'start', round: 1 }, 1, seed);
  for (const id of ['a', 'b']) applyRaceAction(room, id, { type: 'ready', planHash, reviewFlow: 1, round: 1 }, 2, seed);
  const moved = applyRaceCounts(room, { round: 1, players: [['a', 3, 9, 10], ['nobody', 1, 1, 10]] });
  assert.notEqual(moved, room, 'a change returns a new room, so the screen redraws');
  assert.deepEqual([moved.players[0].answered, moved.players[0].correct, moved.players[0].total], [3, 3, 10], 'correct never passes answered');
  assert.equal(room.players[0].answered, 0, 'the room passed in is not changed');
  assert.equal(applyRaceCounts(moved, { round: 1, players: [['a', 2, 1, 10]] }), moved, 'an older frame is ignored');
  assert.equal(applyRaceCounts(moved, { round: 2, players: [['a', 9, 9, 10]] }), moved, 'another round is ignored');
  applyRaceAction(room, 'b', { type: 'progress', round: 1, answered: 10, total: 10, correct: 8, reviewComplete: true }, 3, seed);
  assert.equal(applyRaceCounts(room, { round: 1, players: [['b', 10, 10, 10]] }), room, 'a finished score is final');
});

test('only the host removes players, between rounds, and a removed player cannot rejoin', () => {
  const room = newRaceRoom('ABCDEF', parseSelection({ lessons: { 1: [1] } }), false, 's', 0);
  enterRace(room, 'host', 'Host', 'blue', 0); enterRace(room, 'b', 'B', 'jade', 0); enterRace(room, 'c', 'C', 'plum', 0);
  assert.throws(() => applyRaceAction(room, 'b', { type: 'remove', id: 'c', round: 1 }, 1, seed), /Only the host/);
  assert.throws(() => applyRaceAction(room, 'host', { type: 'remove', id: 'host', round: 1 }, 1, seed));
  applyRaceAction(room, 'host', { type: 'remove', id: 'c', round: 1 }, 1, seed);
  assert.deepEqual(room.players.map(player => player.id), ['host', 'b']);
  assert.throws(() => enterRace(room, 'c', 'C', 'plum', 2), /removed you/);
  assert.deepEqual(parseRaceAction({ type: 'remove', id: 'c', round: 1 }), { type: 'remove', id: 'c', round: 1 });
  assert.throws(() => parseRaceAction({ type: 'remove', id: '', round: 1 }));
});

const teamRoom = (count: number) => {
  const room = newRaceRoom('ABCDEF', parseSelection({ lessons: { 1: [1] } }), false, 's', 0);
  for (let index = 0; index < count; index++) enterRace(room, `p${index}`, `P${index}`, 'blue', 0);
  applyRaceAction(room, 'p0', { type: 'settings', selection: room.selection, open: false, teams: true, round: 1 }, 0, seed);
  return room;
};
const sizes = (room: RaceRoomState) => [0, 1].map(team => room.players.filter(player => !player.left && player.team === team).length);

test('team race: the host turns it on and twenty players split ten and ten; turning it off clears the teams', () => {
  const room = teamRoom(20);
  assert.equal(room.teams, true);
  assert.deepEqual(sizes(room), [10, 10]);
  assert.equal(summarizeRoom(room).teams, true, 'the listing says it is a team race');
  applyRaceAction(room, 'p0', { type: 'settings', selection: room.selection, open: false, teams: false, round: 1 }, 0, seed);
  assert.equal(room.teams, undefined);
  assert.ok(room.players.every(player => player.team === undefined));
  assert.throws(() => applyRaceAction(room, 'p0', { type: 'shuffle', round: 1 }, 0, seed), /shuffle/, 'no Shuffle without teams');
});

test('team race: an older host app that sends no team choice keeps the room’s mode', () => {
  const room = teamRoom(4);
  const frame = parseRaceAction({ type: 'settings', selection: { lessons: { 2: [1] } }, open: true, round: 1 });
  assert.equal('teams' in frame, false);
  applyRaceAction(room, 'p0', frame, 0, seed);
  assert.equal(room.teams, true);
  assert.deepEqual(parseRaceAction({ type: 'shuffle', round: 1 }), { type: 'shuffle', round: 1 });
});

test('team race: odd rooms differ by one, late joiners fill the smaller team, leavers are replaced from the bigger', () => {
  const room = teamRoom(5);
  assert.deepEqual([...sizes(room)].sort(), [2, 3]);
  enterRace(room, 'late', 'Late', 'jade', 0);
  assert.deepEqual(sizes(room), [3, 3], 'the newcomer joined the smaller team');
  enterRace(room, 'later', 'Later', 'jade', 0);
  assert.equal(room.players.at(-1)?.team, 0, 'a tie puts the newcomer on Blue');
  // Two Blue players leave: the newest Plum player moves over.
  for (const id of room.players.filter(player => player.team === 0).slice(0, 2).map(player => player.id)) applyRaceAction(room, id, { type: 'leave', round: 1 }, 0, seed);
  const [blue, plum] = sizes(room);
  assert.ok(Math.abs(blue - plum) <= 1, `teams stay even after leaving (${blue} v ${plum})`);
  assert.equal(blue + plum, 5);
});

test('team race: only the host shuffles, only before the round, and a shuffle changes the split', () => {
  const room = teamRoom(10);
  assert.throws(() => applyRaceAction(room, 'p1', { type: 'shuffle', round: 1 }, 0, seed), /host/);
  let tick = 0;
  const random = () => ((tick++ * 0.618034) % 1);
  for (let index = 0; index < 5; index++) {
    const before = room.players.map(player => player.team).join();
    applyRaceAction(room, 'p0', { type: 'shuffle', round: 1 }, 0, seed, random);
    assert.notEqual(room.players.map(player => player.team).join(), before);
    assert.deepEqual(sizes(room), [5, 5]);
  }
  const pair = teamRoom(2);
  const before = pair.players.map(player => player.team).join();
  let flip = 0;
  applyRaceAction(pair, 'p0', { type: 'shuffle', round: 1 }, 0, seed, () => (flip++ % 2 ? 0.9 : 0.1));
  assert.notEqual(pair.players.map(player => player.team).join(), before, 'two players swap sides');
  applyRaceAction(room, 'p0', { type: 'start', round: 1 }, 0, seed);
  assert.throws(() => applyRaceAction(room, 'p0', { type: 'shuffle', round: 1 }, 0, seed), /shuffle/);
});

test('team race: the start rebalances after offline players drop out, and nobody moves during the round', () => {
  const room = teamRoom(6);
  const hostTeam = room.players[0].team;
  for (const player of room.players.filter(entry => entry.team === hostTeam && entry.id !== 'p0').slice(0, 2)) player.disconnectedAt = 0;
  applyRaceAction(room, 'p0', { type: 'start', round: 1 }, CONNECT_GRACE_MS, seed);
  assert.equal(room.phase, 'preparing');
  assert.deepEqual(sizes(room), [2, 2], 'four connected players split two and two');
  const ids = room.players.filter(player => !player.left).map(player => player.id);
  ready(room, ids, CONNECT_GRACE_MS + 1);
  assert.equal(room.phase, 'race');
  const teams = room.players.map(player => player.team).join();
  applyRaceAction(room, ids[0], { type: 'leave', round: 1 }, CONNECT_GRACE_MS + 10, seed);
  assert.equal(room.players.map(player => player.team).join(), teams);
});

test('team race: a team scores its right answers only, evened out when it has fewer players', () => {
  const room = teamRoom(5);
  const start = CONNECT_GRACE_MS;
  applyRaceAction(room, 'p0', { type: 'start', round: 1 }, start, seed);
  ready(room, room.players.map(player => player.id), start + 1);
  assert.equal(room.phase, 'race');
  const [big, small] = sizes(room)[0] === 3 ? [0, 1] : [1, 0];
  const bigIds = room.players.filter(player => player.team === big).map(player => player.id);
  const smallIds = room.players.filter(player => player.team === small).map(player => player.id);
  // Speed earns nothing: the big team answers everything at once, all right but slowly does not matter.
  for (const id of bigIds) applyRaceAction(room, id, { type: 'progress', answered: 10, total: 10, correct: 6, reviewComplete: false, round: 1 }, start + 100, seed);
  for (const id of smallIds) applyRaceAction(room, id, { type: 'progress', answered: 10, total: 10, correct: 9, reviewComplete: false, round: 1 }, start + 200, seed);
  const scores = teamScores(room);
  assert.equal(scores[big].correct, 18);
  assert.equal(scores[big].score, 18);
  assert.equal(scores[small].correct, 18);
  assert.equal(scores[small].score, 27, 'two players with 18 right count as three would: 27');
  assert.equal(winningTeam(scores), small);
  // A player who leaves keeps their answers; one who left before answering counts as never having played.
  applyRaceAction(room, bigIds[0], { type: 'leave', round: 1 }, start + 300, seed);
  assert.equal(teamScores(room)[big].correct, 18);
  assert.equal(teamScores(room)[big].size, 3);
  assert.equal(winningTeam([{ team: 0, size: 1, correct: 3, score: 3 }, { team: 1, size: 1, correct: 3, score: 3 }]), null, 'a tie');
});

test('team race: a rematch keeps the teams; play counts record a team round', () => {
  const room = teamRoom(4);
  applyRaceAction(room, 'p0', { type: 'start', round: 1 }, CONNECT_GRACE_MS, seed);
  const before = structuredClone(room);
  ready(room, room.players.map(player => player.id), CONNECT_GRACE_MS + 1);
  assert.equal(raceTally(before, room)?.teams, true);
  const teams = room.players.map(player => player.team).join();
  room.phase = 'results';
  applyRaceAction(room, 'p0', { type: 'rematch', round: 1 }, CONNECT_GRACE_MS + 2, seed);
  assert.equal(room.players.map(player => player.team).join(), teams);
  assert.deepEqual(sizes(room), [2, 2]);
});
