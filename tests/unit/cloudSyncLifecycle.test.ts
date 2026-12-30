import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { build } from 'esbuild';
import { createStore } from 'zustand/vanilla';
import { createClient, type User } from '@supabase/supabase-js';
import type { AppState } from '../../src/store/useAppStore';
import { createAuthSlice } from '../../src/store/slices/authSlice';
import { createLearningSlice, LEARNING_ACCOUNT_SWITCH_DEFAULTS } from '../../src/store/slices/learningSlice';
import { createGrammarProgressSlice } from '../../src/store/slices/grammarProgressSlice';
import { createLessonTestSlice } from '../../src/store/slices/lessonTestSlice';
import { createLessonProgressSlice } from '../../src/store/slices/lessonProgressSlice';
import { createSyncSlice, SYNC_ACCOUNT_SWITCH_DEFAULTS } from '../../src/store/slices/syncSlice';
import type { userService, UserSyncState } from '../../src/services/userService';
import { buildMetadataPayload } from '../../src/utils/sync/cloudSyncTransforms';

const user = (id: string) => ({ id }) as User;
const cloud = (id = 'cloud-card'): UserSyncState => ({
  srsData: { [id]: { cardId: id, interval: 1, repetition: 1, efactor: 2.5, nextReviewDate: 1, lastReviewedAt: 1 } },
  learnedCards: [id], reviewEvents: [], settings: {}, folders: [], hasDelta: true,
  cursor: '2026-10-23T00:00:00Z',
});
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
function fixture(t: TestContext) {
  const store = createStore<AppState>((set) => ({
    ...createAuthSlice(set), ...createLearningSlice(set), ...createGrammarProgressSlice(set), ...createLessonProgressSlice(set), ...createLessonTestSlice(set), ...createSyncSlice(set),
    activeBookId: 1, characterPreference: 'traditional', favorites: [], selectedBooks: [], selectedLessonParts: {},
    customFolders: [], foldersSyncedUserId: null, isReviewMode: false, activeReviewSessionCards: null, swipeFeedback: null,
    resetAccountScopedState: () => set({ ...LEARNING_ACCOUNT_SWITCH_DEFAULTS, ...SYNC_ACCOUNT_SWITCH_DEFAULTS, syncStatus: 'idle' }),
    setCustomFolders: (customFolders: { id: string; name: string; color: string }[]) => set({ customFolders }),
    setFoldersSyncedUserId: (foldersSyncedUserId: string | null) => set({ foldersSyncedUserId }),
  // Only the production domains exercised by these hooks are mounted.
  }) as unknown as AppState);
  store.getState().setCurrentUser({ id: 'A' });
  const service: Pick<typeof userService, 'getSyncAuthorization' | 'getSyncState' | 'syncReviewEvents' | 'syncCardProgress' | 'syncSettings' | 'resetLearningProgress'> = {
    getSyncAuthorization: async (id) => `Bearer ${id}`,
    getSyncState: async () => cloud(), syncReviewEvents: async () => {}, syncCardProgress: async () => {},
    syncSettings: async () => ({ saved: true, updatedAt: null }), resetLearningProgress: async () => null,
  };
  const f = { store, service, user: user('A'), effects: [] as Array<() => void | (() => void)>, cleanups: [] as Array<() => void> };
  const previousWindow = globalThis.window;
  const previousDocument = globalThis.document;
  Object.assign(globalThis, { __syncFixture: f, window: new EventTarget(), document: Object.assign(new EventTarget(), { visibilityState: 'visible' }) });
  t.after(() => { f.cleanups.forEach(stop => stop()); Object.assign(globalThis, { window: previousWindow, document: previousDocument }); });
  return f;
}
let moduleId = 0;
// Execute the production hooks with fake React effects and transport. Actual
// slice actions and sync helpers run; no browser, account or network is used.
async function loadHook<T>(name: string): Promise<T> {
  const mocks: Record<string, string> = {
    react: 'export const useCallback=f=>f; export const useRef=v=>({current:v}); export const useEffect=f=>globalThis.__syncFixture.effects.push(f);',
    '../store/useAppStore': 'export const useAppStore=globalThis.__syncFixture.store;',
    '../services/userService': 'export const userService=globalThis.__syncFixture.service;',
    './supabaseClient': 'export const getSupabase=async()=>globalThis.__syncFixture.supabase;',
    '../services/flashcardService': 'export const flashcardService={importFolders:async()=>{}};',
    '../utils/debug/debugLogger': 'export const debugLogger={error(){}};',
    './useAuth': 'export const useAuth=()=>({currentUser:globalThis.__syncFixture.user});',
  };
  const result = await build({
    entryPoints: [`src/hooks/${name}.ts`], bundle: true, write: false, platform: 'node', format: 'esm',
    plugins: [{ name: 'hook-fixtures', setup(b) {
      b.onResolve({ filter: /.*/ }, args => args.path in mocks ? { path: args.path, namespace: 'fixture' } : undefined);
      b.onLoad({ filter: /.*/, namespace: 'fixture' }, args => ({ contents: mocks[args.path], loader: 'js' }));
    } }],
  });
  return import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}#${moduleId++}`);
}
function effects(f: ReturnType<typeof fixture>) {
  const cleanup = f.effects.splice(0).map(run => run());
  const unmount = () => cleanup.splice(0).reverse().forEach(stop => stop?.());
  f.cleanups.push(unmount);
  return unmount;
}
function refs() {
  return { persistedOwnerRef: { current: 'A' as string | null }, lastSyncedSettingsRef: { current: null as Record<string, unknown> | null },
    hasFetchedForUserRef: { current: 'A' as string | null }, activeUserIdRef: { current: null as string | null },
    pullRef: { current: null as (() => Promise<boolean>) | null } };
}

