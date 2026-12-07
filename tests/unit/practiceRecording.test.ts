import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
import type { Flashcard } from '../../src/data/flashcards';
import { applyCardReview, createEmptySessionProgress, type ReviewProgressState } from '../../src/utils/srs/reviewProgress';
import type { ReviewContext } from '../../src/utils/srs/reviewEvents';
import { computeStreak } from '../../src/utils/srs/profileStats';
import { dailyReviewGoal } from '../../src/utils/srs/reviewSession';

/** Runs a hook in Node: React and everything it reaches outside the module is replaced by `modules`. */
async function loadHook<T>(entry: string, states: unknown[], modules: Record<string, Record<string, unknown>>): Promise<T> {
  const react = {
    useState: (initial: unknown) => [states.length ? states.shift() : typeof initial === 'function' ? (initial as () => unknown)() : initial, () => {}],
    useCallback: (fn: unknown) => fn,
    useMemo: (fn: () => unknown) => fn(),
    useRef: (current: unknown) => ({ current }),
    useEffect: (fn: () => unknown) => { fn(); },
  };
  const all: Record<string, Record<string, unknown>> = { react, ...modules };
  const store = globalThis as unknown as Record<string, unknown>;
  const slot = `__practiceRecording_${Math.random().toString(36).slice(2)}`;
  store[slot] = all;
  const bundle = await build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'esm', write: false, plugins: [{ name: 'fixture', setup(plugin) {
    const key = (path: string) => path.split('/').at(-1) as string;
    plugin.onResolve({ filter: /.*/ }, args => (args.kind !== 'entry-point' && key(args.path) in all ? { path: key(args.path), namespace: 'fixture' } : undefined));
    plugin.onLoad({ filter: /.*/, namespace: 'fixture' }, args => ({ contents: Object.keys(all[args.path]).map(name => `export const ${name}=globalThis[${JSON.stringify(slot)}][${JSON.stringify(args.path)}][${JSON.stringify(name)}];`).join('') }));
  } }] });
  return import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`) as Promise<T>;
}

const CARD: Flashcard = { id: 'w1', bookId: 1, lessonId: 1, front: '好', pinyin: 'hǎo', back: 'good' };
const audio = { audioService: { stop() {}, playCard: async () => {}, preload: async () => {} } };
const appState = { autoPlayAudio: false, autoAdvanceCorrect: false, autoAdvanceWrong: false, pronunciationRate: 1, selectedLessonParts: {}, libraryActiveFolder: 'all' };

function sessionFixture() {
  const recorded: Array<[string, number]> = [];
  const options: Array<Record<string, unknown>> = [];
  const useCardSession = (cards: Flashcard[], _key: string, given: Record<string, unknown>) => {
    options.push(given);
    return { activeCards: cards, currentCard: cards[0], currentIndex: 0, completed: false, moveTo() {}, advanceOrComplete: () => 'completed', progressInfo: {},
      recordAnswer: (card: Flashcard, quality: number) => { recorded.push([card.id, quality]); } };
  };
  return { recorded, options, useCardSession };
}

const deck = { useActivityDataLoader: { useActivityDataLoader: () => ({ cards: [CARD], isLoading: false, error: null }) } };

/** `results` is what the round already answered. */
async function finishTone(ok: boolean, results: Record<string, boolean>) {
  const session = sessionFixture();
  const { useTones } = await loadHook<typeof import('../../src/screens/tones/hooks/useTones')>('src/screens/tones/hooks/useTones.ts', ['idle', results], {
    useCardSession: { useCardSession: session.useCardSession }, audioService: audio,
    useAppStore: { useAppStore: (select: (state: object) => unknown) => select(appState) }, ...deck,
  });
  useTones(1, [1]).finishWord([{ drew: 3, ok: true, line: [] }, { drew: 3, ok, line: [] }]);
  return session;
}

test('a Tones word records its first answer, right or wrong, as an observation only', async () => {
  const right = await finishTone(true, {});
  assert.deepEqual(right.recorded, [['w1', 4]]);
  assert.equal(right.options[0].source, 'tones');
  assert.equal(right.options[0].observeOnly, true);
  assert.deepEqual((await finishTone(false, {})).recorded, [['w1', 2]]);
});

test('drawing a Tones word again in the same round records nothing more', async () => {
  assert.deepEqual((await finishTone(true, { w1: false })).recorded, []);
});

test('a written word is recorded with its source', async () => {
  const session = sessionFixture();
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { innerWidth: 400, innerHeight: 800, addEventListener() {}, removeEventListener() {} } });
  try {
    // activeCharIndex 1 of a one-character word: the last character was just finished.
    const { useWriting } = await loadHook<typeof import('../../src/screens/writing/hooks/useWriting')>('src/screens/writing/hooks/useWriting.ts', [1, 'idle'], {
      useCardSession: { useCardSession: session.useCardSession }, audioService: audio,
      useAppStore: { useAppStore: (select: (state: object) => unknown) => select(appState) }, ...deck,
    });
    useWriting(1, [1], () => {});
  } finally {
    if (original) Object.defineProperty(globalThis, 'window', original); else Reflect.deleteProperty(globalThis, 'window');
  }
  // No strokes reached the hook in this fixture, so nothing earns Easy: writing grades what was done (writingGrade.test.ts).
  assert.deepEqual(session.recorded, [['w1', 4]]);
  assert.equal(session.options[0].source, 'writing');
  assert.equal(session.options[0].missedQuality, 2, "writing's Hard shortens the schedule without re-queueing the word");
  assert.equal(session.options[0].observeOnly, undefined, 'writing keeps scheduling words as it always has');
});

async function openSentences(currentIndex: number): Promise<string[][]> {
  const marked: string[][] = [];
  const sentence = (id: string, partId: number) => ({ kind: 'example' as const, record: { id, bookId: 1, lessonId: 2, partId, traditional: id, pinyin: '', english: '' } });
  const { useSentenceSession } = await loadHook<typeof import('../../src/screens/sentences/hooks/useSentenceSession')>('src/screens/sentences/hooks/useSentenceSession.ts', [], {
    useCardSession: { useCardSession: (cards: Flashcard[]) => ({ activeCards: cards, currentIndex, completed: false, advanceOrComplete() {}, moveTo() {}, practiceCards() {}, recordAnswer: () => assert.fail('Sentences is never recorded as study') }) },
    audioService: audio, sentenceAudio: { playFlowSentence: async () => {}, playSentence: async () => {} },
    useAppStore: { useAppStore: (select: (state: object) => unknown) => select({ ...appState, markSentencesRead: (keys: string[]) => marked.push(keys) }) },
  });
  useSentenceSession([sentence('s1', 1), sentence('s2', 1), sentence('s3', 2)] as never, 'k');
  return marked;
}

test('Sentences remembers its parts only once the last sentence is reached', async () => {
  assert.deepEqual(await openSentences(1), []);
  assert.deepEqual(await openSentences(2), [['1:2:1', '1:2:2']]);
});

const NOW = Date.now();
const dueWord = { cardId: 'w1', interval: 3, repetition: 2, efactor: 2.5, nextReviewDate: NOW - 1000 };
const state = (overrides: Partial<ReviewProgressState> = {}): ReviewProgressState => ({ srsData: {}, learnedCards: [], sessionProgress: createEmptySessionProgress(), ...overrides });
const context = (source: ReviewContext['source'], practiceOnly = false): ReviewContext => ({ id: '11111111-1111-4111-8111-111111111111', sessionId: 's', source, durationMs: 5000, practiceOnly });

test('a Tones answer keeps the streak and nothing else: no due date, learned word or daily-review progress', () => {
  for (const quality of [2, 4] as const) {
    for (const before of [state(), state({ srsData: { w1: dueWord }, learnedCards: ['w1'] })]) {
      const after = applyCardReview(before, 'w1', quality, context('tones', true), { observeOnly: true });
      assert.deepEqual(after.srsData, before.srsData);
      assert.deepEqual(after.learnedCards, before.learnedCards);
      assert.equal(after.reviewEvents?.at(-1)?.scheduled, false);
      assert.equal(computeStreak(after.reviewEvents ?? [], Date.now()).streak, 1);
      assert.deepEqual(dailyReviewGoal(after.reviewEvents ?? []).answers, {});
    }
  }
});

test('recording a written word as study leaves its scheduling exactly as before', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  for (const before of [state(), state({ srsData: { w1: dueWord } }), state({ srsData: { w1: { ...dueWord, nextReviewDate: NOW + 86_400_000 } }, learnedCards: ['w1'] })]) {
    const unrecorded = applyCardReview(before, 'w1', 5);
    const recorded = applyCardReview(before, 'w1', 5, context('writing'));
    assert.deepEqual(recorded.srsData, unrecorded.srsData);
    assert.deepEqual(recorded.learnedCards, unrecorded.learnedCards);
    assert.equal(recorded.reviewEvents?.length, 1);
    assert.deepEqual(dailyReviewGoal(recorded.reviewEvents ?? [], NOW).answers, {});
  }
});
