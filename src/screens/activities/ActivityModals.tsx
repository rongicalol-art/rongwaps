import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ActionButton, ActivityModalWrapper, AppIcon, type AppIconName, EmptyState, LoadingScreen } from '../../lib/widgets';
import { peekQuizTypes, stashQuizTypes } from '../../utils/srs/resumeState';
import { useAppStore, selectIsActivityOverlayOpen } from '../../store/useAppStore';
import { cn } from '../../utils/cn';
import { useActivityDataLoader } from '../../hooks/useActivityDataLoader';
import { getPracticeLoadingMessage, preloadRemainingPracticeChunks } from './practiceLoader';
import { useFontGate, useOpenPhase } from '../../hooks/useOpenPhase';
import type { ActivityType } from '../../types/models';
import type { QuizTypeId } from '../../utils/vocabulary/quizDirector';
import { SAMPLE_BOOKS } from '../../data/books';
import { PracticeModeDock, PRACTICE_ACTIVITIES } from './components/PracticeModeDock';
import { ActivityPracticeHeader } from './components/ActivityPracticeHeader';
import { PracticeDockSlotProvider, SessionNextStepProvider, StreakMoment, streakReminderOffer, type SessionStats, type StreakReminderOffer } from '../../features/practice';
import { localDay, streakMomentDue } from '../../utils/srs/profileStats';
import { studyTimes } from '../../utils/srs/reviewEvents';
import { ActivityScreens } from './components/ActivityScreens';
import { usePracticeDockLayout } from './components/practiceDockLayout';
import { useActivityStudyParts, usePracticeScreenReady } from './hooks';
import { usePracticeDataReady } from './hooks/usePracticeDataReady';
import { useStudyMaterials } from './hooks/useStudyMaterials';
import { useLessonNextStep } from './hooks/useLessonNextStep';
import { useReviewNextStep } from './hooks/useReviewNextStep';
import type { Flashcard } from '../../data/flashcards';

interface ActivityModalsProps {
  activeActivity: ActivityType;
  setActiveActivity: (activity: ActivityType) => void;
  activeBookId: number;
  selectedLessons: number[];
  isLibraryMode?: boolean;
  /**
   * True while the app shell paints an overlay window (Reading Mode, grammar
   * lesson, dictionary word detail) over this modal. Owned by `App.tsx` — the
   * shell's overlays are not activity state and do not belong in the store.
   */
  isShellOverlayOpen: boolean;
  onOpenGrammarPart?: (partId: string | string[], pageId?: string) => void;
  onOpenLessonReadings?: (lessonIds: number[]) => void;
  /** Opens the next extra review round in this window (false: no words left for one); `types` are the quiz types the round before used ([] = Mixed). */
  onReviewMore?: (types: QuizTypeId[] | null) => boolean;
  /** False when the lazy-load fallback window was already on screen, so the modal skips its own fade. */
  animateIn?: boolean;
}

const NO_LESSONS: number[] = [];

