import React, { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { SAMPLE_BOOKS } from '../../data/books';
import { audioService } from '../../services/audioService';
import type { Flashcard } from '../../data/flashcards';
import { BarRoom, FeedbackBottomBar, PracticeFormatMenu, SessionComplete, useBarCover, useSessionNextStep, type FeedbackWord, type SessionStats } from '../../features/practice';
import { CharacterBreakdownOverlay } from '../../features/character-breakdown';
import { MemoryHookCharacter } from '../../features/character-memory-hooks';
import { usePracticeHeaderRegistration } from '../../hooks/usePracticeHeaderRegistration';
import { ChallengeResult, challengeSelection, shareChallenge, useRaceReporter } from '../../features/social';
import type { QuizTypeId } from '../../utils/vocabulary/quizDirector';
import { CHALLENGE_MAX_MS, CHALLENGE_MAX_WORDS } from '../../../shared/challenge';
import { usePracticeAnswerAutomation } from '../../hooks/usePracticeAnswerAutomation';
import { useReviewTone } from '../../hooks/useReviewTone';
import { useChineseLang } from '../../hooks/useChineseLang';
import { useCompleteDailyReview } from '../../hooks/useDailyReview';
import { useAppStore } from '../../store/useAppStore';
import { isHanziChar } from '../../utils/characters/hanzi';
import { isReportableCard } from '../../utils/vocabulary/activityDataDerivations';
import { ReviewDealIntro } from '../flashcard';
import { QuizWordPop } from './QuizWordPop';
import { fadeOutGhost, landQuizLaunch, riseIn, type QuizHandoff } from './quizShuffle';

export interface QuizModeProps {
  cards: Flashcard[];
  onEnd: () => void;
  onContinue?: () => void;
  /** Back to the type picker, keeping this quiz's place. */
  onChangeQuiz?: () => void;
  continueLabel?: string;
  activeBookId: number;
  sessionKey: string;
  /** The flashcard round before this quiz (Cards done → quiz): Session complete reports the whole session. */
  sessionStats?: SessionStats | null;
  /** A lesson quiz (not a library, review, race or challenge deck): its result can be shared as a challenge link. */
  shareable?: boolean;
  /** Today's daily review: answers count toward the daily goal, and Session complete says so. */
  daily?: boolean;
  /** Logged as daily review: today's review and its extra rounds. */
  logsAsDaily?: boolean;
  /** More words to draw wrong-answer options from; they are never asked (a review can be one or two words). */
  extraCards?: readonly Flashcard[];
}

/** What the shell needs from a quiz mode's session (choices and mixed both provide it). */
interface QuizSession {
  activeCards: Flashcard[];
  currentIndex: number;
  /** Words already done inside the current question (matched pairs): the progress bar moves with each one. */
  inBeatDone?: number;
  currentCard: Flashcard;
  completed: boolean;
  practiceOnly?: boolean;
  handleCheck: () => void;
  answerAudioPlaying?: boolean;
  resumedReview: boolean;
  resetAll: () => void;
  reviewUnlearned: () => void;
  practiceCards: (cards: Flashcard[]) => void;
  missedCards: Flashcard[];
  unlearnedCount: number;
  learnedCount: number;
  isShuffled: boolean;
  toggleShuffle: () => void;
  /** Bumped on shuffle/reset/review: remounts the question UI so its local answer state clears. */
  resetNonce?: number;
}

const getFrontFontSize = (len: number) => {
  if (len === 1) return 'text-7xl sm:text-8xl';
  if (len === 2) return 'text-6xl sm:text-7xl';
  if (len === 3) return 'text-5xl sm:text-6xl';
  if (len === 4) return 'text-4xl sm:text-5xl';
  if (len <= 6) return 'text-3xl sm:text-4xl';
  return 'text-2xl sm:text-3xl';
};

/** The card front as tappable hanzi that open the character breakdown. */
export const QuizHanziPrompt: React.FC<{ front: string; onOpenBreakdown: (index: number) => void; className: string }> = ({
  front, onOpenBreakdown, className,
}) => {
  const size = getFrontFontSize(front.length || 1);
  const chineseLang = useChineseLang();
  return (
    <div data-quiz-word className={`flex w-full flex-wrap items-center justify-center gap-x-1 px-4 ${className}`}>
      {Array.from(front).map((char, i) =>
        isHanziChar(char) ? (
          <MemoryHookCharacter
            key={i}
            char={char}
            onOpen={() => onOpenBreakdown(i)}
            glyphClassName={`${size} leading-tight text-ui-ink text-center`}
            className="px-1.5 py-1"
          />
        ) : (
          <span key={i} lang={chineseLang} className={`${size} font-chinese leading-tight text-ui-ink`}>
            {char}
          </span>
        ),
      )}
    </div>
  );
};

interface QuizShellProps extends Omit<QuizModeProps, 'cards' | 'sessionKey'> {
  session: QuizSession;
  mode: 'quiz-choices' | 'quiz-typing';
  title: string;
  /** Wider column and larger title (choice list). */
  wide?: boolean;
  /** Hold the current question while its recordings prepare; keep review chrome mounted. */
  preparation?: React.ReactNode;
  status: 'idle' | 'correct' | 'wrong';
  correctAnswer: string;
  pinyin?: string;
  /** The answered word shown with feedback so its replay stays visually attached to it. */
  word?: FeedbackWord;
  /** The words a match round mixed up, listed with feedback. */
  missedWords?: FeedbackWord[];
  /** What the learner answered (the picked choice, typed pinyin, built word), sent with a Report this word. */
  answerGiven?: string;
  isCheckDisabled: boolean;
  /** The question needs an explicit Check (build the word): the bar shows it once `isCheckDisabled` clears. */
  onCheck?: () => void;
  /** Title row rises in (first question after the Cards done shuffle). */
  rise?: boolean;
  /** No character breakdown in the feedback bar (a match round covers several words). */
  hideBreakdown?: boolean;
  /** Whether the current question is a tap-to-pair exercise. */
  isMatchPair?: boolean;
  /** Keep the feedback bar up (no auto-advance) while a follow-up is open. */
  holdAutoAdvance?: boolean;
  /** The mode lands the review intro's ghost card on its prompt (choices); otherwise the ghost just fades. */
  landsReviewGhost?: boolean;
  /** A lesson quiz Session complete can share as a challenge link: its quiz types ([] = Mixed). Null: not shareable. */
  challengeTypes?: readonly QuizTypeId[] | null;
  children: (ctx: {
    openBreakdown: (index: number) => void;
    breakdownOpen: boolean;
    /** In a review pass: the intro's ghost card, only for the pass's first question (null otherwise). */
    reviewHandoff: QuizHandoff | null;
    /** True from the first review pass on (the first-pass handoff no longer applies). */
    isReviewPass: boolean;
  }) => React.ReactNode;
}

/** Shared quiz chrome: header registration, completion, title, feedback bar and breakdown overlay. */
export const QuizShell: React.FC<QuizShellProps> = ({
  session, mode, title, wide, preparation, status, correctAnswer, pinyin, word, missedWords, answerGiven, isCheckDisabled, onCheck, rise, hideBreakdown, isMatchPair = false, holdAutoAdvance, landsReviewGhost, children,
  activeBookId, onEnd, onContinue, onChangeQuiz, sessionStats, daily = false, challengeTypes = null,
}) => {
  const [activeBreakdown, setActiveBreakdown] = useState<string | null>(null);
  const [breakdownIndex, setBreakdownIndex] = useState(0);
  const {
    activeCards, currentIndex, currentCard, completed, handleCheck, resumedReview, resetAll, reviewUnlearned, practiceCards, missedCards,
    unlearnedCount, learnedCount, isShuffled, toggleShuffle, answerAudioPlaying = false, resetNonce = 0,
  } = session;
  const nextStep = useSessionNextStep();
  const autoAdvanceCorrect = useAppStore((state) => state.autoAdvanceCorrect);
  const replayAudioAfterAnswer = useAppStore((state) => state.replayAudioAfterAnswer);
  const quizFormat = useAppStore((state) => state.quizFormat);
  const reportOpen = useAppStore((state) => state.reportWordTarget !== null);
  const advance = useCallback((explicit = false) => {
    if (preparation) return;
    // An explicit Continue interrupts audio, including a recording still loading.
    if (explicit) {
      audioService.stop();
    }
    handleCheck();
  }, [handleCheck, preparation]);

  const typingAdvance = mode === 'quiz-typing' && status === 'correct' && !preparation && !activeBreakdown;
  const autoAdvance = typingAdvance || (!preparation && status === 'correct' && autoAdvanceCorrect && !holdAutoAdvance && !replayAudioAfterAnswer && !onCheck);

  useEffect(() => {
    if (typingAdvance) advance();
  }, [advance, typingAdvance]);

  usePracticeAnswerAutomation({
    status,
    onAdvance: () => advance(false),
    advanceWrong: false,
    blocked: Boolean(preparation) || Boolean(activeBreakdown) || Boolean(holdAutoAdvance) || mode === 'quiz-typing' || answerAudioPlaying || reportOpen,
  });
  // Missed words come back together as a review round after the pass (the intro between), until a pass has no misses.
  const [reviewPass, setReviewPass] = useState(0);
  const [introActive, setIntroActive] = useState(false);
  const [dealStarted, setDealStarted] = useState(false);
  /** The first review pass's missed tiles are highlighted: the app turns honey from here. */
  const [introToned, setIntroToned] = useState(false);
  /** Size of the pass that just ended: the header shows that finished pass during the intro. */
  const [finishedPass, setFinishedPass] = useState<Flashcard[]>([]);
  /** The intro handed over (ghost undefined with reduced motion): the review's first question enters. */
  const [entrance, setEntrance] = useState<{ ghost: QuizHandoff | null } | null>(null);
  const firstPassRef = useRef<{ total: number; correct: number; cards: Flashcard[]; missedCards: Flashcard[] } | null>(null);
  /**
   * The first pass as a run: ms from the first question at which word 1, 2, … was done. A challenge link shares it,
   * and a challenge being played compares against it. Only a pass played from its first word is a fair run.
   */
  const runRef = useRef<{ start: number | null; marks: number[]; valid: boolean }>({ start: null, marks: [], valid: false });
  const challengeLink = useAppStore((state) => (state.challengePlaying ? state.challenge : null));
  const signedIn = useAppStore((state) => Boolean(state.currentUser));
  const markRun = useCallback((count: number, final = false) => {
    const run = runRef.current;
    if (run.start === null) return;
    const at = Math.min(CHALLENGE_MAX_MS, Date.now() - run.start);
    while (run.marks.length < count) run.marks.push(at);
    const store = useAppStore.getState();
    if (final && store.challengePlaying && store.challengeDoneMs === null) store.setSocial({ challengeDoneMs: run.marks[run.marks.length - 1] ?? at });
  }, []);
  const isReviewPass = reviewPass > 0 || resumedReview;
  const isDone = completed && (session.practiceOnly || unlearnedCount === 0);
  useCompleteDailyReview(daily, completed && unlearnedCount === 0);

  useEffect(() => {
    if (resumedReview) setReviewPass((pass) => pass || 1);
  }, [resumedReview]);


  useLayoutEffect(() => {
    if (!completed || session.practiceOnly || unlearnedCount === 0) return;
    if (!firstPassRef.current) markRun(activeCards.length, true);
    firstPassRef.current ??= { total: activeCards.length, correct: learnedCount, cards: activeCards, missedCards };
    reviewUnlearned();
    setReviewPass((pass) => pass + 1);
    setFinishedPass(activeCards);
    setIntroToned(false);
    setDealStarted(false);
    setEntrance(null);
    setIntroActive(true);
  }, [activeCards, completed, learnedCount, missedCards, reviewUnlearned, unlearnedCount, session.practiceOnly, markRun]);

  const restart = useCallback(() => {
    firstPassRef.current = null;
    runRef.current = { start: null, marks: [], valid: false };
    if (useAppStore.getState().challengePlaying) useAppStore.getState().setSocial({ challengeStartedAt: null, challengeDoneMs: null });
    finishedAtRef.current = null;
    startedAtRef.current = Date.now();
    setReviewPass(0);
    setIntroActive(false);
    setEntrance(null);
    resetAll();
  }, [resetAll]);

  useReviewTone(isReviewPass && !isDone && !(introActive && reviewPass === 1 && !introToned));
  // A race participant is only finished after every missed word has been corrected in review.
  const firstPassOver = isReviewPass || isDone;
  useRaceReporter(currentIndex + (session.inBeatDone ?? 0), firstPassRef.current?.total ?? activeCards.length, firstPassRef.current?.correct ?? learnedCount, firstPassOver, isDone);

  const shownIndex = currentIndex + (session.inBeatDone ?? 0);
  const progress = useMemo(
    () => (isReviewPass && introActive && !dealStarted && finishedPass.length > 0
      ? { displayIndex: finishedPass.length - 1, totalCount: finishedPass.length, cleanupPhase: null }
      : isReviewPass && !isDone
      ? { displayIndex: shownIndex, totalCount: activeCards.length, cleanupPhase: { currentIndex: shownIndex, totalCount: activeCards.length } }
      : { displayIndex: Math.min(shownIndex, Math.max(0, activeCards.length - 1)), totalCount: activeCards.length, cleanupPhase: null }),
    [activeCards.length, shownIndex, dealStarted, finishedPass.length, introActive, isDone, isReviewPass],
  );
  usePracticeHeaderRegistration({
    currentIndex: progress.displayIndex,
    totalCount: progress.totalCount,
    showLightbulb: false,
    cleanupPhase: progress.cleanupPhase,
    // The deck is fixed while the review intro plays.
    onShuffleClick: () => { if (!introActive) toggleShuffle(); },
    onRestartClick: restart,
    onChangeQuizClick: onChangeQuiz,
    isShuffled,
  });

  // Session complete reports the whole session: from the first flashcard when this quiz follows one.
  const startedAtRef = useRef(Date.now());
  const finishedAtRef = useRef<number | null>(null);
  const titleRef = useRef<HTMLDivElement>(null);
  const questionRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  // An answer that moves on by itself skips the bar, so its question stays where it is.
  const showsResult = status !== 'idle' && !autoAdvance;
  const barRef = useBarCover(scrollerRef, showsResult);
  const risenFor = useRef<unknown>(null);
  const hasCard = Boolean(currentCard);
  // The run's clock starts when the first question is on screen (after its recordings are ready).
  // resetNonce: a restart on the first question changes nothing else, and must start a new clock.
  useEffect(() => {
    if (preparation || !hasCard || introActive || completed || runRef.current.start !== null) return;
    runRef.current = { start: Date.now(), marks: [], valid: currentIndex === 0 && !isReviewPass };
    const store = useAppStore.getState();
    if (store.challengePlaying && store.challengeStartedAt === null) store.setSocial({ challengeStartedAt: runRef.current.start });
  }, [preparation, hasCard, introActive, completed, currentIndex, isReviewPass, resetNonce]);
  useEffect(() => {
    // Once the pass is complete the count can drop back (a finished match round): the run is already whole.
    if (completed || isReviewPass || introActive || runRef.current.start === null) return;
    // Words are done one at a time (a match counts each pair); a jump or a step back (a resumed or shuffled
    // deck) means this pass is not one fair run.
    const step = shownIndex - runRef.current.marks.length;
    if (step < 0 || step > 1) runRef.current.valid = false;
    markRun(shownIndex);
  }, [shownIndex, completed, isReviewPass, introActive, markRun]);
  useLayoutEffect(() => {
    // A pass with no misses ends here; one with misses already ended when its review began.
    if (isDone && !firstPassRef.current) markRun(activeCards.length, true);
  }, [isDone, activeCards.length, markRun]);
  const showContent = !introActive || Boolean(entrance);
  // Mixed rounds can reorder their beats: the actual first question leads the sheet.
  const reviewIntroCards = useMemo(() => introActive && currentCard
    ? [currentCard, ...activeCards.filter((card) => card.id !== currentCard.id)]
    : activeCards, [activeCards, currentCard, introActive]);
  // Every question starts at its top, however far the one before it was scrolled.
  useLayoutEffect(() => { scrollerRef.current?.scrollTo({ top: 0 }); }, [currentIndex, resetNonce, reviewPass]);
  const riseKey = entrance ?? (rise ? 'first' : null);
  useLayoutEffect(() => {
    if (preparation || !riseKey || risenFor.current === riseKey || !titleRef.current) return;
    risenFor.current = riseKey;
    if (entrance && !landsReviewGhost && questionRef.current) {
      riseIn(questionRef.current, 220, 8, 260);
      return;
    }
    if (riseKey === 'first' && questionRef.current && landQuizLaunch(questionRef.current)) return;
    riseIn(titleRef.current, entrance ? 240 : 120, entrance ? 8 : 12, entrance ? 220 : 480);
  }, [riseKey, hasCard, showContent, entrance, landsReviewGhost, preparation]);

  // The intro's ghost card is landed on the review's first question; modes without a landing fade it.
  const reviewHandoff = !preparation && landsReviewGhost && currentIndex === 0 ? entrance?.ghost ?? null : null;
  useEffect(() => {
    if (entrance?.ghost && !landsReviewGhost) fadeOutGhost(entrance.ghost.ghost);
  }, [entrance, landsReviewGhost]);
  useEffect(() => {
    if (preparation && entrance?.ghost) {
      entrance.ghost.ghost.remove();
      setEntrance({ ghost: null });
    }
  }, [preparation, entrance]);
  const entranceRef = useRef(entrance);
  entranceRef.current = entrance;
  useEffect(() => () => { entranceRef.current?.ghost?.ghost.remove(); }, []);

  const activeBook = SAMPLE_BOOKS.find((b) => b.id === activeBookId) || SAMPLE_BOOKS[0];
  const openBreakdown = (index: number) => {
    setBreakdownIndex(index);
    setActiveBreakdown(currentCard.front);
  };

  if (isDone) {
    finishedAtRef.current ??= Date.now();
    // Quiz % is the first pass's: a review round doesn't change it.
    const first = firstPassRef.current ?? { total: learnedCount, correct: learnedCount, cards: activeCards, missedCards: [] };
    const trickyIds = new Set(sessionStats?.trickyCardIds ?? []);
    const tricky = Array.from(new Map([...first.missedCards, ...first.cards.filter(card => trickyIds.has(card.id))].map(card => [card.id, card])).values());
    const words = sessionStats?.words ?? Array.from(new Set(first.cards.map((card) => card.front)));
    const run = runRef.current;
    // A pass with no misses ends on this render: its last words are done when the session finished.
    if (run.start !== null) while (run.marks.length < first.total) run.marks.push(Math.min(CHALLENGE_MAX_MS, finishedAtRef.current - run.start));
    const fullRun = run.valid && run.marks.length === first.total && first.total <= CHALLENGE_MAX_WORDS;
    if (challengeLink && !session.practiceOnly) {
      return (
        <ChallengeResult
          link={challengeLink}
          me={{ correct: first.correct, total: first.total, ms: run.marks[run.marks.length - 1] ?? 0 }}
          onContinue={onContinue ?? onEnd}
          onTryAgain={restart}
          onReviewMissed={tricky.length > 0 ? () => practiceCards(tricky) : undefined}
          missedCount={tricky.length}
        />
      );
    }
    const selection = challengeTypes && signedIn && !challengeLink && !session.practiceOnly && fullRun ? challengeSelection(first.cards, challengeTypes) : null;
    return (
      <SessionComplete
        words={words}
        headline={session.practiceOnly ? 'Practice complete' : daily ? 'Today’s review complete' : undefined}
        // A review reopened later has no first pass to report: its words alone would read as a perfect quiz.
        pct={!firstPassRef.current && resumedReview ? null : Math.round((first.correct / Math.max(1, first.total)) * 100)}
        pctLabel="Quiz"
        seconds={Math.max(1, Math.round((finishedAtRef.current - (sessionStats?.startedAt ?? startedAtRef.current)) / 1000))}
        onContinue={onContinue ?? onEnd}
        onReviewMissed={tricky.length > 0 ? () => practiceCards(tricky) : undefined}
        missedCards={tricky}
        hardOnly={first.missedCards.length === 0}
        nextStep={nextStep}
        onChallenge={selection ? () => void shareChallenge({ selection, correct: first.correct, total: first.total, run: [...run.marks] }) : undefined}
        celebrateStreak
      />
    );
  }

  // Pairs and typing have a choice of their own (what stands on the left, what is shown); so does the classic quiz.
  const hasFormatMenu = isMatchPair || !(mode === 'quiz-choices' && quizFormat === 'mixed');

  // `completed` with misses is one transient render: the review starts in the effect above.
  if (completed || (!currentCard && !introActive && !preparation)) return null;

  return (
    <div className="relative flex-1 flex flex-col bg-transparent overflow-hidden text-ui-ink font-sans pt-[72px]">
      {preparation && showContent ? preparation : <div ref={scrollerRef} className={`flex min-h-0 flex-1 flex-col ${wide ? 'max-w-xl md:max-w-[640px]' : 'max-w-lg'} mx-auto w-full px-4 sm:px-6 overscroll-none overflow-y-auto`}>
        {/* One exercise group: instruction aligned with the card, then the answers. */}
        {showContent && currentCard && (
          <div ref={questionRef} className="my-auto flex w-full shrink-0 flex-col items-center gap-4 pt-1 tall:gap-5 tall:pt-4">
            <div ref={titleRef} className={`relative flex w-full items-center justify-center ${isMatchPair ? 'max-w-md' : ''} ${hasFormatMenu ? 'px-10' : ''}`}>
              <h2 className="text-balance text-center text-2xl font-black leading-tight text-ui-ink-strong md:text-3xl">{title}</h2>
              {hasFormatMenu && <PracticeFormatMenu mode={mode} isMatchPair={isMatchPair} className="absolute right-0 top-1/2 -translate-y-1/2" />}
            </div>

            <Fragment key={`${currentIndex}:${currentCard.id}:${resetNonce}`}>
              {children({ openBreakdown, breakdownOpen: Boolean(activeBreakdown), reviewHandoff, isReviewPass })}
            </Fragment>
          </div>
        )}
        <BarRoom isBarUp={showsResult || Boolean(onCheck && !isCheckDisabled)} />
      </div>}

      {introActive && (
        <div className="absolute inset-x-0 bottom-0 top-[72px] z-30">
          <ReviewDealIntro
            key={reviewPass}
            landing="ghost"
            cards={reviewIntroCards}
            passCards={finishedPass}
            pass={reviewPass}
            onHighlight={() => setIntroToned(true)}
            onDealStart={() => setDealStarted(true)}
            onHandoff={(ghost) => setEntrance({ ghost: ghost ?? null })}
            onDone={() => setIntroActive(false)}
          />
        </div>
      )}

      <QuizWordPop
        word={autoAdvance ? word ?? null : null}
        nonce={`${reviewPass}:${currentIndex}:${resetNonce}`}
        clear={(status !== 'idle' && !autoAdvance) || Boolean(onCheck && !isCheckDisabled)}
      />

      {!preparation && <FeedbackBottomBar
        barRef={barRef}
        status={status}
        correctAnswer={correctAnswer}
        pinyin={pinyin}
        word={word}
        words={missedWords}
        onContinue={() => advance(true)}
        onCheck={onCheck}
        showCheck={Boolean(onCheck)}
        isCheckDisabled={isCheckDisabled}
        hideWhenAutoAdvance={autoAdvance}
        showContinueOnWrong
        keyboardShortcutDisabled={Boolean(activeBreakdown) || reportOpen}
        onBreakdown={hideBreakdown ? undefined : () => openBreakdown(0)}
        onReport={word && currentCard && status !== 'idle' && isReportableCard(currentCard) ? () => useAppStore.getState().setReportWordTarget({
          card: { id: currentCard.id, bookId: currentCard.bookId, lessonId: currentCard.lessonId, partId: currentCard.partId, front: currentCard.front, pinyin: currentCard.pinyin, back: currentCard.back },
          where: 'quiz',
          question: title,
          correct: status === 'correct',
          given: answerGiven,
        }) : undefined}
        activeBook={activeBook}
      />}

      <CharacterBreakdownOverlay
        activeBreakdown={activeBreakdown}
        initialCharIndex={breakdownIndex}
        onClose={() => setActiveBreakdown(null)}
        activeBook={activeBook}
      />
    </div>
  );
};