test('late pulls cannot contaminate another account, a sign-out, or a new session of the same account', async t => {
  const f = fixture(t);
  const { useCloudSyncFetch } = await loadHook<typeof import('../../src/hooks/useCloudSyncFetch')>('useCloudSyncFetch');
  for (const nextId of ['B', null, 'A']) {
    f.store.getState().setCurrentUser({ id: 'A' });
    const pending = deferred<UserSyncState>();
    f.service.getSyncState = () => pending.promise;
    const r = refs();
    const pulling = useCloudSyncFetch({ currentUser: user('A'), ...r }).fetchFromCloud();
    await setImmediate();
    f.store.getState().setCurrentUser(nextId ? { id: nextId } : null);
    f.store.setState({ srsData: {}, syncStatus: 'idle', syncCheckpoint: null });
    pending.resolve(cloud('A-private-card'));
    assert.equal(await pulling, false);
    assert.deepEqual(f.store.getState().srsData, {});
    assert.equal(f.store.getState().syncStatus, 'idle');
    assert.equal(f.store.getState().syncCheckpoint, null);
  }
});

test('a stale pull failure cannot replace the next account status', async t => {
  const f = fixture(t);
  const { useCloudSyncFetch } = await loadHook<typeof import('../../src/hooks/useCloudSyncFetch')>('useCloudSyncFetch');
  const pending = deferred<UserSyncState>();
  f.service.getSyncState = () => pending.promise;
  const pulling = useCloudSyncFetch({ currentUser: user('A'), ...refs() }).fetchFromCloud();
  await setImmediate();
  f.store.getState().setCurrentUser({ id: 'B' });
  f.store.setState({ syncStatus: 'success', syncError: null });
  pending.reject(new Error('old request failed'));
  await pulling;
  assert.equal(f.store.getState().syncStatus, 'success');
  assert.equal(f.store.getState().syncError, null);
});

test('only the newest concurrent pull can publish its checkpoint', async t => {
  const f = fixture(t);
  const { useCloudSyncFetch } = await loadHook<typeof import('../../src/hooks/useCloudSyncFetch')>('useCloudSyncFetch');
  const pending = deferred<UserSyncState>();
  let calls = 0;
  f.service.getSyncState = () => ++calls === 1 ? pending.promise : Promise.resolve(cloud('new-card'));
  const hook = useCloudSyncFetch({ currentUser: user('A'), ...refs() });
  const old = hook.fetchFromCloud();
  await setImmediate();
  assert.equal(await hook.fetchFromCloud(), true);
  pending.resolve(cloud('old-card'));
  assert.equal(await old, false);
  assert.deepEqual(Object.keys(f.store.getState().srsData), ['new-card']);
});

test('retrying the first pull after an account switch preserves new local reviews', async t => {
  const f = fixture(t);
  const { useCloudSyncFetch } = await loadHook<typeof import('../../src/hooks/useCloudSyncFetch')>('useCloudSyncFetch');
  f.store.getState().setCurrentUser({ id: 'B' });
  const r = refs();
  r.activeUserIdRef.current = 'A';
  let attempts = 0;
  f.service.getSyncState = async () => { if (++attempts === 1) throw new Error('offline'); return cloud(); };
  const hook = useCloudSyncFetch({ currentUser: user('B'), ...r });
  assert.equal(await hook.fetchFromCloud(), false);
  f.store.getState().markCardReviewed('new-local-card', 4);
  assert.equal(await hook.fetchFromCloud(), true);
  assert.ok(f.store.getState().srsData['new-local-card']);
  assert.ok(f.store.getState().srsData['cloud-card']);
  assert.equal(f.store.getState().syncCheckpoint?.srs['new-local-card'], undefined);
});

test('failed saves retry while idle and preserve the outbox until acknowledged', async t => {
  const f = fixture(t);
  const { useCloudSyncSave } = await loadHook<typeof import('../../src/hooks/useCloudSyncSave')>('useCloudSyncSave');
  f.store.getState().markCardReviewed('card', 4, { id: '00000000-0000-4000-8000-000000000001', sessionId: 'fixture', source: 'flashcards', durationMs: 100 });
  const ids = f.store.getState().pendingReviewEvents.map(e => e.id);
  let attempts = 0;
  f.service.syncReviewEvents = async events => {
    if (events.length > 0 && ++attempts === 1) throw new Error('offline');
  };
  t.mock.timers.enable({ apis: ['setTimeout'] });
  useCloudSyncSave({ currentUser: user('A'), ...refs() });
  effects(f);
  t.mock.timers.tick(10_000);
  await setImmediate();
  assert.equal(attempts, 1);
  assert.deepEqual(f.store.getState().pendingReviewEvents.map(e => e.id), ids);
  t.mock.timers.tick(5_000);
  await setImmediate();
  assert.equal(attempts, 2);
  assert.deepEqual(f.store.getState().pendingReviewEvents, []);
  assert.equal(f.store.getState().syncStatus, 'success');
});

