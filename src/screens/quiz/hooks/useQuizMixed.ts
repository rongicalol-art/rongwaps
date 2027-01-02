import { useQuizAnswerAudio } from './useQuizAnswerAudio';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Flashcard } from '../../../data/flashcards';
import { audioService } from '../../../services/audioService';
import { useAppStore, type MatchPairType } from '../../../store/useAppStore';
import { useCardSession } from '../../../hooks/useCardSession';
import { useAudioSessionLifecycle } from '../../../hooks/useSessionAudio';
import { quizSnapshotKey } from '../../../utils/srs/resumeState';
import { roundStrengths, type SavedRoundStrength, type WordStrength } from '../../../utils/srs/wordStrength';
import { checkpointForUser } from '../../../utils/sync/cloudSyncQueue';
import { parseMeasureWord, wordsForQuizTypes, type QuizBeat, type QuizTypeId } from '../../../utils/vocabulary/quizDirector';
import { useQuizPlan } from './useQuizPlan';
import type { QuizReviewOptions } from './useQuiz';

type BeatStatus = 'idle' | 'correct' | 'wrong';
export type FollowUpState = 'closed' | 'open' | 'done';

interface RoundSnapshot extends SavedRoundStrength {
  nonce: string;
}

/** The round's seed, frozen at its start so a reload resumes the same plan. */
function readSnapshot(sessionKey: string): RoundSnapshot {
  try {
    const saved = JSON.parse(window.localStorage.getItem(quizSnapshotKey(sessionKey)) ?? 'null') as RoundSnapshot | null;
    if (saved?.nonce) return saved;
  } catch { /* storage unavailable: the plan just isn't resumable */ }
  const fresh: RoundSnapshot = { nonce: Math.random().toString(36).slice(2, 10) };
  try { window.localStorage.setItem(quizSnapshotKey(sessionKey), JSON.stringify(fresh)); } catch { /* ignore */ }
  return fresh;
}

/**
 * The round's word strengths, kept with its seed. Undefined plans the round without strength: this learner's
 * progress isn't on the device yet (no first pull for the account), or the strengths can't be saved, since a reload
 * would then re-plan from changed progress.
 */
function strengthsFor(sessionKey: string, snapshot: RoundSnapshot, cards: readonly Flashcard[]): Record<string, WordStrength> | undefined {
  const { srsData, reviewEvents, currentUser, syncCheckpoint } = useAppStore.getState();
  const ready = useAppStore.persist.hasHydrated() && (!currentUser || checkpointForUser(syncCheckpoint, currentUser.id) !== null);
  const { strength, next } = roundStrengths(snapshot, cards.map((card) => card.id),
    { owner: currentUser?.id ?? null, ready, srsData, events: reviewEvents });
  if (!next) return strength;
  try {
    window.localStorage.setItem(quizSnapshotKey(sessionKey), JSON.stringify({ ...snapshot, ...next }));
  } catch { return undefined; }
  Object.assign(snapshot, next);
  return strength;
}

function clearSnapshot(sessionKey: string) {
  try { window.localStorage.removeItem(quizSnapshotKey(sessionKey)); } catch { /* ignore */ }
}

/**
 * Mixed vocab quiz: the director plans one beat per question (a beat may cover 3-5 words).
 * `useCardSession` still counts words, so a beat's words advance together.
 */
