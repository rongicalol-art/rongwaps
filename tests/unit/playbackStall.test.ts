import assert from 'node:assert/strict';
import test from 'node:test';

import { interruptions } from '../../src/services/audio/interruptions.ts';
import { playHtmlAudio, playRangeOnAudioElement } from '../../src/services/audio/playbackEngine.ts';

/** An audio element that has started playing, with the events the browser sends by hand. */
class PlayingAudio extends EventTarget {
  src = 'clip.mp3';
  readyState = 4;
  paused = false;
  currentTime = 0;
  duration = 20;
  ended = false;
  pause() { this.paused = true; }
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  play() { return Promise.resolve(); }
}

/** What the browser does when a call comes in: it pauses the clip and says so. */
function interrupt(audio: PlayingAudio) {
  audio.paused = true;
  audio.dispatchEvent(new Event('pause'));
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

test('a clip the phone stops part way is reported as interrupted, once', async (context) => {
  const { audio, failures, tick } = await started(context);
  audio.currentTime = 3;
  interrupt(audio);
  interrupt(audio);
  tick(20_000);
  assert.deepEqual(failures.map((error) => (error as Error).name), ['AbortError']);
});

test('the pause at the end of a clip, or left over from the clip before it, is no interruption', async (context) => {
  const { audio, failures, tick } = await started(context);
  audio.dispatchEvent(new Event('pause'));
  audio.currentTime = 20;
  interrupt(audio);
  audio.onended?.();
  tick(20_000);
  assert.deepEqual(failures, []);
});

test('a call in the last moment of a clip still ends the play', async (context) => {
  const { audio, failures, tick } = await started(context);
  let told = 0;
  const unsubscribe = interruptions.subscribe(() => { told += 1; });
  audio.currentTime = 19.95;
  interrupt(audio);
  tick(1_000);
  unsubscribe();
  assert.equal(failures.length, 1);
  assert.equal(told, 1, 'a hands-free player hears of it and can wait');
});

test('an interrupted reading stops like a pause: not finished, and not called unavailable', async () => {
  const audio = new PlayingAudio();
  let unavailable = 0;
  const finished: Array<boolean | undefined> = [];
  playRangeOnAudioElement(audio as unknown as HTMLAudioElement, 'clip.mp3', 0, 20, { onUnavailable: () => { unavailable += 1; } }, (ended) => finished.push(ended), () => {});
  await Promise.resolve();
  audio.currentTime = 5;
  interrupt(audio);
  assert.deepEqual([finished, unavailable], [[false], 0]);
});
