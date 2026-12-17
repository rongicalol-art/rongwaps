import { expect, test } from '@playwright/test';

import type { AudioStore, Context } from '../../server/env.ts';
import { speak } from '../../server/speech.ts';
import { createLearner, signIn, sql } from './support/learner.ts';
import { rest, stack, type Session } from './support/stack.ts';

// The cloud voice's daily limits under requests sent at the same moment: the real server code and the real
// database. Azure is a stand-in, so nothing is ever sent to it.

const AZURE = 'https://region-stand-in.tts.speech.microsoft.com/';
const network = globalThis.fetch;
let made = 0;

test.beforeEach(() => {
  made = 0;
  sql('DELETE FROM private.speech_days;');
  globalThis.fetch = async (input, init) => {
    if (!String(input).startsWith(AZURE)) return network(input, init);
    made += 1;
    return new Response(new Uint8Array([1, 2, 3]), { headers: { 'Content-Type': 'audio/mpeg' } });
  };
});
test.afterEach(() => {
  globalThis.fetch = network;
  sql('UPDATE private.speech_settings SET learner_clips = 200, learner_characters = 5000, app_characters = 16000;');
});

const emptyStore: AudioStore = { get: async () => null, put: async () => undefined };
function context(): Context {
  return {
    env: { AZURE_SPEECH_KEY: 'stand-in', AZURE_SPEECH_REGION: 'region-stand-in', SUPABASE_URL: stack().apiUrl, SUPABASE_ANON_KEY: stack().anonKey, SPEECH_AUDIO: emptyStore },
    report: () => {},
  };
}
const say = async (session: Session, text: string) => (await speak(context(), new Request('https://app.test/api/speech', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }),
}), session.access_token)).status;
/** `count` different texts at the same moment, shared out among the learners. */
const together = (sessions: Session[], count: number) => Promise.all(Array.from({ length: count }, (_, index) => say(sessions[index % sessions.length], `第${index}個`)));
const counts = (id: string) => sql(`SELECT clips, characters FROM private.speech_learner_days WHERE user_id = '${id}';`);

test('one learner sending requests together gets exactly the daily limit', async () => {
  const learner = await createLearner({ school: true });
  const session = await signIn(learner);
  sql('UPDATE private.speech_settings SET learner_clips = 20;');
  const answers = await together([session], 60);
  expect(answers.filter((status) => status === 200)).toHaveLength(20);
  expect(answers.filter((status) => status === 503)).toHaveLength(40);
  expect(made, 'Azure is asked only for the clips that were counted').toBe(20);
  expect(counts(learner.id).split('|')[0]).toBe('20');
});

test('several learners sending requests together never pass the app-wide limit', async () => {
  const learners = await Promise.all([0, 1, 2].map(() => createLearner({ school: true })));
  const sessions = await Promise.all(learners.map(signIn));
  // Each text here is 5 or 6 characters to Azure: 第 and 個 are two each.
  sql('UPDATE private.speech_settings SET app_characters = 100;');
  await together(sessions, 60);
  const [clips, characters] = sql('SELECT clips, characters FROM private.speech_days;').split('|').map(Number);
  expect(made).toBe(clips);
  expect(characters).toBeLessThanOrEqual(100);
  expect(characters, 'the limit is used fully').toBeGreaterThan(94);
  const each = sql('SELECT sum(clips), sum(characters) FROM private.speech_learner_days WHERE user_id IN (' + learners.map(({ id }) => `'${id}'`).join(',') + ');');
  expect(each, 'a clip refused by the app-wide limit is not counted for the learner').toBe(`${clips}|${characters}`);
});

test('nobody can count for another account, reach the numbers, or get in without access', async () => {
  const victim = await createLearner({ school: true });
  const attacker = await signIn(await createLearner({ school: true }));
  const call = (session: Session | null, body: unknown) => rest(session, '/rpc/take_speech_allowance', { method: 'POST', body: JSON.stringify(body) });
  for (const body of [{ p_characters: 5, p_user: victim.id }, { p_characters: 5, user_id: victim.id }, { p_characters: 5, me: victim.id }]) {
    expect((await call(attacker, body)).status, 'no version of the function takes an account').toBe(404);
  }
  expect((await call(attacker, { p_characters: 5 })).status).toBe(200);
  expect(counts(victim.id)).toBe('');
  for (const table of ['speech_learner_days', 'speech_days', 'speech_settings']) {
    expect((await rest(attacker, `/${table}`)).status, table).toBe(404);
    expect((await rest(attacker, `/${table}`, { headers: { 'Accept-Profile': 'private' } })).status, table).toBe(406);
  }
  expect([401, 403]).toContain((await call(null, { p_characters: 5 })).status);
  const outsider = await signIn(await createLearner({ school: false }));
  expect([401, 403]).toContain((await call(outsider, { p_characters: 5 })).status);
  expect(await say(outsider, '你好'), 'the server makes nothing for an account without access').toBe(503);
  expect(made).toBe(0);
});