test('late save completions never acknowledge or update the next session', async t => {
  const f = fixture(t);
  const { useCloudSyncSave } = await loadHook<typeof import('../../src/hooks/useCloudSyncSave')>('useCloudSyncSave');
  const pending = deferred<void>();
  let cardWrites = 0;
  f.service.syncReviewEvents = () => pending.promise;
  f.service.syncCardProgress = async () => { cardWrites++; };
  const hook = useCloudSyncSave({ currentUser: user('A'), ...refs() });
  effects(f);
  const saving = hook.requestSave();
  await setImmediate();
  f.store.getState().setCurrentUser({ id: 'B' });
  f.store.setState({ syncStatus: 'idle' });
  pending.resolve();
  await saving;
  assert.equal(cardWrites, 0);
  assert.equal(f.store.getState().syncStatus, 'idle');
});

test('late card and settings saves cannot change checkpoints or metadata in a new session', async t => {
  for (const stage of ['cards', 'settings'] as const) await t.test(stage, async t => {
    const f = fixture(t);
    const { useCloudSyncSave } = await loadHook<typeof import('../../src/hooks/useCloudSyncSave')>('useCloudSyncSave');
    const pending = deferred<string | null>();
    if (stage === 'cards') f.service.syncCardProgress = async () => { await pending.promise; };
    else f.service.syncSettings = async () => ({ saved: true, updatedAt: await pending.promise });
    const r = refs();
    const hook = useCloudSyncSave({ currentUser: user('A'), ...r });
    effects(f);
    const saving = hook.requestSave();
    await setImmediate();
    f.store.getState().setCurrentUser({ id: 'A' }); // Same account, different login session.
    f.store.setState({ syncStatus: 'idle', lastCloudUpdate: null, syncCheckpoint: null });
    pending.resolve('2026-10-23T00:00:00Z');
    await saving;
    assert.equal(f.store.getState().syncStatus, 'idle');
    assert.equal(f.store.getState().lastCloudUpdate, null);
    assert.equal(f.store.getState().syncCheckpoint, null);
    assert.equal(r.lastSyncedSettingsRef.current, null);
  });
});

test('initial pulls retry without interaction and reconnect flushes pending work', async t => {
  const f = fixture(t);
  const { useCloudSync } = await loadHook<typeof import('../../src/hooks/useCloudSync')>('useCloudSync');
  let pulls = 0;
  let uploads = 0;
  f.service.getSyncState = async () => { if (++pulls === 1) throw new Error('offline'); return cloud(); };
  f.service.syncReviewEvents = async () => { uploads++; };
  t.mock.timers.enable({ apis: ['setTimeout'] });
  useCloudSync();
  const unmount = effects(f);
  await setImmediate();
  assert.equal(pulls, 1);
  assert.equal(uploads, 0);
  t.mock.timers.tick(5_000);
  await setImmediate();
  assert.equal(pulls, 2);
  assert.ok(uploads > 0);
  window.dispatchEvent(new Event('online'));
  await setImmediate();
  assert.equal(pulls, 3);
  unmount();
  const before = pulls;
  t.mock.timers.tick(60_000);
  window.dispatchEvent(new Event('online'));
  await setImmediate();
  assert.equal(pulls, before);
});

test('failed reset restores every field cleared by learning and grammar resets', async t => {
  const f = fixture(t);
  const { useResetProgress } = await loadHook<typeof import('../../src/hooks/useResetProgress')>('useResetProgress');
  f.store.getState().markCardReviewed('card', 4, { id: '00000000-0000-4000-8000-000000000001', sessionId: 'fixture', source: 'flashcards', durationMs: 100 });
  f.store.getState().setLearningBatch('lesson', ['card']);
  f.store.getState().recordConfusion('card', 'other');
  f.store.getState().markPartStarted('part');
  f.store.getState().markPageComplete('page');
  f.store.getState().markPartComplete('part');
  const before = f.store.getState();
  f.service.resetLearningProgress = async () => { throw new Error('offline'); };
  await assert.rejects(useResetProgress({ currentUser: user('A'), onActivityCleared() {}, onGrammarCleared() {} })(), /offline/);
  const restored = f.store.getState();
  for (const key of Object.keys(restored) as Array<keyof AppState>) {
    assert.deepEqual(restored[key], before[key], `reset rollback changed ${key}`);
  }
});