/** `seed` (a quiz race) replaces the per-device round seed, so every player gets the same plan. */
export function useQuizMixed(cards: Flashcard[], sessionKey: string, types?: readonly QuizTypeId[], seed?: string, review: QuizReviewOptions = {}) {
  const matchPairType = useAppStore((state) => state.matchPairType);

  const [status, setStatus] = useState<BeatStatus>('idle');
  const { answerAudioPlaying, playWord, stopAnswerAudio } = useQuizAnswerAudio();
  const [missedPairs, setMissedPairs] = useState<Flashcard[]>([]);
  const [followUp, setFollowUp] = useState<FollowUpState>('closed');
  const [inBeatDone, setInBeatDone] = useState(0);
  const [pass, setPass] = useState(0);
  const measureUsed = useRef(false);
  const matchRef = useRef<{ done: Set<string>; missed: Flashcard[] }>({ done: new Set(), missed: [] });
  const snapshotRef = useRef<{ key: string; value: RoundSnapshot } | null>(null);
  /** The Match Pairs setting is read when a round's plan is built, so toggling it mid-round never re-plans the beats under the learner. */
  const planConfigRef = useRef<{ key: string; matchPairType: MatchPairType } | null>(null);

  const resetBeat = useCallback(() => {
    stopAnswerAudio();
    setStatus('idle');
    setMissedPairs([]);
    setFollowUp('closed');
    setInBeatDone(0);
    matchRef.current = { done: new Set(), missed: [] };
  }, [stopAnswerAudio]);

  const orderedCards = useMemo(() => seed ? [...cards].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0) : cards, [cards, seed]);
  const typesKey = types?.join(',') ?? '';
  // Picked types keep only the words that fit them (a one-character word has no Build the word).
  // eslint-disable-next-line react-hooks/exhaustive-deps -- types is keyed by typesKey
  const quizCards = useMemo(() => wordsForQuizTypes(orderedCards, types ?? []), [orderedCards, typesKey]);
  const session = useCardSession(quizCards, sessionKey, {
    requeueMissed: false, daily: review.daily, source: review.logsAsDaily ? 'daily' : undefined,
    onSessionReset: () => {
      resetBeat();
      setPass(0);
      measureUsed.current = false;
      snapshotRef.current = null;
    },
    onAnswerStateReset: resetBeat,
  });
  const { activeCards, currentIndex, completed } = session;

  useAudioSessionLifecycle(completed);

  const isReviewPass = pass > 0 || session.resumedReview;
  const idsKey = activeCards.map((card) => card.id).join(',');
  if (snapshotRef.current?.key !== sessionKey) snapshotRef.current = { key: sessionKey, value: seed ? { nonce: seed } : readSnapshot(sessionKey) };
  const planKey = `${sessionKey}|${idsKey}|${pass}|${isReviewPass}|${typesKey}|${session.resetNonce}`;
  if (planConfigRef.current?.key !== planKey) planConfigRef.current = { key: planKey, matchPairType };
  // Only the learner's own Mixed quiz leans on strength: a race or challenge link (seed) shares one plan between players,
  // and picked types keep every format equally likely.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the round key freezes the plan's inputs
  const strength = useMemo(() => seed || typesKey ? undefined : strengthsFor(sessionKey, snapshotRef.current!.value, activeCards), [planKey]);
  // A review reopened later counts its passes from 0 again: every review pass shares one order, so the saved place still fits.
  const round = seed ? pass : Number(isReviewPass);
  const planning = useQuizPlan(activeCards, {
    seed: `${sessionKey}|${snapshotRef.current.value.nonce}|${round}`,
    reviewPass: isReviewPass, extraCards: review.extraCards?.length ? [...orderedCards, ...review.extraCards] : orderedCards, confusions: seed ? {} : useAppStore.getState().wordConfusions,
    types, matchPairType: seed ? 'mixed' : planConfigRef.current.matchPairType, strength, shared: Boolean(seed),
  }, planKey, !completed);
  const { beats } = planning;

  const starts = useMemo(() => {
    let at = 0;
    return beats.map((beat) => {
      const start = at;
      at += beat.cards.length;
      return start;
    });
  }, [beats]);
  const beatIndex = Math.max(0, starts.findIndex((start, i) => currentIndex >= start && currentIndex < start + beats[i].cards.length));
  const beat: QuizBeat | undefined = beats[beatIndex];
  const audioBeats = useMemo(
    () => beats.slice(beatIndex, beatIndex + (seed ? 5 : 2)).filter((question) => question.format !== 'type-pinyin'),
    [beats, beatIndex, seed],
  );
  // Typed like useCardSession's card (undefined only before the deck loads; the shell renders nothing then).
  const currentCard = beat?.cards[0] as Flashcard;
  const beatEnd = beat ? starts[beatIndex] + beat.cards.length : 0;

  /** One question, one word: records once and shows the feedback bar. A wrong pick is remembered as a mix-up. */
  const resolveSingle = useCallback((correct: boolean, confusedWithId?: string) => {
    if (!beat || beat.cards.length !== 1 || !session.beginGrading()) return;
    const card = beat.cards[0];
    setStatus(correct ? 'correct' : 'wrong');
    if (!correct && confusedWithId) useAppStore.getState().recordConfusion(card.id, confusedWithId);
    if (beat.format === 'type-pinyin' && correct) {
      // Overlap keeps the pronunciation audible as the next question opens.
      void audioService.playCard(card, useAppStore.getState().pronunciationRate, { overlap: true });
    } else {
      playWord(card);
    }
    session.recordAnswer(card, correct ? 4 : 2);
    if (correct && beat.format === 'pick-meaning' && !isReviewPass && !measureUsed.current && parseMeasureWord(card.back)) {
      measureUsed.current = true;
      setFollowUp('open');
    }
  }, [beat, isReviewPass, playWord, session]);

  /**
   * Pairs of this question that already have their answer: after closing the app halfway through, they come back
   * matched instead of being asked, and counted, again. A daily review with every word answered starts over instead.
   */
  const { sessionResults } = session;
  const pairsDone = useMemo(() => (
    beat && beat.cards.length > 1 && !(review.daily && activeCards.every((card) => card.id in sessionResults))
      ? beat.cards.filter((card) => card.id in sessionResults)
      : []
  ), [activeCards, beat, review.daily, sessionResults]);

  const finishMatch = useCallback(() => {
    const { missed } = matchRef.current;
    setMissedPairs(missed);
    setStatus(missed.length === 0 ? 'correct' : 'wrong');
  }, []);

  useEffect(() => {
    // Also after a deck change mid-question planned the round again: the pairs noted before belong to the old question.
    if (!beat || completed || status !== 'idle' || pairsDone.every((card) => matchRef.current.done.has(card.id))) return;
    matchRef.current = { done: new Set(pairsDone.map((card) => card.id)), missed: pairsDone.filter((card) => sessionResults[card.id] <= 2) };
    setInBeatDone(pairsDone.length);
    if (pairsDone.length === beat.cards.length) finishMatch();
  }, [beat, completed, finishMatch, pairsDone, sessionResults, status]);

  /** A match pair resolved: the word is recorded now, the beat ends when every pair is matched. */
  const resolvePair = useCallback((card: Flashcard, firstTry: boolean) => {
    if (!beat) return;
    const match = matchRef.current;
    if (match.done.has(card.id)) return;
    match.done.add(card.id);
    // Each matched pair moves the bar; Continue's advance lands on the same count.
    const matched = beat.cards.filter(({ id }) => match.done.has(id)).length;
    setInBeatDone(matched);
    // PairMatch plays the word when its left tile is selected. Replaying it here
    // interrupts the clip that is already playing when the right tile matches.
    if (!firstTry) match.missed.push(card);
    session.recordAnswer(card, firstTry ? 4 : 2);
    if (matched === beat.cards.length) finishMatch();
  }, [beat, finishMatch, session]);

  /** A wrong match pair: the two words were mixed up. */
  const resolveMismatch = useCallback((cardId: string, otherId: string) => {
    useAppStore.getState().recordConfusion(cardId, otherId);
  }, []);

  const handleCheck = useCallback(() => {
    if (status === 'idle' || !beat) return;
    const steps = Math.max(1, beatEnd - session.currentIndex);
    resetBeat();
    session.clearGrading();
    for (let i = 0; i < steps; i += 1) session.advanceOrComplete();
  }, [beat, beatEnd, resetBeat, session, status]);

  const resetAll = useCallback(() => {
    clearSnapshot(sessionKey);
    snapshotRef.current = null;
    measureUsed.current = false;
    setPass(0);
    session.resetAll();
  }, [session, sessionKey]);

  const reviewUnlearned = useCallback(() => {
    setPass((value) => value + 1);
    session.reviewUnlearned();
  }, [session]);

  const toggleShuffle = session.toggleShuffle;
  const finished = completed && session.unlearnedCount === 0;
  useEffect(() => {
    if (finished) clearSnapshot(sessionKey);
  }, [finished, sessionKey]);

  return {
    activeCards,
    currentIndex,
    inBeatDone,
    currentCard,
    beat,
    planning,
    audioBeats,
    audioPreparationKey: planKey,
    beatKey: beat ? `${beatIndex}:${pass}` : '',
    isReviewPass,
    status,
    answerAudioPlaying,
    missedPairs,
    pairsDone,
    followUp,
    closeFollowUp: useCallback(() => setFollowUp('done'), []),
    resolveSingle,
    resolvePair,
    resolveMismatch,
    handleCheck,
    completed,
    resumedReview: session.resumedReview,
    resetAll,
    practiceCards: session.practiceCards,
    missedCards: activeCards.filter((card) => session.sessionResults[card.id] === 1 || session.sessionResults[card.id] === 2),
    reviewUnlearned,
    unlearnedCount: session.unlearnedCount,
    learnedCount: session.learnedCount,
    isShuffled: session.isShuffled,
    toggleShuffle,
    resetNonce: session.resetNonce,
  };
}
