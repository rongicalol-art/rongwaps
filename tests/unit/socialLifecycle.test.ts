import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
import { newRaceRoom, enterRace, type RaceSnapshot } from '../../shared/quizRace';

type Handlers = { onState: (state: RaceSnapshot, userId: string) => void; onStatus: (status: string) => void; onError: (message: string) => void; onCounts?: (counts: import('../../shared/quizRace').RaceCounts) => void; onChat?: (message: import('../../shared/lobby').PartyChatServerMessage) => void };
type Handle = { code: string; send: (frame: unknown) => boolean; close: () => void };
const snapshot = (round = 1): RaceSnapshot => {
  const state = newRaceRoom('ABCDEF', { book: 1, lessons: { 1: [1] }, types: [] }, true, 's', Date.now());
  enterRace(state, 'me', 'Me', 'blue', Date.now()); enterRace(state, 'friend', 'Friend', 'jade', Date.now());
  return { ...state, round, serverTime: Date.now(), connected: ['me', 'friend'] };
};

async function controller() {
  let state: Record<string, unknown> = { currentUser: { id: 'me' }, socialMe: 'me', race: null, racePlaying: false, socialStatus: 'live', raceStatus: 'off', racePending: false, socialMuted: false, socialPanel: null, socialReadingParty: null, socialPartyChat: null, socialMentionToast: null, socialBlocks: null };
  const listeners: Array<(state: Record<string, unknown>, previous: Record<string, unknown>) => void> = [];
  const calls: Array<{ handlers: Handlers; resolve: (handle: Handle) => void; reject: (error: Error) => void; signal: AbortSignal }> = [];
  const invited: unknown[] = [];
  const markedRooms: string[] = [];
  const leaves: string[] = [];
  const errors: string[] = [];
  const update = (patch: object) => { const previous = state; state = { ...state, ...patch }; listeners.forEach(fn => fn(state, previous)); };
  state.setSocial = update; state.showFeedbackToast = (message: string) => errors.push(message);
  const store = { getState: () => state, subscribe: (fn: typeof listeners[number]) => { listeners.push(fn); } };
  const harness = { store, connect: (_identity: unknown, _target: unknown, handlers: Handlers, signal: AbortSignal) => new Promise<Handle>((resolve, reject) => { calls.push({ handlers, resolve, reject, signal }); }), leaves, invited, markedRooms };
  Object.assign(globalThis, { __socialTest: harness, document: { visibilityState: 'visible' } });
  const result = await build({ entryPoints: ['src/features/social/raceController.ts'], bundle: true, format: 'esm', platform: 'node', write: false,
    plugins: [{ name: 'synthetic-social', setup(plugin) {
      plugin.onResolve({ filter: /services\/socialService|store\/useAppStore|\.\/lobbyController/ }, args => ({ path: args.path, namespace: 'synthetic' }));
      plugin.onLoad({ filter: /.*/, namespace: 'synthetic' }, args => ({ contents: args.path.includes('socialService')
        ? 'export const connectRace=(...args)=>globalThis.__socialTest.connect(...args); export const leaveRaceRoom=async code=>{globalThis.__socialTest.leaves.push(code)};'
        : args.path.includes('useAppStore') ? 'export const useAppStore=globalThis.__socialTest.store;'
          : 'export const PARTY_CHAT_KEY="pc:"; export const partyChatOnScreen=(s,code)=>document.visibilityState==="visible"&&s.race?.code===code&&(s.socialPanel?.kind==="partyChat"||(!s.socialPanel&&!s.racePlaying&&s.socialReadingParty===code)); export const lobby={invite:(to,code)=>{globalThis.__socialTest.invited.push({to,code});return true},markPartyMentionsRead:code=>{globalThis.__socialTest.markedRooms.push(code)}};' }));
    } }],
  });
  const api = await import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text + `\n// ${Math.random()}`).toString('base64')}`) as typeof import('../../src/features/social/raceController');
  return { api, calls, invited, markedRooms, leaves, errors, state: () => state, update };
}
const identity = { name: 'Me', color: 'blue' };
const selection = { book: 1, lessons: { 1: [1] }, types: [] };
const flush = async () => { await new Promise(resolve => setImmediate(resolve)); };

test('repeated invites coalesce pending creation and reuse the waiting room', async () => {
  const h = await controller();
  const first = h.api.createRace(identity, selection, true, ['a']);
  const second = h.api.createRace(identity, selection, true, ['b']);
  await flush(); assert.equal(h.calls.length, 1);
  h.calls[0].resolve({ code: 'ABCDEF', send: () => true, close: () => {} });
  await Promise.all([first, second]);
  h.calls[0].handlers.onStatus('live'); h.calls[0].handlers.onState(snapshot(), 'me');
  assert.deepEqual(h.invited, [{to:['a','b'],code:'ABCDEF'}]);
  await h.api.createRace(identity, selection, true, ['c']);
  assert.equal(h.calls.length, 1);
  assert.deepEqual(h.invited.at(-1), {to:['c'],code:'ABCDEF'});
  h.api.leaveRace();
});

test('leaving during an HTTP join cancels it and late callbacks cannot reopen the room', async () => {
  const h = await controller();
  const opening = h.api.joinRace(identity, 'ABCDEF');
  await flush(); h.api.leaveRace();
  assert.equal(h.calls[0].signal.aborted, true);
  let closed = false;
  h.calls[0].resolve({ code:'ABCDEF',send:()=>true,close:()=>{closed=true;} });
  await opening;
  h.calls[0].handlers.onStatus('live'); h.calls[0].handlers.onState(snapshot(), 'me');
  assert.equal(closed,true); assert.equal(h.state().race,null); assert.equal(h.state().racePending,false);
  assert.deepEqual(h.leaves,[],'cancelled old joins must not evict a newer connection with the same room code');
});

test('disconnect buffers only latest progress and reconnect replays it once; rematches isolate rounds', async () => {
  const h = await controller();
  const sent: unknown[] = [];
  let live = true;
  const opening = h.api.joinRace(identity,'ABCDEF'); await flush();
  h.calls[0].resolve({code:'ABCDEF',send:frame=>{if(!live)return false;sent.push(frame);return true;},close:()=>{}}); await opening;
  const race = {...snapshot(),phase:'race' as const,deadline:Date.now()+600000};
  h.calls[0].handlers.onStatus('live'); h.calls[0].handlers.onState(race,'me');
  h.api.reportRaceProgress(1,4,1);
  live=false; h.calls[0].handlers.onStatus('reconnecting');
  h.api.reportRaceProgress(2,4,1); h.api.reportRaceProgress(3,4,2);
  assert.equal(sent.length,1);
  live=true; h.calls[0].handlers.onStatus('live'); h.calls[0].handlers.onState(race,'me');
  assert.deepEqual(sent.at(-1),{type:'progress',round:1,answered:3,total:4,correct:2,reviewComplete:false});
  h.api.reportRaceProgress(3,4,2); assert.equal(sent.length,2);
  h.calls[0].handlers.onState(snapshot(2),'me');
  assert.equal(sent.length,2,'old-round progress is not sent into the rematch');
  h.api.leaveRace();
});

test('answer counts move the bar without a whole-room update, and my own answer shows at once and is never taken back', async () => {
  const h = await controller();
  const opening = h.api.joinRace(identity,'ABCDEF'); await flush();
  h.calls[0].resolve({code:'ABCDEF',send:()=>true,close:()=>{}}); await opening;
  const race = {...snapshot(),phase:'race' as const,deadline:Date.now()+600000};
  h.calls[0].handlers.onStatus('live'); h.calls[0].handlers.onState(race,'me');
  const counts = (id: string) => { const player = (h.state().race as RaceSnapshot).players.find(entry => entry.id === id)!; return [player.answered, player.correct, player.total]; };
  h.api.reportRaceProgress(2,4,1);
  assert.deepEqual(counts('me'),[2,1,4],'my answer is on the bar before the room answers');
  h.calls[0].handlers.onCounts?.({type:'counts',round:1,players:[['friend',3,2,4]]});
  assert.deepEqual(counts('friend'),[3,2,4]);
  const before = h.state().race;
  h.calls[0].handlers.onCounts?.({type:'counts',round:1,players:[['friend',1,1,4]]});
  h.calls[0].handlers.onCounts?.({type:'counts',round:2,players:[['friend',4,4,4]]});
  assert.equal(h.state().race,before,'an older frame or another round changes nothing, so nothing redraws');
  // A whole-room update that left the server before it read my answer still shows my count.
  h.calls[0].handlers.onState({...race,connected:['me']},'me');
  assert.deepEqual(counts('me'),[2,1,4]);
  h.api.leaveRace();
});

test('terminal closure clears stale room state and failed joins do not close a personal quiz', async () => {
  const h = await controller();
  let stops=0; h.api.setRaceLauncher({start:()=>{},stop:()=>{stops++;}});
  h.update({activeActivity:'quiz'});
  const failed = h.api.joinRace(identity,'ABCDEF'); await flush();
  h.calls[0].reject(new Error('Room expired')); await failed;
  assert.equal(stops,0); assert.equal(h.state().activeActivity,'quiz'); assert.equal(h.state().racePending,false);
  const opening=h.api.joinRace(identity,'ABCDEF');await flush();
  h.calls[1].resolve({code:'ABCDEF',send:()=>true,close:()=>{}});await opening;
  h.calls[1].handlers.onStatus('live');h.calls[1].handlers.onState({...snapshot(),phase:'race'},'me');
  h.calls[1].handlers.onStatus('off');
  assert.equal(stops,1);assert.equal(h.state().race,null);assert.equal(h.state().raceStatus,'off');
  assert.deepEqual(h.leaves,[],'terminal replacement closes the local view without evicting the new tab');
});

test('preparation updates keep the quiz open until the race actually starts', async () => {
  const h = await controller();
  let starts = 0; let stops = 0;
  h.api.setRaceLauncher({ start: () => { starts += 1; }, stop: () => { stops += 1; } });
  const opening = h.api.joinRace(identity, 'ABCDEF'); await flush();
  h.calls[0].resolve({ code: 'ABCDEF', send: () => true, close: () => {} }); await opening;
  const preparing = { ...snapshot(), phase: 'preparing' as const, prepareDeadline: Date.now() + 60_000 };
  h.calls[0].handlers.onStatus('live'); h.calls[0].handlers.onState(preparing, 'me');
  assert.deepEqual([starts, stops, h.state().racePlaying], [1, 0, true]);
  const ready = { ...preparing, players: preparing.players.map(player => player.id === 'me' ? { ...player, preparedAt: Date.now() } : player), revision: 1 };
  h.calls[0].handlers.onState(ready, 'me');
  assert.deepEqual([starts, stops, h.state().racePlaying], [1, 0, true], 'another preparation snapshot must not close the quiz');
  h.calls[0].handlers.onState({ ...ready, phase: 'race', startedAt: Date.now(), deadline: Date.now() + 600_000, revision: 2 }, 'me');
  assert.deepEqual([starts, stops, h.state().racePlaying], [1, 0, true]);
  h.calls[0].handlers.onState({ ...ready, phase: 'results', revision: 3 }, 'me');
  assert.deepEqual([starts, stops, h.state().racePlaying], [1, 1, false]);
  h.api.leaveRace();
});

test('rapid settings edits stay optimistic and each latest choice is sent without waiting for an echo', async () => {
  const h = await controller(); const sent: unknown[]=[];
  const opening=h.api.joinRace(identity,'ABCDEF');await flush();
  h.calls[0].resolve({code:'ABCDEF',send:frame=>{sent.push(frame);return true;},close:()=>{}});await opening;
  const initial=snapshot();h.calls[0].handlers.onStatus('live');h.calls[0].handlers.onState(initial,'me');
  const first={book:1,lessons:{1:[1,2]},types:[]};const latest={book:1,lessons:{1:[1,2,3]},types:[]};
  h.api.raceSend({type:'settings',selection:first,open:true});
  h.api.raceSend({type:'settings',selection:latest,open:true});
  assert.equal(sent.length,2);
  assert.deepEqual((h.state().race as RaceSnapshot).selection,latest);
  h.calls[0].handlers.onState({...initial,selection:first,revision:1},'me');
  assert.equal(sent.length,2,'a stale echo does not resend');assert.deepEqual((h.state().race as RaceSnapshot).selection,latest);
  h.calls[0].handlers.onState({...initial,selection:latest,revision:2},'me');
  h.api.raceSend({type:'start'});
  assert.deepEqual(sent.at(-1),{type:'start',round:1});h.api.leaveRace();
});

test('Start is never blocked by a quiz choice the server does not echo, and a refusal restores the server room', async () => {
  const h = await controller(); const sent: Array<{type:string}>=[];
  const opening=h.api.joinRace(identity,'ABCDEF');await flush();
  h.calls[0].resolve({code:'ABCDEF',send:frame=>{sent.push(frame as {type:string});return true;},close:()=>{}});await opening;
  const initial=snapshot();h.calls[0].handlers.onStatus('live');h.calls[0].handlers.onState(initial,'me');
  // e.g. an older server drops a lesson it does not know and the room does not change: no echo ever comes.
  h.api.raceSend({type:'settings',selection:{book:1,lessons:{1:[1],9:[1,2,3]},types:[]},open:true});
  h.api.raceSend({type:'start'});
  assert.deepEqual(sent.map(frame=>frame.type),['settings','start']);
  assert.equal(h.errors.length,0);
  h.api.raceSend({type:'settings',selection:{book:1,lessons:{9:[1]},types:[]},open:true});
  h.calls[0].handlers.onError('Pick at least one lesson part.');
  assert.deepEqual((h.state().race as RaceSnapshot).selection,initial.selection);
  h.api.leaveRace();
});

test('party chat tracks unread lines, pops a toast when not reading, and clears on read or leave', async () => {
  const h = await controller();
  const opening = h.api.joinRace(identity, 'ABCDEF'); await flush();
  h.calls[0].resolve({ code: 'ABCDEF', send: () => true, close: () => {} }); await opening;
  h.calls[0].handlers.onStatus('live'); h.calls[0].handlers.onState(snapshot(), 'me');
  const line = (id: number, u: string, t: string) => ({ id, l: 0, u, n: u, c: 'jade' as const, t, ts: Date.now() + id });

  // History already in the room counts others' lines as unread without popping a toast.
  h.calls[0].handlers.onChat?.({ type: 'chat-history', code: 'ABCDEF', messages: [line(1, 'friend', 'wait for me'), line(2, 'me', 'ok')] });
  assert.equal((h.state().socialPartyChat as { unread: number }).unread, 1);
  assert.equal(h.state().socialMentionToast, null);

  // Incoming line while on Party tab increments unread and raises a party chat toast.
  h.calls[0].handlers.onChat?.({ type: 'chat-message', code: 'ABCDEF', message: line(3, 'friend', 'ready?') });
  assert.equal((h.state().socialPartyChat as { unread: number }).unread, 2);
  assert.equal((h.state().socialMentionToast as { key: string; room?: string }).key, 'pc:ABCDEF:3');

  // Opening Party chat clears unread and marks room mentions read.
  h.update({ socialReadingParty: 'ABCDEF' });
  h.api.markPartyChatRead('ABCDEF');
  assert.equal((h.state().socialPartyChat as { unread: number; read: number }).unread, 0);
  assert.equal((h.state().socialPartyChat as { unread: number; read: number }).read, 3);
  assert.deepEqual(h.markedRooms, ['ABCDEF']);

  // Lines arriving while viewing party chat stay read and raise no toast.
  h.update({ socialMentionToast: null });
  h.calls[0].handlers.onChat?.({ type: 'chat-message', code: 'ABCDEF', message: line(4, 'friend', 'go!') });
  assert.equal((h.state().socialPartyChat as { unread: number; read: number }).unread, 0);
  assert.equal((h.state().socialPartyChat as { unread: number; read: number }).read, 4);
  assert.equal(h.state().socialMentionToast, null);

  // Leaving clears party chat, reading state, and any toast for that room.
  h.update({ socialReadingParty: null });
  h.calls[0].handlers.onChat?.({ type: 'chat-message', code: 'ABCDEF', message: line(5, 'friend', 'gg') });
  assert.ok(h.state().socialMentionToast);
  h.api.leaveRace();
  assert.equal(h.state().socialPartyChat, null);
  assert.equal(h.state().socialReadingParty, null);
  assert.equal(h.state().socialMentionToast, null);
});