test('reset snapshots after waiting for sync and never restores into another account', async t => {
  const f = fixture(t);
  const { useResetProgress } = await loadHook<typeof import('../../src/hooks/useResetProgress')>('useResetProgress');
  Object.assign(window, { setTimeout, clearTimeout });
  f.store.setState({ syncStatus: 'syncing' });
  const failure = deferred<string | null>();
  f.service.resetLearningProgress = () => failure.promise;
  const resetting = useResetProgress({ currentUser: user('A'), onActivityCleared() {}, onGrammarCleared() {} })();
  f.store.getState().setLearningBatch('arrived-during-sync', ['new-card']);
  f.store.setState({ syncStatus: 'success' });
  await setImmediate();
  failure.reject(new Error('failed reset'));
  await assert.rejects(resetting, /failed reset/);
  assert.deepEqual(f.store.getState().learningBatches, { 'arrived-during-sync': ['new-card'] });
  const late = deferred<string | null>();
  f.service.resetLearningProgress = () => late.promise;
  const resettingAgain = useResetProgress({ currentUser: user('A'), onActivityCleared() {}, onGrammarCleared() {} })();
  f.store.getState().setCurrentUser({ id: 'B' });
  f.store.getState().setLearningBatch('B', ['private-card']);
  late.reject(new Error('old reset failed'));
  await assert.rejects(resettingAgain, /old reset failed/);
  assert.deepEqual(f.store.getState().learningBatches, { B: ['private-card'] });
});

test('the sync transport pins every batch and settings write to its original bearer token', async t => {
  const f = fixture(t);
  const seen: Array<{ token: string | null; batch?: number }> = [];
  const client = createClient('https://sync-fixture.supabase.co', 'fixture-key', {
    // The shared client's current account has already switched to B.
    accessToken: async () => 'B-token',
    global: { fetch: async (input, init) => {
      const body = JSON.parse(String(init?.body));
      seen.push({ token: new Headers(init?.headers).get('Authorization'), batch: (body.p_events ?? body.p_records)?.length });
      return Response.json(String(input).includes('/rpc/') ? null : { updated_at: '2026-10-23T00:00:00Z' });
    } },
  });
  Object.assign(f, { supabase: client });
  const { userService: transport } = await loadHook<typeof import('../../src/services/userService')>('../services/userService');
  f.store.getState().markCardReviewed('card', 4, { id: '00000000-0000-4000-8000-000000000001', sessionId: 'fixture', source: 'flashcards', durationMs: 100 });
  const event = f.store.getState().pendingReviewEvents[0];
  await transport.syncReviewEvents(Array.from({ length: 501 }, () => event), 'Bearer A-token');
  const cards = Object.fromEntries(Array.from({ length: 501 }, (_, i) => [`card-${i}`, cloud().srsData['cloud-card']]));
  await transport.syncCardProgress(cards, [], 'Bearer A-token');
  await transport.syncSettings(buildMetadataPayload(f.store.getState()), '2026-10-22T00:00:00Z', 'Bearer A-token');
  assert.deepEqual(seen.map(r => r.token), Array(5).fill('Bearer A-token'));
  assert.deepEqual(seen.slice(0, 4).map(r => r.batch), [500, 1, 500, 1]);
});

test('sync refuses to acquire credentials for a different or signed-out account', async t => {
  const f = fixture(t);
  let session: { user: { id: string }; access_token: string } | null = { user: { id: 'B' }, access_token: 'B-token' };
  Object.assign(f, { supabase: { auth: { getSession: async () => ({ data: { session }, error: null }) } } });
  const { userService: transport } = await loadHook<typeof import('../../src/services/userService')>('../services/userService');
  await assert.rejects(transport.getSyncAuthorization('A'), /Account changed/);
  session = null;
  await assert.rejects(transport.getSyncAuthorization('A'), /Account changed/);
  session = { user: { id: 'A' }, access_token: 'A-token' };
  assert.equal(await transport.getSyncAuthorization('A'), 'Bearer A-token');
});

test('grammar completion from another device merges in, and a reset elsewhere clears stale local completion', async t => {
  const f = fixture(t);
  const { useCloudSyncFetch } = await loadHook<typeof import('../../src/hooks/useCloudSyncFetch')>('useCloudSyncFetch');
  f.store.setState({ completedPageIds: ['local-page'], completedPartIds: ['local-part'], startedPartIds: [] });
  f.service.getSyncState = async () => ({
    ...cloud(), settings: { grammarProgress: { completedPageIds: ['other-device-page'], startedPartIds: ['p2'] } },
  });
  assert.equal(await useCloudSyncFetch({ currentUser: user('A'), ...refs() }).fetchFromCloud(), true);
  assert.deepEqual(f.store.getState().completedPageIds, ['local-page', 'other-device-page']);
  assert.deepEqual(f.store.getState().completedPartIds, ['local-part']);
  assert.deepEqual(f.store.getState().startedPartIds, ['p2']);

  f.store.getState().setProgressResetSeen('A', '2026-10-01T00:00:00Z');
  f.service.getSyncState = async () => ({
    ...cloud(), progressResetAt: '2026-10-30T00:00:00Z',
    settings: { grammarProgress: { completedPageIds: ['after-reset-page'] } },
  });
  assert.equal(await useCloudSyncFetch({ currentUser: user('A'), ...refs() }).fetchFromCloud(), true);
  assert.deepEqual(f.store.getState().completedPageIds, ['after-reset-page']);
  assert.deepEqual(f.store.getState().completedPartIds, []);
});

