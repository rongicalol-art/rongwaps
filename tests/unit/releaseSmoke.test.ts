import assert from 'node:assert/strict';
import test from 'node:test';
import { ROLLOUT_WAIT_MS, RolloutLagError, runCheck } from '../../scripts/release/smoke';

/** A fake clock: sleeping moves time on at once, so the waits are checked without waiting. */
function fakeClock() {
  let now = 0;
  return { clock: { now: () => now, sleep: async (ms: number) => { now += ms; } }, elapsed: () => now };
}
const quiet = (t: test.TestContext) => t.mock.method(console, 'warn', () => {});

test('assets that 404 during a rollout are waited out (2026-12-15: about 10 s)', async (t) => {
  quiet(t);
  const { clock, elapsed } = fakeClock();
  let calls = 0;
  await runCheck('home page and its code load', async () => {
    calls += 1;
    if (elapsed() < 25_000) throw new RolloutLagError('/assets/index-abc.js: 404');
  }, undefined, Infinity, clock);
  assert.ok(calls > 4, 'more than the four quick tries');
  assert.ok(elapsed() >= 25_000);
});

test('an old commit is waited out too', async (t) => {
  quiet(t);
  const { clock, elapsed } = fakeClock();
  let checks = 0;
  await runCheck('health', async () => {
    checks += 1;
    if (elapsed() < 40_000) throw new RolloutLagError('reports commit old (expected new)');
  }, undefined, Infinity, clock);
  assert.ok(checks > 4);
});

test('a rollout that never settles fails after about 90 s', async (t) => {
  quiet(t);
  const { clock, elapsed } = fakeClock();
  await assert.rejects(runCheck('home page and its code load', async () => { throw new RolloutLagError('/assets/index-abc.js: 404'); }, undefined, Infinity, clock), RolloutLagError);
  assert.ok(elapsed() >= ROLLOUT_WAIT_MS - 10_000 && elapsed() < ROLLOUT_WAIT_MS, `gave up after ${elapsed()} ms`);
});

test('a real failure still fails after four quick tries', async (t) => {
  quiet(t);
  const { clock, elapsed } = fakeClock();
  let calls = 0;
  await assert.rejects(runCheck('home page and its code load', async () => { calls += 1; throw new Error('/assets/index-abc.js: 500'); }, undefined, Infinity, clock), /500/);
  assert.equal(calls, 4);
  assert.equal(elapsed(), 9_000);
});
