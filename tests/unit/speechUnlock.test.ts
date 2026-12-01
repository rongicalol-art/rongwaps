import assert from 'node:assert/strict';
import test, { after, beforeEach } from 'node:test';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 27_0 like Mac OS X) Version/27.0 Mobile/15E148 Safari/604.1';
const MAC_CHROME = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/156.0.0.0 Safari/537.36';

class FakeUtterance {
  lang = ''; rate = 1; voice: unknown = null;
  onstart: (() => void) | null = null; onend: (() => void) | null = null; onerror: (() => void) | null = null;
  constructor(public text: string) {}
  addEventListener(): void {}
}

/** Like iOS: a speak() outside a tap is dropped without any event until one has run inside a tap. */
const engine = { inTap: false, unlocked: false, calls: 0, heard: [] as string[], cancels: 0, speaking: false };
const navigatorFake = { userAgent: IPHONE, platform: 'iPhone', maxTouchPoints: 5 };
const saved = ['window', 'SpeechSynthesisUtterance'].map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const);
Object.defineProperty(globalThis, 'window', { configurable: true, value: {
  setTimeout, navigator: navigatorFake,
  speechSynthesis: {
    get speaking() { return engine.speaking; },
    getVoices: () => [{ lang: 'en-US', name: 'Samantha', localService: true }],
    addEventListener() {}, removeEventListener() {},
    cancel() { engine.cancels++; },
    speak(utterance: FakeUtterance) {
      engine.calls++;
      if (engine.inTap) engine.unlocked = true;
      if (!engine.unlocked) return;
      if (utterance.text) engine.heard.push(utterance.text);
      queueMicrotask(() => utterance.onend?.());
    },
  },
} });
Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', { configurable: true, value: FakeUtterance });
after(() => {
  for (const [name, descriptor] of saved) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else Reflect.deleteProperty(globalThis, name);
  }
});

const { unlockSpeech, speakUtterance } = await import('../../src/services/audio/speechEngine');
const { AudioService } = await import('../../src/services/audioService');

beforeEach(() => {
  Object.assign(engine, { inTap: false, unlocked: false, calls: 0, heard: [], cancels: 0, speaking: false });
  Object.assign(navigatorFake, { userAgent: IPHONE, platform: 'iPhone', maxTouchPoints: 5 });
});
const tap = (run: () => void) => { engine.inTap = true; run(); engine.inTap = false; };

test('on iPhone the Flow tap lets the English that comes later be heard', async () => {
  tap(unlockSpeech);
  assert.deepEqual(engine.heard, [], 'the unlock itself is silent');
  assert.equal(engine.cancels, 1, 'nothing is left in the queue');
  await new Promise((resolve) => setTimeout(resolve, 5));
  await new AudioService().speakText('hello there', 'en-US');
  assert.deepEqual(engine.heard, ['hello there']);
});

test('without the tap the iPhone engine drops the English (what learners had)', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let finished = false;
  let current: SpeechSynthesisUtterance | null = null;
  await speakUtterance('hello there', 'en-US', 1, (u) => u === current, (u) => { current = u; }, () => { finished = true; });
  assert.deepEqual(engine.heard, []);
  t.mock.timers.tick(2500);
  assert.equal(finished, true, 'Flow moves on instead of hanging');
});

test('iPad is unlocked too; other browsers never touch the speech engine', () => {
  Object.assign(navigatorFake, { userAgent: MAC_CHROME, platform: 'MacIntel', maxTouchPoints: 0 });
  tap(unlockSpeech);
  assert.equal(engine.calls, 0);
  Object.assign(navigatorFake, { maxTouchPoints: 5 });
  tap(unlockSpeech);
  assert.equal(engine.calls, 1);
});

test('speech already playing is not cut off', () => {
  engine.speaking = true;
  tap(unlockSpeech);
  assert.equal(engine.calls + engine.cancels, 0);
});