test('a settings save refused because another device saved since pulls, merges and uploads the merged copy', async t => {
  const f = fixture(t);
  const { useCloudSyncFetch } = await loadHook<typeof import('../../src/hooks/useCloudSyncFetch')>('../hooks/useCloudSyncFetch');
  const { useCloudSyncSave } = await loadHook<typeof import('../../src/hooks/useCloudSyncSave')>('../hooks/useCloudSyncSave');
  const r = refs();
  // This device last saw the server's settings with one saved word, then saved another here.
  r.lastSyncedSettingsRef.current = { favorites: ['old'] };
  f.store.setState({ favorites: ['old', 'mine'], lastCloudUpdate: '2026-11-01T00:00:00Z', syncCheckpoint: { userId: 'A', cursor: null, srs: {}, favorites: ['old'] } });
  // Meanwhile another device saved a different word and removed nothing.
  f.service.getSyncState = async () => ({ ...cloud(), settings: { favorites: ['old', 'theirs'] }, lastUpdated: '2026-11-02T00:00:00Z' });
  const uploaded: Array<{ favorites: string[]; expected: string | null }> = [];
  // The server takes a copy only while its stamp is still the one the device names.
  f.service.syncSettings = async (settings, expected) => {
    uploaded.push({ favorites: settings.favorites, expected });
    return expected === '2026-11-02T00:00:00Z' ? { saved: true, updatedAt: '2026-11-03T00:00:00Z' } : { saved: false, updatedAt: '2026-11-02T00:00:00Z' };
  };
  r.pullRef.current = useCloudSyncFetch({ currentUser: f.user, ...r }).fetchFromCloud;
  const hook = useCloudSyncSave({ currentUser: f.user, ...r });
  f.cleanups.push(...f.effects.splice(0).map(run => run()).filter((stop): stop is () => void => typeof stop === 'function'));
  await hook.requestSave();
  assert.deepEqual(f.store.getState().favorites, ['old', 'theirs', 'mine'], 'both devices\' words are kept');
  assert.deepEqual(uploaded, [
    { favorites: ['old', 'mine'], expected: '2026-11-01T00:00:00Z' },
    { favorites: ['old', 'theirs', 'mine'], expected: '2026-11-02T00:00:00Z' },
  ], 'the stale copy is refused, and the merged list is what gets saved');
  assert.equal(f.store.getState().lastCloudUpdate, '2026-11-03T00:00:00Z');
  assert.deepEqual(f.store.getState().syncCheckpoint?.favorites, ['old', 'theirs', 'mine']);
});

/** The app closed and reopened: only what the store persists survives (no refs, no lastCloudUpdate). */
function coldStart(f: ReturnType<typeof fixture>) {
  f.store.setState({ lastCloudUpdate: null, syncStatus: 'idle' });
  return refs();
}
const checkpoint = (extra: Partial<NonNullable<AppState['syncCheckpoint']>> = {}) => ({ userId: 'A', cursor: '2026-11-01T00:00:00Z', srs: {}, learned: [], ...extra });
const cloudWords = (favorites: string[] | undefined, lastUpdated = '2026-11-02T00:00:00Z'): UserSyncState => ({
  ...cloud(), settings: favorites ? { favorites } : {}, lastUpdated,
});
async function pullAfter(f: ReturnType<typeof fixture>, id = 'A', r = refs()) {
  const { useCloudSyncFetch } = await loadHook<typeof import('../../src/hooks/useCloudSyncFetch')>('useCloudSyncFetch');
  return useCloudSyncFetch({ currentUser: user(id), ...r }).fetchFromCloud();
}

test('words saved and removed offline survive a cold start, whether or not another device saved first', async t => {
  for (const [name, theirs, expected] of [
    ['another device added and removed words', ['keep', 'dropped-here', 'theirs'], ['keep', 'theirs', 'mine']],
    ['no other device saved', ['keep', 'dropped-here', 'dropped-there'], ['keep', 'dropped-there', 'mine']],
  ] as const) await t.test(name, async t => {
    const f = fixture(t);
    // Synced state on the server: keep, dropped-here, dropped-there. Offline, this device saved one word and removed one.
    f.store.setState({ favorites: ['keep', 'dropped-there', 'mine'], syncCheckpoint: checkpoint({ favorites: ['keep', 'dropped-here', 'dropped-there'] }) });
    const r = coldStart(f);
    f.service.getSyncState = async () => cloudWords([...theirs]);
    assert.equal(await pullAfter(f, 'A', r), true);
    assert.deepEqual(f.store.getState().favorites, expected);
    assert.deepEqual(f.store.getState().syncCheckpoint?.favorites, theirs, 'the new starting point is the server list');
  });
});

