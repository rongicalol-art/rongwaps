import { lazy, memo, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { SAMPLE_BOOKS } from '../../data/books';
import {
  AlertBanner,
  StickyWorkspaceHeader,
  type StickyWorkspaceHeaderMenuToggle,
} from '../../lib/widgets';
import { useAppStore } from '../../store/useAppStore';
import { useAuth } from '../../hooks/useAuth';
import { getSelectedLessonIds, reconcilePartSelectionsForBook } from '../../utils/lesson/lessonPartSelection';
import type { ActivityType, CourseLessonProgress } from '../../types/models';
import { AppFooter } from '../../app/components/AppFooter';
import { BookCarousel } from './BookCarousel';
import { LessonItem } from './LessonItem';
import { SelectionDock } from './components/SelectionDock';
import { useLessonSelection } from './hooks/useLessonSelection';
import { StartHereEntryRow } from './StartHereEntryRow';
import { CurriculumSkeleton } from './components/CurriculumSkeleton';
import { useCourseDashboard } from './hooks/useCourseDashboard';
import { LessonWindow, type LessonWindowTarget } from './lesson-window/LessonWindow';
import { prepareLessonWindow } from './lesson-window/prepareLessonWindow';
import type { LessonPageRef } from '../../app/routes';
import { takeLessonReturn } from '../../utils/browser/lessonReturn';
import { useReadyAction } from '../../hooks/useReadyAction';
import { preparePracticeLaunch } from '../activities';
import { LessonFaces, lessonKey } from '../../features/social';
import { nextLessonAfter, startVerb } from '../../utils/lesson/continueLesson';
import { lessonProgressKey } from '../../utils/lesson/lessonCompletion';
import { lessonThumbnail } from '../../data/lessonThumbnails';
import { useReviewOverview } from '../../hooks/useReviewOverview';
import { useStudyStreak } from '../../hooks/useStudyStreak';
import { DailyReviewRow } from './components/DailyReviewRow';
import { HeaderStreak } from './components/HeaderStreak';

const StartHereWindow = lazy(() => import('../start-here/StartHereWindow').then(
  (module) => ({ default: module.StartHereWindow }),
));
const START_HERE_LESSON_COUNT = 24;

interface CurriculumLibraryProps {
  activeBookId?: number;
  onActiveBookChange?: (id: number) => void;
  /** Scopes practice to one or more lesson parts and opens the activity. */
  onStartPartPractice?: (lessonId: number, partId: number | number[], activity: ActivityType) => void;
  /** Opens the last-used activity on the lessons selected in the store (independent study). */
  onStartPathPractice?: () => void;
  /** Opens the grammar window for a manifest part id. */
  onOpenGrammarPart?: (partId: string | string[], pageId?: string | null, onComplete?: () => void) => void;
  /** Opens the reader on a lesson part's dialogue. */
  onOpenReadingPart?: (target: { bookId: number; lessonId: number; partId: number | number[] }) => void;
  /** Opens today's daily review (the row at the top of the lessons). */
  onStartReview?: () => void;
  /** Mobile hamburger shown overlaid left in the sticky header (Books home). */
  menuToggle?: StickyWorkspaceHeaderMenuToggle;
}

/** Whether a lesson is finished; null while the book's completion isn't known. */
function finishedNow({ lessons, isCompletionKnown }: { lessons: CourseLessonProgress[]; isCompletionKnown: boolean }, lessonId: number): boolean | null {
  return isCompletionKnown ? lessons.some((lesson) => lesson.id === lessonId && lesson.isFullyCompleted) : null;
}

export const CurriculumLibrary = memo(function CurriculumLibrary({
  activeBookId = 1,
  onActiveBookChange = () => {},
  onStartPartPractice,
  onStartPathPractice,
  onOpenGrammarPart,
  onOpenReadingPart,
  onStartReview,
  menuToggle,
}: CurriculumLibraryProps) {
  const hasActiveActivity = useAppStore((state) => Boolean(state.activeActivity));
  const reviewOverview = useReviewOverview();
  const studyStreak = useStudyStreak();
  const { currentUser, hasFullCourseAccess } = useAuth();
  const activeLearnedCards = useAppStore((state) => (
    state.activeActivity ? null : state.learnedCards
  ));
  const stableLearnedCardsRef = useRef<string[]>(useAppStore.getState().learnedCards);
  if (activeLearnedCards !== null) {
    stableLearnedCardsRef.current = activeLearnedCards;
  }
  const selectedLessonParts = useAppStore((state) => state.selectedLessonParts);
  const selectedLessons = useMemo(
    () => getSelectedLessonIds(selectedLessonParts, activeBookId),
    [activeBookId, selectedLessonParts],
  );
  const [startHereOpen, setStartHereOpen] = useState(false);
  const [startHerePick, setStartHerePick] = useState<boolean | null>(null);
  const startHereCompleted = useAppStore((state) => state.startHereCompletedLessons.length);
  const startHerePassed = useAppStore((state) => state.startHerePassed);
  const hasStudyHistory = useAppStore((state) => state.learnedCards.length > 0
    || Object.keys(state.srsData).length > 0 || Object.keys(state.lastOpenedLessons).length > 0
    || Object.keys(state.lessonDoneMarks).length > 0 || state.completedPartIds.length > 0
    || state.readReadingIds.length > 0 || state.completedPageIds.length > 0);
  const startHereSelected = activeBookId === 1 && (startHerePick
    ?? (!startHerePassed && selectedLessons.length === 0 && (startHereCompleted > 0 || !hasStudyHistory)));
  const [lessonWindow, setLessonWindow] = useState<LessonWindowTarget | null>(null);
  const setIsLessonWindowOpen = useAppStore((state) => state.setIsLessonWindowOpen);
  const isLessonOpen = lessonWindow !== null || (activeBookId === 1 && startHereOpen);
  useEffect(() => {
    setIsLessonWindowOpen(isLessonOpen);
    return () => setIsLessonWindowOpen(false);
  }, [isLessonOpen, setIsLessonWindowOpen]);
  const setSelectedLessonParts = useAppStore((state) => state.setSelectedLessonParts);
  const activeBook = useMemo(
    () => SAMPLE_BOOKS.find((book) => book.id === activeBookId) || SAMPLE_BOOKS[0],
    [activeBookId],
  );
  const { progress, isLoading, error, isCompletionKnown } = useCourseDashboard({
    activeBookId,
    userId: currentUser?.id ?? null,
    hasFullCourseAccess,
    learnedCards: stableLearnedCardsRef.current,
    selectedLessons,
    selectedLessonParts,
  });
  const availablePartsByLesson = useMemo(
    () => Object.fromEntries(
      progress.lessons.map((lesson) => [
        lesson.id,
        lesson.state === 'locked' ? [] : lesson.parts.map((part) => part.id),
      ]),
    ),
    [progress.lessons],
  );

  useEffect(() => {
    if (isLoading || error || hasActiveActivity) return;

    setSelectedLessonParts((current) => (
      reconcilePartSelectionsForBook(current, activeBookId, availablePartsByLesson)
    ));
  }, [activeBookId, availablePartsByLesson, error, hasActiveActivity, isLoading, setSelectedLessonParts]);

  const setLastOpenedLesson = useAppStore((state) => state.setLastOpenedLesson);
  // Read when the lesson window opens and closes: was this lesson finished in between?
  const latestRef = useRef({ lessons: progress.lessons, isCompletionKnown });
  /** The open lesson; `wasFinished` is null until the book's completion is known. */
  const openedRef = useRef<{ lessonId: number; wasFinished: boolean | null } | null>(null);
  useEffect(() => {
    latestRef.current = { lessons: progress.lessons, isCompletionKnown };
    if (openedRef.current && openedRef.current.wasFinished === null) {
      openedRef.current.wasFinished = finishedNow(latestRef.current, openedRef.current.lessonId);
    }
  }, [isCompletionKnown, progress.lessons]);
  // Start opens the lesson window once it can draw complete (Start shows loading meanwhile).
  const { pendingKey: openingLessonId, run: openWhenReady } = useReadyAction<number>();
  const handleOpenLesson = useCallback((lessonId: number) => {
    const lesson = progress.lessons.find((item) => item.id === lessonId);
    void openWhenReady(() => (lesson ? prepareLessonWindow(activeBookId, lesson) : Promise.resolve()), () => {
      setStartHerePick(false);
      // The progress may have caught up while the window got ready, so look again.
      openedRef.current = { lessonId, wasFinished: finishedNow(latestRef.current, lessonId) };
      setLessonWindow({ lessonId, partIds: null });
      setLastOpenedLesson(activeBookId, lessonId);
    }, lessonId);
  }, [activeBookId, openWhenReady, progress.lessons, setLastOpenedLesson]);
  const handleCloseStartHere = useCallback(() => setStartHereOpen(false), []);
  // A public lesson page's Study button remembers its lesson; open it once the course has loaded.
  const pendingLessonRef = useRef<LessonPageRef | null>(null);
  useEffect(() => {
    if (isLoading || error || hasActiveActivity) return;
    pendingLessonRef.current ??= takeLessonReturn();
    if (pendingLessonRef.current === null) return;
    const { bookId, lessonId } = pendingLessonRef.current;
    if (activeBookId !== bookId) { onActiveBookChange(bookId); return; }
    pendingLessonRef.current = null;
    if (progress.lessons.some((lesson) => lesson.id === lessonId && lesson.state !== 'locked')) handleOpenLesson(lessonId);
  }, [activeBookId, error, handleOpenLesson, hasActiveActivity, isLoading, onActiveBookChange, progress.lessons]);
  const currentLesson = useMemo(
    () => progress.lessons.find((lesson) => lesson.state === 'current'),
    [progress.lessons],
  );
  const defaultLessonId = currentLesson?.id ?? null;
  const selection = useLessonSelection({
    activeBookId,
    defaultId: defaultLessonId,
    selectedLessonParts,
    availablePartsByLesson,
    setSelectedLessonParts,
  });

  // A lesson just finished hands the Start button over to the next one. A finished lesson picked on purpose stays picked.
  const { selectedIds, enter: pickLesson } = selection;
  const moveOnFrom = useCallback((lessonId: number) => {
    if (selectedIds.length !== 1 || selectedIds[0] !== lessonId) return;
    const nextId = nextLessonAfter(progress.lessons.map((lesson) => ({
      id: lesson.id, isLocked: lesson.state === 'locked', isCompleted: lesson.isFullyCompleted,
    })), lessonId);
    if (nextId !== null) pickLesson(nextId);
  }, [pickLesson, progress.lessons, selectedIds]);
  const handleCloseLesson = useCallback(() => {
    const opened = openedRef.current;
    openedRef.current = null;
    setLessonWindow(null);
    if (opened?.wasFinished === false && progress.lessons.some((lesson) => lesson.id === opened.lessonId && lesson.isFullyCompleted)) moveOnFrom(opened.lessonId);
  }, [moveOnFrom, progress.lessons]);

  const anchorLessonIdRef = useRef<number | null>(null);
  useEffect(() => {
    anchorLessonIdRef.current = null;
  }, [activeBookId]);

  const selectableLessonIds = useMemo(
    () => progress.lessons.filter((lesson) => lesson.state !== 'locked').map((lesson) => lesson.id),
    [progress.lessons],
  );

  const handleLessonClick = useCallback(
    (lessonId: number, event?: React.MouseEvent) => {
      if (startHereSelected) {
        setStartHerePick(false);
        selection.enter(lessonId);
        return;
      }
      if (event?.shiftKey) {
        const anchor = anchorLessonIdRef.current ?? selection.selectedIds[0] ?? lessonId;
        anchorLessonIdRef.current = anchor;
        const fromIdx = selectableLessonIds.indexOf(anchor);
        const toIdx = selectableLessonIds.indexOf(lessonId);
        if (fromIdx !== -1 && toIdx !== -1) {
          const start = Math.min(fromIdx, toIdx);
          const end = Math.max(fromIdx, toIdx);
          selection.write(selectableLessonIds.slice(start, end + 1));
          return;
        }
      }
      anchorLessonIdRef.current = lessonId;
      // Already picking several: a tap adds or removes. A single pick is replaced by the tapped lesson.
      if (selection.isMultiSelecting || selection.selectedIds.includes(lessonId)) {
        selection.toggle(lessonId);
      } else {
        selection.enter(lessonId);
      }
    },
    [selectableLessonIds, selection, startHereSelected],
  );

  const setLessonDoneMark = useAppStore((state) => state.setLessonDoneMark);
  const handleMarkDone = useCallback(
    (lessonId: number, done: boolean) => {
      setLessonDoneMark(lessonProgressKey(activeBookId, lessonId), done);
      if (done) moveOnFrom(lessonId);
    },
    [activeBookId, moveOnFrom, setLessonDoneMark],
  );

  const handleLongPress = useCallback(
    (lessonId: number) => {
      anchorLessonIdRef.current = lessonId;
      if (startHereSelected) {
        setStartHerePick(false);
        selection.enter(lessonId);
        return;
      }
      selection.toggle(lessonId);
    },
    [selection, startHereSelected],
  );

  // Picking one lesson is intent to open it: get its window ready while the learner reaches for Start.
  const pickedLesson = selection.selectedIds.length === 1
    ? progress.lessons.find((lesson) => lesson.id === selection.selectedIds[0]) ?? null
    : null;
  useEffect(() => {
    if (pickedLesson && !startHereSelected) void prepareLessonWindow(activeBookId, pickedLesson).catch(() => {});
  }, [activeBookId, pickedLesson, startHereSelected]);

  // While a lesson opens, the button keeps its name even if another row is tapped meanwhile.
  const namedLesson = progress.lessons.find((lesson) => lesson.id === openingLessonId) ?? pickedLesson;

  const handleStartSelection = useCallback(() => {
    if (startHereSelected) {
      setStartHereOpen(true);
      return;
    }
    const ids = selection.selectedIds;
    if (ids.length === 1) {
      handleOpenLesson(ids[0]);
      return;
    }
    // Several lessons: the saved selection is already the deck scope. Practice opens at once
    // and shows its own loader; getting the deck ready starts on the same press.
    if (!onStartPathPractice) return;
    void preparePracticeLaunch({ activeBookId, selectedLessons, activity: 'flashcards' }).catch(() => {});
    onStartPathPractice();
  }, [activeBookId, handleOpenLesson, onStartPathPractice, selectedLessons, selection.selectedIds, startHereSelected]);
  const handlePartChange = useCallback((partIds: number[]) => {
    setLessonWindow((current) => (current ? { ...current, partIds } : current));
  }, []);

  const regularLessons = progress.lessons;
  const midIndex = Math.ceil(regularLessons.length / 2);
  const lessonColumns = [
    regularLessons.slice(0, midIndex),
    regularLessons.slice(midIndex),
  ];

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [activeBookId]);

  const isPicked = (lesson?: { id: number }) => Boolean(!startHereSelected && lesson && selection.selectedIds.includes(lesson.id));
  const renderLessonList = (lessons: typeof regularLessons) => lessons.map((lesson, index) => (
    <div key={lesson.id}>
      <LessonItem
        lesson={lesson}
        onOpen={handleLessonClick}
        onLongPress={handleLongPress}
        onMarkDone={handleMarkDone}
        onToggle={handleLessonClick}
        isSelecting={!startHereSelected && selection.isMultiSelecting}
        isSelected={isPicked(lesson)}
        isPrevSelected={isPicked(lessons[index - 1])}
        isNextSelected={isPicked(lessons[index + 1])}
        faces={<LessonFaces lesson={lessonKey(activeBookId, lesson.id)} />}
        art={lessonThumbnail(activeBookId, lesson.id)}
        isPhoto={Boolean(lessonThumbnail(activeBookId, lesson.id))}
      />
    </div>
  ));

  return (
    // No padding above the sticky header. Any gap above it makes the header
    // scroll briefly before it pins at top:0, which reads as unintentional.
    // The header sits flush against the scroll container top, like Library.
    <div className="relative w-full">
      <div className="flex w-full flex-col pb-12">
        <StickyWorkspaceHeader
          title={activeBook.title}
          subtitle={studyStreak.streak > 0 ? <HeaderStreak {...studyStreak} /> : undefined}
          menuToggle={menuToggle}
        />

        <BookCarousel
          activeBookId={activeBookId}
          hasFullCourseAccess={hasFullCourseAccess}
          onActiveBookChange={onActiveBookChange}
        />

        <div className="mx-auto flex w-full max-w-5xl flex-col items-center px-6 pb-12 md:px-12">
          {error && (
            <AlertBanner variant="danger" message={error} className="mb-5" />
          )}

          <AnimatePresence mode="wait">
            {isLoading && progress.lessons.length === 0 ? (
              <motion.div
                key="curriculum-skeleton"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16, ease: 'easeOut' }}
                className="w-full"
              >
                <CurriculumSkeleton />
              </motion.div>
            ) : (
              <motion.div
                key={`lessons-${activeBookId}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="flex w-full flex-col items-center"
              >
                {onStartReview && <DailyReviewRow overview={reviewOverview} onStart={onStartReview} />}
                {activeBookId === 1 && (
                  <div className="mb-4 w-full max-w-[400px]">
                    <StartHereEntryRow
                      completedCount={startHereCompleted}
                      totalLessons={START_HERE_LESSON_COUNT}
                      passed={startHerePassed}
                      isSelected={startHereSelected}
                      onSelect={() => setStartHerePick(true)}
                      onOpen={() => setStartHereOpen(true)}
                    />
                  </div>
                )}

                <div className="flex w-full flex-col gap-4 lg:flex-row lg:gap-6">
                  <div className="flex min-w-0 flex-col lg:flex-[1.05]">
                    {renderLessonList(lessonColumns[0])}
                  </div>
                  <div className="flex min-w-0 flex-col lg:mt-8 lg:flex-[0.95]">
                    {renderLessonList(lessonColumns[1])}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          <AppFooter className="mt-12" />
        </div>
      </div>

      <SelectionDock
        count={startHereSelected ? 1 : selection.selectedIds.length}
        lesson={!startHereSelected && namedLesson ? { id: namedLesson.id, verb: startVerb(namedLesson) } : null}
        accentBgClassName={activeBook.accentBg}
        edgeHex={activeBook.edgeHex}
        disabled={isLoading}
        loading={openingLessonId !== null}
        onStart={handleStartSelection}
        onCancel={() => {
          setStartHerePick(false);
          selection.exit();
        }}
      />

      {activeBookId === 1 && startHereOpen && (
        <Suspense fallback={null}>
          <StartHereWindow
            onClose={handleCloseStartHere}
            onGoToLesson1={() => {
              selection.enter(1);
              handleOpenLesson(1);
            }}
          />
        </Suspense>
      )}

      <LessonWindow
        bookId={activeBookId}
        lesson={progress.lessons.find((lesson) => lesson.id === lessonWindow?.lessonId) ?? null}
        partIds={lessonWindow?.partIds ?? null}
        isHidden={hasActiveActivity}
        onPartChange={handlePartChange}
        onClose={handleCloseLesson}
        onStartPractice={(lessonId, partId, activity) => {
          const partIds = Array.isArray(partId) ? partId : [partId];
          setLessonWindow((current) => (current ? { ...current, lessonId, partIds } : { lessonId, partIds }));
          onStartPartPractice?.(lessonId, partId, activity);
        }}
        onOpenGrammarPart={(partId, onComplete) => onOpenGrammarPart?.(partId, null, onComplete)}
        onOpenReadingPart={(target) => onOpenReadingPart?.(target)}
      />
    </div>
  );
});
