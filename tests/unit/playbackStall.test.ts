import assert from 'node:assert/strict';
import test from 'node:test';

import { playHtmlAudio } from '../../src/services/audio/playbackEngine.ts';

/** An audio element that has started playing, with the events the browser sends by hand. */
class PlayingAudio extends EventTarget {
  src = 'clip.mp3';
  readyState = 4;
  paused = false;
  currentTime = 0;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  play() { return Promise.resolve(); }
}

async function started(context: test.TestContext) {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const audio = new PlayingAudio();
  const failures: unknown[] = [];
  const stop = playHtmlAudio(audio as unknown as HTMLAudioElement, 'clip.mp3', 1, () => {}, (error) => failures.push(error));
  await Promise.resolve();
  audio.dispatchEvent(new Event('playing'));
  return { audio, failures, stop, tick: (ms: number) => context.mock.timers.tick(ms) };
}

test('a clip that plays on after a stalled download is not cut off', async (context) => {
  const { audio, failures, stop, tick } = await started(context);
  audio.currentTime = 3;
  audio.dispatchEvent(new Event('stalled'));
  audio.currentTime = 12;
  tick(20_000);
  assert.deepEqual(failures, []);

  // A later stall is still watched: this time the sound really stopped.
  audio.dispatchEvent(new Event('waiting'));
  tick(20_000);
  assert.equal(failures.length, 1);
  stop();
});

test('a clip that stands still after a stall is given up', async (context) => {
  const { audio, failures, tick } = await started(context);
  audio.currentTime = 3;
  audio.dispatchEvent(new Event('stalled'));
  tick(20_000);
  assert.equal(failures.length, 1);
});