test('a whole offline visit uploads its words on reopening, and a second cold start keeps the result', async t => {
  const f = fixture(t);
  const { useCloudSync } = await loadHook<typeof import('../../src/hooks/useCloudSync')>('useCloudSync');
  let server = { favorites: ['old', 'theirs'], at: '2026-11-02T00:00:00Z' };
  f.service.getSyncState = async () => cloudWords(server.favorites, server.at);
  f.service.syncSettings = async (settings, expected) => {
    if (expected !== server.at) return { saved: false, updatedAt: server.at };
    server = { favorites: settings.favorites, at: '2026-11-03T00:00:00Z' };
    return { saved: true, updatedAt: server.at };
  };
  f.store.setState({ favorites: ['old', 'mine'], lastActiveUserId: 'A', syncCheckpoint: checkpoint({ favorites: ['old'] }) });
  coldStart(f);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  useCloudSync();
  const unmount = effects(f);
  for (let i = 0; i < 5; i += 1) await setImmediate();
  assert.deepEqual(server.favorites, ['old', 'theirs', 'mine']);
  assert.deepEqual(f.store.getState().syncCheckpoint?.favorites, ['old', 'theirs', 'mine']);
  unmount();

  // Another device removes a word everyone has synced: it goes here too, and nothing comes back.
  server = { favorites: ['old', 'mine'], at: '2026-11-04T00:00:00Z' };
  coldStart(f);
  assert.equal(await pullAfter(f), true);
  assert.deepEqual(f.store.getState().favorites, ['old', 'mine']);
});

test('a saved-words starting point never reaches another account', async t => {
  const f = fixture(t);
  f.store.setState({ lastActiveUserId: 'A', favorites: ['shared', 'a-only'], syncCheckpoint: checkpoint({ favorites: ['shared', 'a-only'] }) });
  f.store.getState().setCurrentUser({ id: 'B' });
  const r = { ...refs(), persistedOwnerRef: { current: 'A' as string | null } };
  // A's last settings are still in memory, and the first pull for B fails.
  r.lastSyncedSettingsRef.current = { favorites: ['shared', 'a-only'] };
  f.store.setState({ resetAccountScopedState: () => f.store.setState({ ...SYNC_ACCOUNT_SWITCH_DEFAULTS, favorites: [], syncStatus: 'idle' }) });
  let attempts = 0;
  f.service.getSyncState = async () => { if (++attempts === 1) throw new Error('offline'); return cloudWords(['shared', 'b-only']); };
  assert.equal(await pullAfter(f, 'B', r), false);
  assert.equal(f.store.getState().syncCheckpoint, null);
  assert.equal(await pullAfter(f, 'B', r), true);
  assert.deepEqual(f.store.getState().favorites, ['shared', 'b-only'], 'B keeps every word of their own and gets none of A\'s');
  assert.deepEqual(f.store.getState().syncCheckpoint?.favorites, ['shared', 'b-only']);
  assert.equal(f.store.getState().syncCheckpoint?.userId, 'B');
});

test('a checkpoint left by another account is ignored even when the switch goes unnoticed', async t => {
  const f = fixture(t);
  f.store.getState().setCurrentUser({ id: 'B' });
  f.store.setState({ favorites: ['a-only'], syncCheckpoint: checkpoint({ favorites: ['shared', 'a-only'] }) });
  f.service.getSyncState = async () => cloudWords(['shared', 'b-only']);
  assert.equal(await pullAfter(f, 'B', { ...refs(), persistedOwnerRef: { current: null } }), true);
  assert.deepEqual(f.store.getState().favorites, ['shared', 'b-only']);
  assert.deepEqual(f.store.getState().syncCheckpoint?.favorites, ['shared', 'b-only']);
});

test('a device with no stored starting point deletes nothing it or the server has', async t => {
  await t.test('synced before the starting point was kept: both lists stay, once', async t => {
    const f = fixture(t);
    f.store.setState({ favorites: ['both', 'mine'], syncCheckpoint: checkpoint() });
    f.service.getSyncState = async () => cloudWords(['both', 'theirs']);
    assert.equal(await pullAfter(f, 'A', coldStart(f)), true);
    assert.deepEqual(f.store.getState().favorites, ['both', 'theirs', 'mine']);
    assert.deepEqual(f.store.getState().syncCheckpoint?.favorites, ['both', 'theirs']);
    // From now on a removal elsewhere is followed again.
    f.service.getSyncState = async () => cloudWords(['both', 'mine'], '2026-11-05T00:00:00Z');
    f.store.setState({ syncCheckpoint: checkpoint({ favorites: ['both', 'theirs', 'mine'] }) });
    assert.equal(await pullAfter(f, 'A', coldStart(f)), true);
    assert.deepEqual(f.store.getState().favorites, ['both', 'mine']);
  });
  for (const progressResetAt of [undefined, '2026-11-01T00:00:00Z']) {
    await t.test(`new to the account${progressResetAt ? ' that once reset its progress' : ''}: follows the server`, async t => {
      const f = fixture(t);
      f.store.setState({ favorites: ['starter'] });
      f.service.getSyncState = async () => ({ ...cloudWords(['theirs']), progressResetAt });
      assert.equal(await pullAfter(f, 'A', coldStart(f)), true);
      assert.deepEqual(f.store.getState().favorites, ['theirs']);
      assert.deepEqual(f.store.getState().syncCheckpoint?.favorites, ['theirs']);
    });
  }
  await t.test('an account whose words were never saved keeps the ones here', async t => {
    const f = fixture(t);
    f.store.setState({ favorites: ['mine'], syncCheckpoint: checkpoint() });
    f.service.getSyncState = async () => cloudWords(undefined);
    assert.equal(await pullAfter(f, 'A', coldStart(f)), true);
    assert.deepEqual(f.store.getState().favorites, ['mine']);
    assert.equal(f.store.getState().syncCheckpoint?.favorites, undefined);
  });
});

