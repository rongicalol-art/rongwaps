import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useAppStore } from '../../../store/useAppStore';
import { audioService } from '../../../services/audioService';
import { useActivityDataLoader } from '../../../hooks/useActivityDataLoader';
import { getDeckIdentityKey } from '../../../utils/lesson/lessonPartSelection';
import { useCardSession } from '../../../hooks/useCardSession';
import type { WritingStroke } from '../HanziCanvas';
import { emptyWritingAttempt, gradeWriting } from '../writingGrade';

/**
 * Manages the character-writing quiz session.
 *
 * Users trace each character of a vocabulary word on a canvas, one at a time.
 * When all characters in a word are completed, the card is recorded once as study
 * (streak, history, schedule) with the grade `gradeWriting` gives for what the learner did:
 * strokes traced over the outline, the stroke order watched, and stroke mistakes.
 *
 * The hook handles:
 *   - Character-by-character progression with auto-advance
 *   - Canvas sizing that responds to window resize
 *   - Audio playback on each new card
 *   - Session progress persistence (resume where you left off)
 *   - Retry (reset current card) and navigation between cards
 */
export function useWriting(activeBookId: number, selectedLessons: number[], onClose: () => void, isLibraryDeck: boolean = false, isReviewDeck: boolean = false) {
  const libraryActiveFolder = useAppStore((state) => state.libraryActiveFolder);
  const selectedLessonParts = useAppStore((state) => state.selectedLessonParts);
  const pronunciationRate = useAppStore((state) => state.pronunciationRate);
  const autoPlayAudio = useAppStore((state) => state.autoPlayAudio);
  const sessionKey = getDeckIdentityKey({
    activeBookId,
    selectedLessons,
    selectedLessonParts,
    libraryActiveFolder,
    isReviewDeck,
    isLibraryDeck,
  });

  const { cards: loadedCards, isLoading, error: loadError } = useActivityDataLoader(activeBookId, selectedLessons, isReviewDeck, isLibraryDeck);

  const [activeCharIndex, setActiveCharIndex] = useState(0);
  const [status, setStatus] = useState<'idle' | 'correct'>('idle');
  const [completedChars, setCompletedChars] = useState<Set<number>>(new Set());
  const [canvasSize, setCanvasSize] = useState(280);
  const [showOutline, setShowOutline] = useState(true);
  const [resetCounter, setResetCounter] = useState(0);
  const charCompletionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** What the learner did on this word so far; `strokesByChar` holds each character's stroke count. */
  const attemptRef = useRef(emptyWritingAttempt());
  const strokesByCharRef = useRef<number[]>([]);
  /** The card already graded on this visit: writing it again (Retry) is practice, not another answer. */
  const gradedCardIdRef = useRef<string | null>(null);
  const showOutlineRef = useRef(showOutline);
  showOutlineRef.current = showOutline;

  const resetAttempt = useCallback(() => {
    attemptRef.current = emptyWritingAttempt();
    strokesByCharRef.current = [];
    gradedCardIdRef.current = null;
  }, []);

  const clearCharCompletionTimer = useCallback(() => {
    if (charCompletionTimerRef.current !== null) {
      clearTimeout(charCompletionTimerRef.current);
      charCompletionTimerRef.current = null;
    }
  }, []);

  const resetCharState = useCallback(() => {
    clearCharCompletionTimer();
    resetAttempt();
    setActiveCharIndex(0);
    setCompletedChars(new Set());
    setStatus('idle');
    setResetCounter((counter) => counter + 1);
  }, [clearCharCompletionTimer, resetAttempt]);

  const session = useCardSession(loadedCards, sessionKey, {
    onSessionReset: () => {
      clearCharCompletionTimer();
      audioService.stop();
      resetCharState();
    },
    onAnswerStateReset: resetCharState,
    source: 'writing',
    // Writing never fails a word (the canvas walks the learner to the end), so its Hard
    // only shortens the schedule: the word isn't re-queued or marked missed on screen.
    missedQuality: 2,
  });
  const { activeCards: cards, currentIndex, currentCard, completed, recordAnswer } = session;
  const screenState: 'playing' | 'complete' = completed ? 'complete' : 'playing';

  useEffect(() => {
    const updateSize = () => {
      const maxWidth = window.innerWidth - 64;
      const maxHeight = window.innerHeight - 380;
      setCanvasSize(Math.max(200, Math.min(maxWidth, maxHeight, 340)));
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  const playlist = useMemo(() => cards, [cards]);
  const chars: string[] = currentCard ? Array.from(currentCard.front) : [];

  useEffect(() => {
    clearCharCompletionTimer();
    return clearCharCompletionTimer;
  }, [clearCharCompletionTimer, currentCard?.id, screenState]);

  // A new card (or coming back to one) starts a fresh attempt.
  useEffect(resetAttempt, [resetAttempt, currentCard?.id]);

  // Audio rings out across card changes; stop only on exit or completion.
  useEffect(() => () => audioService.stop(), [screenState]);

  const toggleShuffle = useCallback(() => {
    session.toggleShuffle();
  }, [session]);

  // Play audio when the card changes
  useEffect(() => {
    if (autoPlayAudio && currentCard && currentIndex >= 0) {
      audioService.playCard(currentCard, pronunciationRate, { overlap: true });
    }
  }, [autoPlayAudio, currentIndex, currentCard, pronunciationRate]);

  const handlePrev = useCallback(() => {
    if (currentIndex > 0) {
      clearCharCompletionTimer();
      session.moveTo(currentIndex - 1);
      setActiveCharIndex(0);
      setCompletedChars(new Set());
      setStatus('idle');
      setResetCounter(0);
    }
  }, [clearCharCompletionTimer, currentIndex, session]);

  const handleNext = useCallback(() => {
    clearCharCompletionTimer();
    const outcome = session.advanceOrComplete();
    if (outcome === 'advanced') {
      setActiveCharIndex(0);
      setCompletedChars(new Set());
      setStatus('idle');
      setResetCounter(0);
    }
  }, [clearCharCompletionTimer, session]);

  // When the last character is completed, auto-advance after a short delay
  // so the user sees the "correct" feedback before moving on.
  useEffect(() => {
    if (activeCharIndex >= chars.length && chars.length > 0) {
      if (status !== 'correct') {
        setStatus('correct');
        if (currentCard && gradedCardIdRef.current !== currentCard.id) {
          gradedCardIdRef.current = currentCard.id;
          const strokes = strokesByCharRef.current.reduce((sum, count) => sum + count, 0);
          recordAnswer(currentCard, gradeWriting({ ...attemptRef.current, strokes }));
        }
      }
    }
  }, [activeCharIndex, chars.length, currentCard, recordAnswer, status]);

  const handleStroke = useCallback((stroke: WritingStroke) => {
    if (currentCard && gradedCardIdRef.current === currentCard.id) return;
    const attempt = attemptRef.current;
    strokesByCharRef.current[activeCharIndex] = stroke.strokeCount;
    if (stroke.mistake) attempt.mistakes += 1;
    if (showOutlineRef.current) attempt.traced = true;
  }, [activeCharIndex, currentCard]);

  const handleCharComplete = useCallback((index: number) => {
    clearCharCompletionTimer();
    setCompletedChars(prev => {
      const next = new Set(prev);
      next.add(index);
      return next;
    });

    // Wait 600ms so the user sees the character turn green before
    // the next character becomes active. This gives a smooth,
    // satisfying "chain" feeling as you write each character.
    charCompletionTimerRef.current = setTimeout(() => {
      charCompletionTimerRef.current = null;
      setActiveCharIndex(prev => {
        if (prev === index) return prev + 1;
        return prev;
      });
    }, 600);
  }, [clearCharCompletionTimer]);

  const handleRetry = useCallback(() => {
    clearCharCompletionTimer();
    setActiveCharIndex(0);
    setCompletedChars(new Set());
    setStatus('idle');
    setResetCounter(c => c + 1);
  }, [clearCharCompletionTimer]);

  const restartCurrentChar = useCallback(() => {
    clearCharCompletionTimer();
    setCompletedChars(prev => {
      const next = new Set(prev);
      next.delete(activeCharIndex);
      return next;
    });
    setStatus('idle');
    setResetCounter(c => c + 1);
  }, [activeCharIndex, clearCharCompletionTimer]);

  const handlePrevChar = useCallback(() => {
    if (activeCharIndex <= 0) return;
    clearCharCompletionTimer();
    const prevIndex = activeCharIndex - 1;
    setCompletedChars(prev => {
      const next = new Set(prev);
      next.delete(prevIndex);
      next.delete(activeCharIndex);
      return next;
    });
    setActiveCharIndex(prevIndex);
    setStatus('idle');
    setResetCounter(c => c + 1);
  }, [activeCharIndex, clearCharCompletionTimer]);

  const jumpToChar = useCallback((targetIndex: number) => {
    if (targetIndex >= activeCharIndex || targetIndex < 0) return;
    clearCharCompletionTimer();
    setCompletedChars(prev => {
      const next = new Set(prev);
      for (let i = targetIndex; i <= activeCharIndex; i++) {
        next.delete(i);
      }
      return next;
    });
    setActiveCharIndex(targetIndex);
    setStatus('idle');
    setResetCounter(c => c + 1);
  }, [activeCharIndex, clearCharCompletionTimer]);

  const [animateStrokesSignal, setAnimateStrokesSignal] = useState(0);
  const [isAnimatingStrokes, setIsAnimatingStrokes] = useState(false);

  // Watching the stroke order (asked for, or replayed) is being shown the word.
  useEffect(() => {
    if (isAnimatingStrokes && gradedCardIdRef.current !== currentCard?.id) attemptRef.current.shown = true;
  }, [currentCard?.id, isAnimatingStrokes]);

  const triggerAnimateStrokes = useCallback(() => {
    if (isAnimatingStrokes) return;
    setAnimateStrokesSignal(c => c + 1);
  }, [isAnimatingStrokes]);

  const toggleOutline = useCallback(() => {
    setShowOutline(prev => !prev);
  }, []);

  const restartRound = useCallback(() => {
    session.resetAll();
  }, [session]);

  return {
    screenState,
    playlist,
    currentCard,
    chars,
    currentIndex,
    activeCharIndex,
    status,
    completedChars,
    canvasSize,
    showOutline,
    setShowOutline,
    toggleOutline,
    resetCounter,
    setResetCounter,
    handlePrev,
    handleNext,
    handleCharComplete,
    handleStroke,
    isLoading,
    loadError,
    handleRetry,
    restartCurrentChar,
    handlePrevChar,
    jumpToChar,
    animateStrokesSignal,
    isAnimatingStrokes,
    setIsAnimatingStrokes,
    triggerAnimateStrokes,
    restartRound,
    isShuffled: session.isShuffled,
    toggleShuffle,
    progressInfo: session.progressInfo,
  };
}