export function ActivityModals({
  activeActivity: requestedActivity,
  setActiveActivity,
  activeBookId: selectedBookId,
  selectedLessons: savedLessons,
  isLibraryMode = false,
  isShellOverlayOpen,
  onOpenGrammarPart,
  onOpenLessonReadings,
  onReviewMore,
  animateIn = true,
}: ActivityModalsProps) {
  const activities = PRACTICE_ACTIVITIES;
  // A switch inside a session waits for the new screen's code; until then the whole window (screen, header, stats)
  // stays on the old activity. Letting the old screen leave first left AnimatePresence with no child for a moment,
  // and it could then drop the new one: a blank window. A failed load switches too, to offer its retry.
  const screen = usePracticeScreenReady(requestedActivity);
  const [shownActivity, setShownActivity] = useState(requestedActivity);
  const canSwitch = !shownActivity || !requestedActivity || screen.ready || Boolean(screen.error);
  if (canSwitch && shownActivity !== requestedActivity) setShownActivity(requestedActivity);
  const activeActivity = canSwitch ? requestedActivity : shownActivity;

  // A race or a challenge link brings its own quiz: book, lessons and parts.
  const race = useAppStore(state => state.racePlaying ? state.race?.selection : state.challengePlaying ? state.challenge?.selection : null);
  const activeBookId = race ? race.book ?? 1 : selectedBookId;
  const raceSelection = race;
  const selectedLessons = useMemo(() => raceSelection ? Object.keys(raceSelection.lessons).map(Number) : savedLessons, [raceSelection, savedLessons]);
  const raceParts = useMemo(() => raceSelection ? Object.fromEntries(Object.entries(raceSelection.lessons).map(([lesson, parts]) => [`${raceSelection.book ?? 1}:${lesson}`, parts])) : undefined, [raceSelection]);

  const validModes = activities.map(a => a.id);
  const isActivityOverlayOpen = useAppStore(selectIsActivityOverlayOpen);
  const isOverlayOpen = isShellOverlayOpen || isActivityOverlayOpen;
  const isInteractionActive = useAppStore(state => state.isInteractionActive);
  const practiceContext = useAppStore(state => state.practiceContext);
  const feedbackToast = useAppStore(state => state.feedbackToast);
  const swipeFeedback = useAppStore(state => state.swipeFeedback);
  const activeToast = feedbackToast || swipeFeedback;

  const resolvedActivity = activeActivity === 'flashcards-library' ? 'flashcards' : activeActivity === 'flashcards-review' ? 'flashcards' : activeActivity;
  const isReviewMode = useAppStore(state => state.isReviewMode);
  const isReviewSession = !race && (isReviewMode || activeActivity === 'flashcards-review');
  const effectiveLibraryMode = !race && (isLibraryMode || activeActivity === 'flashcards-library') && !isReviewSession;

  const isPracticeSession = Boolean(activeActivity && activeActivity !== 'create-card');
  const { cards: visibleCards, deckCards: fullDeck, isLoading: isLoadingDeck, error: deckError, retry: retryDeck } = useActivityDataLoader(
    activeBookId,
    selectedLessons,
    isReviewSession,
    effectiveLibraryMode,
    isPracticeSession,
    raceParts,
  );
  const deckCards = race ? fullDeck : visibleCards;
  const sessionDeckRef = useRef<Flashcard[]>([]);
  if (deckCards.length > 0) sessionDeckRef.current = deckCards;

  // ONE readiness owner for opening a practice session: screen chunk + deck (+ future gates such
  // as fonts). Warm or fast opens go straight to content; slow ones show one loader only while waiting.
  const data = usePracticeDataReady(deckCards, isPracticeSession && !isLoadingDeck);
  // The first cards' characters: their font slices must be loaded so no glyph swaps after reveal.
  const firstCardsText = !isPracticeSession || isLoadingDeck ? '' : deckCards.slice(0, 6).map((card) => card.front).join('');
  const fontGate = useFontGate(firstCardsText);
  const phase = useOpenPhase(
    activeActivity === 'create-card' || (screen.ready && !isLoadingDeck && data.ready && !deckError),
    fontGate,
    activeActivity ? 'open' : 'closed',
  );
  const hasRevealed = useRef(false);
  const hadLoader = useRef(false);
  if (phase === 'loading') hadLoader.current = true;
  if (phase === 'ready') hasRevealed.current = true;
  if (!activeActivity || screen.error) { hasRevealed.current = false; hadLoader.current = false; }
  // Switching modes inside a session never falls back to a loader or a blank frame.
  const showContent = phase === 'ready' || hasRevealed.current;
  const isSessionLoading = isPracticeSession && !showContent;
  const loadError = deckError || screen.error || data.error;

  // Lesson-part practice hides the mode dock; Writing keeps it for its controls.
  const isLessonPartFocused = practiceContext === 'lesson' && selectedLessons.length === 1 && !isReviewSession && !effectiveLibraryMode;
  const isIndependentStudy = selectedLessons.length > 1 && !isReviewSession && !effectiveLibraryMode;
  // The dock's book opens the session's grammar and readings; review, library and race decks have no lessons of their own.
  const hasLessonMaterials = !race && !isReviewSession && !effectiveLibraryMode;
  const studyItems = useStudyMaterials({
    bookId: activeBookId,
    lessonIds: hasLessonMaterials ? selectedLessons : NO_LESSONS,
    onOpenGrammarPart,
    onOpenLessonReadings,
  });
  const hasDock = !race && (isLessonPartFocused
    ? resolvedActivity === 'writing'
    : isIndependentStudy || (resolvedActivity !== 'flashcards' && resolvedActivity !== 'quiz'));
  useEffect(() => {
    if (isPracticeSession && !isLoadingDeck) {
      return preloadRemainingPracticeChunks(resolvedActivity);
    }
  }, [isPracticeSession, isLoadingDeck, resolvedActivity, hasDock]);
  const showDock = Boolean(
    hasDock &&
    resolvedActivity &&
    validModes.some((mode) => mode === resolvedActivity) &&
    !isOverlayOpen &&
    !isInteractionActive &&
    !isSessionLoading,
  );

  const activeBook = SAMPLE_BOOKS.find(b => b.id === activeBookId) || SAMPLE_BOOKS[0];

  const [prevTask, setPrevTask] = useState<ActivityType>(null);
  // Cards done's shuffled top card and the round's stats; live only while the quiz they lead into is the activity.
  const [quizTypes, setQuizTypes] = useState<QuizTypeId[] | null>(null);
  const [sessionStats, setSessionStats] = useState<SessionStats | null>(null);
  /** Leaving early on the day study raised the streak: the streak moment plays first, then the window closes. */
  const [streakExit, setStreakExit] = useState<ReturnType<typeof streakMomentDue>>(null);
  const [streakReminder, setStreakReminder] = useState<StreakReminderOffer | null>(null);
  // Continue on a saved quiz arrives with the types it was left in (skips the picker).
  if (!quizTypes && activeActivity === 'quiz') {
    const resumed = peekQuizTypes();
    if (resumed) setQuizTypes(resumed);
  }
  const leavesQuiz = activeActivity !== 'quiz' && requestedActivity !== 'quiz';
  if (quizTypes && leavesQuiz) setQuizTypes(null);
  // The stash is for one launch: gone once the quiz took it (or the window closed).
  useEffect(() => { if (!activeActivity || quizTypes) stashQuizTypes(null); }, [activeActivity, quizTypes]);
  if (sessionStats && leavesQuiz) setSessionStats(null);
  const dockAutoHide = useAppStore(state => state.dockAutoHide);
  const dockLayout = usePracticeDockLayout(useAppStore(state => state.dockStyle));

  const insetClassName = hasDock ? dockLayout.insetClassName : '';
  // The bottom dock publishes its measured height as `--dock-inset` on this body; the screens sit above it, so they centre in the free area.
  const bodyRef = useRef<HTMLDivElement>(null);
  const reservesDock = hasDock && !dockLayout.isVertical && resolvedActivity !== 'writing';
  useLayoutEffect(() => {
    if (!reservesDock) bodyRef.current?.style.removeProperty('--dock-inset');
  }, [reservesDock]);
  const edgeInsetClassName = hasDock ? dockLayout.edgeInsetClassName : '';

  const previousActivityRef = useRef<ActivityType>(null);
  useEffect(() => {
    if (activeActivity) {
      setPrevTask(activeActivity);
      if (activeActivity !== 'writing') {
        previousActivityRef.current = activeActivity;
      }
    }
  }, [activeActivity]);

  const currentIdx = activities.findIndex(a => a.id === resolvedActivity);
  const prevTaskResolved = prevTask === 'flashcards-library' ? 'flashcards' : prevTask;
  const prevIdx = activities.findIndex(a => a.id === prevTaskResolved);
  const direction = currentIdx >= prevIdx ? 1 : -1;


  const {
    onPartContinue,
    partContinueLabel,
    selectedStudyPartIds,
  } = useActivityStudyParts({
    activeBookId,
    selectedLessons,
    isLibraryMode: effectiveLibraryMode,
    isReviewMode: isReviewSession,
    activeActivity,
    onOpenGrammarPart,
  });

  // After a lesson quiz the end screen offers one fitting next step: Sentences, or another practice mode.
  const lessonNextStep = useLessonNextStep({
    enabled: isLessonPartFocused && !race && Boolean(activeActivity),
    bookId: activeBookId,
    lessonId: selectedLessons[0] ?? null,
    partIds: selectedStudyPartIds,
    cards: deckCards,
    onPractice: setActiveActivity,
  });
  // After today's review: "Review 10 more", for the same quiz types as this round.
  const pickedTypesRef = useRef<QuizTypeId[] | null>(null);
  const reviewNextStep = useReviewNextStep(isReviewSession && Boolean(activeActivity), () => {
    if (!onReviewMore?.(quizTypes ?? pickedTypesRef.current)) handleClose();
  });
  const nextStep = reviewNextStep ?? lessonNextStep;

  const activityLabel = activeActivity === 'create-card'
    ? 'Create a card'
    : `${activities.find((activity) => activity.id === resolvedActivity)?.label ?? 'Study'} practice`;

  const handleClose = () => {
    const store = useAppStore.getState();
    const streak = streakExit || race ? null : streakMomentDue(studyTimes(store.reviewEvents, store.reviewArchive), store.streakCelebratedDay, Date.now());
    if (streak) {
      store.setStreakCelebratedDay(localDay(new Date()));
      setStreakReminder(streakReminderOffer());
      setStreakExit(streak);
      return;
    }
    setStreakExit(null);
    previousActivityRef.current = null;
    setActiveActivity(null);
    if (isReviewMode) {
      useAppStore.getState().setIsReviewMode(false);
    }
    useAppStore.getState().setActiveReviewSessionCards(null);
  };

  const handleWritingClose = useCallback(() => {
    const defaultStudyCards: ActivityType = effectiveLibraryMode
      ? 'flashcards-library'
      : isReviewSession
      ? 'flashcards-review'
      : 'flashcards';
    const targetActivity = previousActivityRef.current || (isLessonPartFocused ? null : defaultStudyCards);
    setActiveActivity(targetActivity);
  }, [effectiveLibraryMode, isLessonPartFocused, isReviewSession, setActiveActivity]);

  return (
    <>
      <AnimatePresence>
        {activeActivity && (
          <ActivityModalWrapper id="global-activity-modal" ariaLabel={activityLabel} onClose={handleClose} animateIn={animateIn}>
            <AnimatePresence>
              {(phase === 'loading' || loadError) && !showContent && (
                <motion.div
                  key="loader"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.18, ease: 'easeOut' }}
                  className="absolute inset-0 z-activity bg-ui-practice-canvas"
                >
                  {loadError ? <EmptyState title="Study couldn’t load" description={loadError} action={<div className="flex gap-3"><ActionButton onClick={() => { retryDeck(); screen.retry(); data.retry(); }}>Retry</ActionButton><ActionButton variant="secondary" onClick={handleClose}>Back</ActionButton></div>} />
                    : <><LoadingScreen
                      message={isLoadingDeck ? getPracticeLoadingMessage(activeActivity, isReviewSession, effectiveLibraryMode) : 'Preparing examples and dictionary…'}
                      tone="practice"
                    /><div className="absolute inset-x-0 bottom-8 z-content flex justify-center"><ActionButton variant="secondary" onClick={handleClose}>Cancel</ActionButton></div></>}
                </motion.div>
              )}
            </AnimatePresence>
            {showContent && (
              <div
                ref={bodyRef}
                data-dock-bottom={reservesDock ? '' : undefined}
                className={cn('relative flex flex-1 flex-col overflow-hidden', hadLoader.current && 'animate-in fade-in duration-200', insetClassName)}
              >
              <SessionNextStepProvider value={nextStep}>
              <PracticeDockSlotProvider isVertical={dockLayout.isVertical} laneRef={reservesDock ? bodyRef : undefined}>
                <ActivityPracticeHeader
                  resolvedActivity={resolvedActivity}
                  activeActivity={activeActivity}
                  isOverlayOpen={isOverlayOpen}
                  accentBgClassName={activeBook.accentBg}
                  activeBookId={activeBookId}
                  onClose={handleClose}
                  onWritingClose={handleWritingClose}
                  insetClassName={edgeInsetClassName}
                />

                <div className="absolute inset-x-0 top-0 bottom-[var(--dock-inset,0px)]">
                <ActivityScreens
                  activeActivity={activeActivity}
                  activeBookId={activeBookId}
                  selectedLessons={selectedLessons}
                  isReviewMode={isReviewSession}
                  isLibraryMode={effectiveLibraryMode}
                  isIndependentStudy={isIndependentStudy}
                  direction={direction}
                  onClose={handleClose}
                  onWritingClose={handleWritingClose}
                  onOpenWriting={() => setActiveActivity('writing')}
                  onCreateCardClose={() => setActiveActivity(null)}
                  onContinue={race ? undefined : onPartContinue}
                  continueLabel={partContinueLabel}
                  quizFirstId={deckCards[0]?.id}
                  sessionDeck={sessionDeckRef.current}
                  quizTypes={quizTypes}
                  onPickQuizTypes={(types) => { pickedTypesRef.current = types; }}
                  sessionStats={race ? null : sessionStats}
                  onStartQuiz={(types, stats) => {
                    setQuizTypes(types);
                    setSessionStats(stats);
                    setActiveActivity('quiz');
                  }}
                  edgeInsetClassName={edgeInsetClassName}
                />
                </div>

                {/* Floating Pill Dock for Modes */}
                <AnimatePresence>
                  {showDock && (
                    <PracticeModeDock
                      value={resolvedActivity as (typeof PRACTICE_ACTIVITIES)[number]['id']}
                      layout={dockLayout}
                      insetRef={reservesDock ? bodyRef : undefined}
                      autoHide={dockAutoHide}
                      studyItems={studyItems}
                      onChange={(nextActivity) => {
                        if (isReviewSession && nextActivity === 'flashcards') {
                          setActiveActivity('flashcards-review');
                        } else if (effectiveLibraryMode && nextActivity === 'flashcards') {
                          setActiveActivity('flashcards-library');
                        } else {
                          setActiveActivity(nextActivity);
                        }
                      }}
                    />
                  )}
                </AnimatePresence>
              </PracticeDockSlotProvider>
              </SessionNextStepProvider>
              </div>
            )}

            {streakExit && (
              <div className="absolute inset-0 z-activity bg-ui-practice-canvas animate-in fade-in duration-200">
                <StreakMoment streak={streakExit.streak} week={streakExit.week} rests={streakExit.rests} todayIndex={streakExit.todayIndex} onContinue={handleClose} reminder={streakReminder} />
              </div>
            )}

            {/* Simple, non-distracting confirmation toast matching RongWaps tactile tokens */}
            <AnimatePresence>
              {activeToast && (() => {
                const isLearned = activeToast.type === 'learned' || activeToast.text.toLowerCase() === 'learned';
                const isReview = activeToast.type === 'review' || activeToast.text.toLowerCase() === 'review';
                const isShuffle = activeToast.text.toLowerCase().includes('shuffle');
                const isRestart = activeToast.text.toLowerCase().includes('restart');

                const iconName: AppIconName = isLearned
                  ? 'statusCheck'
                  : isReview
                    ? 'statusCross'
                    : isShuffle
                      ? (activeToast.text.toLowerCase().includes('unshuffled') ? 'statusUnshuffled' : 'statusShuffle')
                      : isRestart
                        ? 'statusRestart'
                        : 'statusCheck';
                const textColor = isLearned ? 'text-feedback-success-text' : isReview ? 'text-feedback-danger-text' : 'text-ui-ink-strong';

                return (
                  <motion.div
                    key={`${activeToast.text}-${activeToast.type || ''}`}
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.15 }}
                    role="status"
                    className="pointer-events-none absolute top-15 right-8 sm:right-10 lg:right-14 z-popover flex items-center gap-2.5 rounded-control border-2 border-ui-border border-b-[length:var(--depth-md)] bg-ui-surface px-3.5 py-2"
                  >
                    <AppIcon
                      name={iconName}
                      size={20}
                      className="shrink-0"
                    />
                    <span className={cn('text-xs font-black uppercase tracking-wider', textColor)}>
                      {activeToast.text}
                    </span>
                  </motion.div>
                );
              })()}
            </AnimatePresence>
          </ActivityModalWrapper>
        )}
      </AnimatePresence>
    </>
  );
}