test('a progress reset on another device keeps words saved offline here', async t => {
  const f = fixture(t);
  f.store.setState({ favorites: ['old', 'mine'], syncCheckpoint: checkpoint({ favorites: ['old', 'dropped-here'] }) });
  f.service.getSyncState = async () => ({ ...cloudWords(['old', 'dropped-here', 'theirs']), progressResetAt: '2026-11-02T00:00:00Z' });
  assert.equal(await pullAfter(f, 'A', coldStart(f)), true);
  assert.deepEqual(f.store.getState().favorites, ['old', 'theirs', 'mine']);
});

test('a pull that is older than this device\'s own save does not move the starting point back', async t => {
  const f = fixture(t);
  f.store.setState({ favorites: ['old', 'mine'], lastCloudUpdate: '2026-11-03T00:00:00Z', syncCheckpoint: checkpoint({ favorites: ['old', 'mine'] }) });
  f.service.getSyncState = async () => cloudWords(['old'], '2026-11-02T00:00:00Z');
  assert.equal(await pullAfter(f), true);
  assert.deepEqual(f.store.getState().favorites, ['old', 'mine']);
  assert.deepEqual(f.store.getState().syncCheckpoint?.favorites, ['old', 'mine']);
});

test('a save answered after a newer pull does not move the starting point back', async t => {
  const f = fixture(t);
  const { useCloudSyncSave } = await loadHook<typeof import('../../src/hooks/useCloudSyncSave')>('useCloudSyncSave');
  f.store.setState({ favorites: ['old', 'mine'], lastCloudUpdate: '2026-11-01T00:00:00Z', syncCheckpoint: checkpoint({ favorites: ['old'] }) });
  const answer = deferred<string | null>();
  f.service.syncSettings = async () => ({ saved: true, updatedAt: await answer.promise });
  const r = refs();
  r.lastSyncedSettingsRef.current = { favorites: ['old'] };
  const hook = useCloudSyncSave({ currentUser: user('A'), ...r });
  effects(f);
  const saving = hook.requestSave();
  await setImmediate();
  // Another device saves on top of this one's upload, and a pull here sees that first.
  f.service.getSyncState = async () => cloudWords(['old', 'mine', 'theirs'], '2026-11-03T00:00:00Z');
  assert.equal(await pullAfter(f, 'A', r), true);
  const seen: Array<string | null> = [];
  const startingPoints: unknown[] = [];
  f.store.subscribe(state => { seen.push(state.lastCloudUpdate); startingPoints.push(state.syncCheckpoint?.favorites); });
  f.service.syncSettings = async () => ({ saved: true, updatedAt: '2026-11-04T00:00:00Z' });
  answer.resolve('2026-11-02T00:00:00Z');
  await saving;
  assert.deepEqual(f.store.getState().favorites, ['old', 'mine', 'theirs']);
  assert.deepEqual(f.store.getState().syncCheckpoint?.favorites, ['old', 'mine', 'theirs']);
  assert.ok(startingPoints.length > 0 && startingPoints.every(words => (words as string[]).includes('theirs')), 'not even for a moment');
  assert.ok(!seen.includes('2026-11-02T00:00:00Z'));
});

test('a refused save whose server copy is not newer still merges that copy before saving again', async t => {
  const f = fixture(t);
  const { useCloudSyncFetch } = await loadHook<typeof import('../../src/hooks/useCloudSyncFetch')>('../hooks/useCloudSyncFetch');
  const { useCloudSyncSave } = await loadHook<typeof import('../../src/hooks/useCloudSyncSave')>('../hooks/useCloudSyncSave');
  const r = refs();
  r.lastSyncedSettingsRef.current = { favorites: ['old'] };
  // This device remembers a later stamp than the server has (a restored backup); the server copy differs.
  f.store.setState({ favorites: ['old', 'mine'], lastCloudUpdate: '2026-11-05T00:00:00Z', syncCheckpoint: { userId: 'A', cursor: null, srs: {}, favorites: ['old'] } });
  f.service.getSyncState = async () => ({ ...cloud(), settings: { favorites: ['old', 'restored'] }, lastUpdated: '2026-11-02T00:00:00Z' });
  const expectedStamps: Array<string | null> = [];
  f.service.syncSettings = async (_settings, expected) => {
    expectedStamps.push(expected);
    return expected === '2026-11-02T00:00:00Z' ? { saved: true, updatedAt: '2026-11-06T00:00:00Z' } : { saved: false, updatedAt: '2026-11-02T00:00:00Z' };
  };
  r.pullRef.current = useCloudSyncFetch({ currentUser: f.user, ...r }).fetchFromCloud;
  const hook = useCloudSyncSave({ currentUser: f.user, ...r });
  effects(f);
  await hook.requestSave();
  assert.deepEqual(expectedStamps, ['2026-11-05T00:00:00Z', '2026-11-02T00:00:00Z']);
  assert.deepEqual(f.store.getState().favorites, ['old', 'restored', 'mine']);
});

test('a save refused every time gives up for now and leaves the change to retry', async t => {
  const f = fixture(t);
  const { useCloudSyncSave } = await loadHook<typeof import('../../src/hooks/useCloudSyncSave')>('../hooks/useCloudSyncSave');
  const r = refs();
  r.lastSyncedSettingsRef.current = { favorites: [] };
  f.store.setState({ favorites: ['mine'], lastCloudUpdate: '2026-11-01T00:00:00Z' });
  let calls = 0;
  let stamp = 1;
  f.service.syncSettings = async () => { calls += 1; return { saved: false, updatedAt: `2026-11-0${++stamp}T00:00:00Z` }; };
  // Each pull sees a still newer copy that another device keeps replacing.
  r.pullRef.current = async () => { f.store.getState().setLastCloudUpdate(`2026-11-0${stamp}T00:00:00Z`); r.lastSyncedSettingsRef.current = { favorites: [] }; return true; };
  const hook = useCloudSyncSave({ currentUser: f.user, ...r });
  t.mock.timers.enable({ apis: ['setTimeout'] });
  effects(f);
  await assert.rejects(hook.requestSave(), /another device/);
  assert.equal(calls, 3);
  assert.equal(f.store.getState().syncStatus, 'error');
  assert.deepEqual(r.lastSyncedSettingsRef.current, { favorites: [] }, 'nothing is marked as saved');
});

test('reopening the app keeps the lesson parts; a choice made on another device still arrives', async t => {
  const f = fixture(t);
  const choice = (activeBookId: number, selectedLessons: number[], lastUpdated: string): UserSyncState => ({ ...cloud(), settings: { activeBookId, selectedLessons }, lastUpdated });
  // The first pull on a device follows the account.
  f.service.getSyncState = async () => choice(1, [2], '2026-11-02T00:00:00Z');
  await pullAfter(f);
  assert.deepEqual(f.store.getState().selectedLessonParts, { '1:2': [1] });
  // The learner picks Parts 2 and 3, and closes the app before anything is saved.
  f.store.setState({ selectedLessonParts: { '1:2': [2, 3] } });
  await pullAfter(f, 'A', coldStart(f));
  assert.deepEqual(f.store.getState().selectedLessonParts, { '1:2': [2, 3] });
  // Another device moves on to Book 2.
  f.service.getSyncState = async () => choice(2, [1], '2026-11-03T00:00:00Z');
  await pullAfter(f, 'A', coldStart(f));
  assert.equal(f.store.getState().activeBookId, 2);
  assert.deepEqual(f.store.getState().selectedLessonParts, { '1:2': [2, 3], '2:1': [1] });
});

test('lessons chosen on another device wait for the practice open here, and are never overwritten by it', async t => {
  const f = fixture(t);
  const { useCloudSync } = await loadHook<typeof import('../../src/hooks/useCloudSync')>('useCloudSync');
  let server = { settings: { activeBookId: 1, selectedLessons: [9] } as Record<string, unknown>, at: '2026-11-03T00:00:00Z' };
  f.service.getSyncState = async () => ({ ...cloud(), settings: server.settings, lastUpdated: server.at });
  f.service.syncSettings = async (settings) => { server = { settings, at: '2026-11-04T00:00:00Z' }; return { saved: true, updatedAt: server.at }; };
  // This phone was left inside a Lesson 2 quiz; meanwhile the laptop moved on to Lesson 9.
  f.store.setState({
    activeActivity: 'quiz', lastActiveUserId: 'A', selectedLessonParts: { '1:2': [2] }, favorites: ['new here'],
    syncCheckpoint: checkpoint({ lessonChoice: { activeBookId: 1, selectedLessons: [2] } }),
  });
  useCloudSync();
  effects(f);
  for (let i = 0; i < 8; i += 1) await setImmediate();
  assert.deepEqual(f.store.getState().selectedLessonParts, { '1:2': [2] }, 'the open quiz keeps its words');
  assert.deepEqual(server.settings.favorites, ['new here'], 'this phone did save');
  assert.deepEqual(server.settings.selectedLessons, [9], 'without putting the laptop back on Lesson 2');
  f.store.setState({ activeActivity: null });
  assert.deepEqual(f.store.getState().selectedLessonParts, { '1:9': [1] });
  assert.equal(f.store.getState().syncCheckpoint?.waitingLessonChoice, undefined);
});
