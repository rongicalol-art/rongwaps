import { Fragment, Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence } from 'motion/react';
import { ActionButton, AppIcon, Drawer, PlayfulNavIcon, WorkspaceWindow } from '../../../lib/widgets';
import { prepareGrammarOpen, prepareReadingOpen } from '../../../app/studyLaunch';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { useModalFocus } from '../../../hooks/useModalFocus';
import type { ActivityType, CourseLessonProgress } from '../../../types/models';
import { getEnglishLessonTitle } from '../../../utils/lesson/lessonTitle';
import { PRACTICE_MODE_ORDER, PRACTICE_MODES, preloadPracticeChunks, prefetchPractice, preparePracticeLaunch, type PracticeIntent, type PracticeModeId } from '../../activities';
import { formatPartSelection, getLessonSelectionKey, normalizePartSelection } from '../../../utils/lesson/lessonPartSelection';
import { LessonActions, ModeButtons, vocabWayStartLabel, type VocabWay } from './ModePanel';
import { LessonPicture } from './LessonPicture';
import { TestPictureFan } from './TestPictureFan';
import { PartTabs } from './PartTabs';
import { LessonTestModeButtons, LessonTestTitle, lessonTestStartLabel } from './LessonTestSummary';
import { useLessonTestData } from '../../../hooks/useLessonTestData';
import { ChallengeCard, GlobalPresenceButton, HereButton, lessonKey } from '../../../features/social';
import { useAppStore } from '../../../store/useAppStore';
import { isLessonTestPassed } from '../../../utils/lesson/lessonCompletion';
import { lessonTestPlanMode, planFitsLesson } from '../../../utils/lesson/lessonTestPlan';
import type { LessonTestMode } from '../../../types/lessonTest';
import { usePartHasSentences } from '../../../hooks/usePartHasSentences';
import {
  getAggregatedPart,
  getDefaultMode,
  getFirstOpenPartId,
  isModeAvailable,
  useLessonWindowParts,
  type LessonWindowPart,
  type PartModeKey,
} from './useLessonWindowParts';

// The test screen is its own chunk: it loads when Start is pointed at or pressed.
const loadLessonTest = () => import('../../lesson-test');
const LessonTestWindow = lazy(() => loadLessonTest().then((module) => ({ default: module.LessonTestWindow })));

export interface LessonWindowTarget {
  lessonId: number;
  /** Last part selection; null opens the first unfinished one. */
  partIds: number[] | null;
}

interface LessonWindowProps {
  bookId: number;
  lesson: CourseLessonProgress | null;
  partIds: number[] | null;
  /** Hidden (not closed) while a practice activity is on top, so "back" lands here. */
  isHidden: boolean;
  onPartChange: (partIds: number[]) => void;
  onClose: () => void;
  onStartPractice: (lessonId: number, partId: number | number[], activity: ActivityType) => void;
  onOpenGrammarPart: (manifestId: string | string[], onComplete?: () => void) => void;
  onOpenReadingPart: (target: { bookId: number; lessonId: number; partId: number | number[] }) => void;
}

type BodyProps = Omit<LessonWindowProps, 'lesson' | 'isHidden'> & {
  lesson: CourseLessonProgress;
  isDesktop: boolean;
  onOpenTest: (mode: LessonTestMode) => void;
  /** Scripts & answers of the last finished test. */
  onOpenTestReview: () => void;
  /** Mode picked per part; lives above the body so it survives a practice round. */
  modes: Record<number, PartModeKey>;
  onModeChange: (partId: number, mode: PartModeKey) => void;
  /** How Start studies the words (Vocabulary's tabs); lives above the body for the same reason. */
  vocabWay: VocabWay;
  onVocabWayChange: (way: VocabWay) => void;
};

function LessonTitle({
  lesson,
  part,
  selectedPartIds,
  isDesktop,
}: {
  lesson: CourseLessonProgress;
  part: LessonWindowPart;
  selectedPartIds: number[];
  isDesktop: boolean;
}) {
  const [, lessonChinese] = lesson.title.split('·').map((piece) => piece.trim());
  const [partChinese, ...partEnglish] = part.title.split(' · ');
  const english = partEnglish.length > 0 ? partEnglish.join(' · ') : getEnglishLessonTitle(lesson.title);
  const chinese = partEnglish.length > 0 ? partChinese : lessonChinese;
  const eyebrow = selectedPartIds.length > 1
    ? `${lesson.label} · ${formatPartSelection(selectedPartIds)}`
    : lesson.label;
  return (
    <div>
      <p className="flex items-center gap-1.5 text-xs font-black uppercase tracking-widest text-ui-muted">
        {eyebrow}
        {lesson.isFullyCompleted && <AppIcon name="check" size={14} className="text-brand-primary" aria-label="Lesson done" />}
      </p>
      <h2 className={isDesktop ? 'mt-1 text-4xl font-black leading-tight text-ui-ink-strong' : 'text-2xl font-black leading-tight text-ui-ink-strong md:text-3xl'}>
        {english}
      </h2>
      {chinese && (
        <p className={`mt-1 font-chinese font-semibold tracking-wide text-ui-muted-strong ${isDesktop ? 'text-2xl' : 'text-xl'}`}>
          {chinese}
        </p>
      )}
    </div>
  );
}

function PracticeHubDrawer({
  canQuiz,
  canReadSentences,
  isOpen,
  onClose,
  onSelect,
}: {
  isOpen: boolean;
  onClose: () => void;
  canQuiz: boolean;
  canReadSentences: boolean;
  onSelect: (activity: PracticeModeId) => void;
}) {
  const rows = PRACTICE_MODE_ORDER.filter((activity) => (activity !== 'quiz' || canQuiz) && (activity !== 'sentences' || canReadSentences));
  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={
        <div className="flex items-center gap-2.5">
          <PlayfulNavIcon name="practiceHub" className="h-6 w-6" />
          <Drawer.Title>Practice</Drawer.Title>
        </div>
      }
      tone="practice"
      size="md"
      mdPlacement="side"
      heightClassName="max-h-[60vh] md:max-h-full"
    >
      <div className="flex flex-col gap-3">
        {rows.map((activity) => {
          const { icon, label, line } = PRACTICE_MODES[activity];
          // Pointing at a row starts loading its screen, so the tap usually opens it at once.
          const warm = () => { void preloadPracticeChunks(activity).catch(() => {}); };
          return (
            <Fragment key={activity}>
              <ActionButton
                variant="secondary"
                size="lg"
                fullWidth
                edgeColor="var(--color-ui-border)"
                onClick={() => onSelect(activity)}
                onPointerEnter={warm}
                onPointerDown={warm}
                onFocus={warm}
                className="justify-start gap-3 text-left normal-case tracking-normal !border-ui-border !text-ui-ink-strong"
              >
                <PlayfulNavIcon name={icon} className="h-9 w-9 shrink-0" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-[17px] font-black leading-tight">{label}</span>
                  <span className="mt-0.5 truncate text-xs font-bold text-ui-muted">{line}</span>
                </span>
                {activity === 'quiz' && <AppIcon name="next" size={18} className="shrink-0 text-ui-muted-strong" />}
              </ActionButton>
              {activity === 'quiz' && (
                <>
                  <ChallengeCard onOpen={onClose} />
                  <div aria-hidden="true" className="border-t border-ui-divider" />
                </>
              )}
            </Fragment>
          );
        })}
      </div>
    </Drawer>
  );
}

function LessonBody({
  bookId,
  lesson,
  partIds,
  isDesktop,
  modes,
  onModeChange,
  vocabWay,
  onVocabWayChange,
  onPartChange,
  onClose,
  onStartPractice,
  onOpenGrammarPart,
  onOpenReadingPart,
  onOpenTest,
  onOpenTestReview,
}: BodyProps) {
  const { parts, illustrationsByPart, fallbackImageSrc, fallbackIsIllustration } = useLessonWindowParts(bookId, lesson);
  // The Test tab, per lesson (a part tab or another lesson leaves it).
  const [testFor, setTestFor] = useState<number | null>(null);
  const [pickedTestMode, setPickedTestMode] = useState<{ lessonId: number; mode: LessonTestMode } | null>(null);
  const { data: testData } = useLessonTestData(bookId, lesson.id);
  const testRecord = useAppStore((state) => (testData ? state.lessonTests[testData.lesson.key] : undefined));
  const testAttempt = useAppStore((state) => state.lessonTestAttempt);
  const lastTest = useAppStore((state) => (testData ? state.lessonTestLast[testData.lesson.key] : undefined));
  // The last finished test can be read back while its questions are still in the pack.
  const canReviewTest = useMemo(() => Boolean(testData && lastTest && planFitsLesson(testData.lesson, lastTest.plan)), [testData, lastTest]);
  const pausedTestMode = useMemo(
    () => (testData && testAttempt?.key === testData.lesson.key && planFitsLesson(testData.lesson, testAttempt.plan)
      ? lessonTestPlanMode(testAttempt.plan)
      : null),
    [testAttempt, testData],
  );
  const testMode: LessonTestMode = pickedTestMode?.lessonId === lesson.id ? pickedTestMode.mode : (pausedTestMode ?? 'both');
  const isTest = Boolean(testData) && testFor === lesson.id;
  const rootRef = useRef<HTMLDivElement>(null);
  const [isPracticeHubOpen, setIsPracticeHubOpen] = useState(false);
  // Start and the Practice hub rows open their window at once (it shows the one loader);
  // getting it ready starts on the same press.
  const openNow = (prepare: Promise<unknown>, open: () => void) => {
    void prepare.catch(() => {});
    open();
  };

  const fallbackPartId = getFirstOpenPartId(parts);
  const selectedPartIds = normalizePartSelection(partIds ?? [], parts.map((part) => part.id))
    ?? (fallbackPartId !== null ? [fallbackPartId] : []);

  const activeIndex = Math.max(0, parts.findIndex((p) => p.id === selectedPartIds[0]));
  const selectedParts = parts.filter((p) => selectedPartIds.includes(p.id));
  const activePart = selectedParts.length > 0 ? getAggregatedPart(selectedParts) : parts[activeIndex];
  const hasSentences = usePartHasSentences(bookId, lesson.id, selectedPartIds.length > 0 ? selectedPartIds : activePart ? [activePart.id] : [], Boolean(activePart && activePart.vocab.total > 0));

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      // Reader/grammar windows open over this one; they own the arrow keys.
      // DOM order is not stacking order, so any other modal means this one is covered.
      const ownDialog = rootRef.current?.closest('[role="dialog"]');
      const coveredByDialog = [...document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"]')]
        .some((dialog) => dialog !== ownDialog && !dialog.contains(rootRef.current));
      if (coveredByDialog) return;
      const next = parts[activeIndex + (event.key === 'ArrowLeft' ? -1 : 1)];
      if (next) onPartChange([next.id]);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [activeIndex, onPartChange, parts]);

  if (!activePart) return null;

  // The Test tab shows the lesson's closing scene (its last part's picture) in a gold frame.
  const picturePartId = isTest ? parts[parts.length - 1]?.id ?? activePart.id : activePart.id;
  const imageSrc = illustrationsByPart[picturePartId] ?? illustrationsByPart[activePart.id] ?? fallbackImageSrc;
  const isIllustration = Boolean(illustrationsByPart[picturePartId] ?? illustrationsByPart[activePart.id]) || fallbackIsIllustration;

  // The Test tab fans the lesson's earlier scenes out behind its closing scene (up to two, oldest first).
  const behindSrcs = isTest
    ? parts.slice(-3, -1).flatMap((part) => illustrationsByPart[part.id] ?? []).filter((src) => src !== imageSrc)
    : [];

  const stored = modes[activePart.id];
  const mode = stored && isModeAvailable(activePart, stored) ? stored : getDefaultMode(activePart);

  const practiceTarget = selectedPartIds.length > 1 ? selectedPartIds : activePart.id;
  const practiceIntent = (activity: ActivityType): PracticeIntent => ({
    activeBookId: bookId,
    selectedLessons: [lesson.id],
    selectedLessonParts: { [getLessonSelectionKey(bookId, lesson.id)]: Array.isArray(practiceTarget) ? practiceTarget : [practiceTarget] },
    activity,
  });
  const handleStart = () => {
    if (mode === 'vocab') {
      openNow(preparePracticeLaunch(practiceIntent(vocabWay)),
        () => onStartPractice(lesson.id, practiceTarget, vocabWay));
    } else if (mode === 'grammar' && activePart.grammar) {
      const grammarIds = selectedParts.length > 1
        ? selectedParts.flatMap((part) => part.grammar ? [part.grammar.manifestId] : [])
        : [activePart.grammar.manifestId];
      openNow(prepareGrammarOpen(grammarIds),
        () => onOpenGrammarPart(grammarIds, () => onModeChange(activePart.id, 'reading')));
    } else {
      const target = { bookId, lessonId: lesson.id, partId: practiceTarget };
      openNow(prepareReadingOpen(target), () => onOpenReadingPart(target));
    }
  };
  const swipe = (step: 1 | -1) => {
    const next = parts[activeIndex + step];
    if (next) onPartChange([next.id]);
  };
  const handleSelectPart = (id: number) => {
    setTestFor(null);
    onPartChange([id]);
  };
  const handleTogglePart = (id: number) => {
    if (isTest) { handleSelectPart(id); return; }
    if (selectedPartIds.includes(id)) {
      if (selectedPartIds.length > 1) onPartChange(selectedPartIds.filter((partId) => partId !== id));
      return;
    }
    onPartChange([...selectedPartIds, id].sort((a, b) => a - b));
  };

  const modeButtons = isTest && testData ? (
    <LessonTestModeButtons
      test={testData.lesson}
      record={testRecord}
      selected={testMode}
      large={isDesktop}
      onSelect={(next) => setPickedTestMode({ lessonId: lesson.id, mode: next })}
    />
  ) : (
    <ModeButtons
      part={activePart}
      selected={mode}
      large={isDesktop}
      onSelect={(next) => onModeChange(activePart.id, next)}
      vocabWay={vocabWay}
      onVocabWayChange={onVocabWayChange}
    />
  );
  const partTabs = (className: string) => (
    <PartTabs
      parts={parts}
      selectedPartIds={selectedPartIds}
      onSelectPart={handleSelectPart}
      onTogglePart={handleTogglePart}
      test={testData ? {
        selected: isTest,
        passed: isLessonTestPassed(testRecord),
        onSelect: () => { setTestFor(lesson.id); void loadLessonTest().catch(() => {}); },
      } : undefined}
      className={className}
    />
  );
  const actions = isTest ? (
    // The review tone turns the start button honey: the test is the lesson's one gold action.
    <div data-tone="review" className="flex flex-col gap-2">
      <LessonActions
        label={lessonTestStartLabel(testMode, pausedTestMode === testMode)}
        onStart={() => onOpenTest(testMode)}
        onStartIntent={() => { void loadLessonTest().catch(() => {}); }}
      />
      {canReviewTest && (
        <ActionButton
          variant="secondary"
          size="lg"
          fullWidth
          className="whitespace-nowrap text-lg tracking-normal"
          onClick={onOpenTestReview}
          onPointerEnter={() => { void loadLessonTest().catch(() => {}); }}
        >
          Scripts &amp; answers
        </ActionButton>
      )}
    </div>
  ) : (
    <LessonActions
      label={mode === 'vocab' ? vocabWayStartLabel(vocabWay) : undefined}
      onStart={handleStart}
      onStartIntent={() => {
        if (mode === 'vocab') void prefetchPractice(practiceIntent(vocabWay));
      }}
      onOpenPracticeHub={() => setIsPracticeHubOpen(true)}
      isPracticeHubOpen={isPracticeHubOpen}
    />
  );
  const practiceHubDrawer = (
    <PracticeHubDrawer
      canQuiz={activePart.vocab.total > 0}
      canReadSentences={hasSentences}
      isOpen={isPracticeHubOpen}
      onClose={() => setIsPracticeHubOpen(false)}
      onSelect={(activity) => {
        openNow(preparePracticeLaunch(practiceIntent(activity)), () => {
          setIsPracticeHubOpen(false);
          onStartPractice(lesson.id, practiceTarget, activity);
        });
      }}
    />
  );

  const picture = (className: string, compact = false) => (isTest && behindSrcs.length > 0 ? (
    <TestPictureFan front={imageSrc} isIcon={!isIllustration} behind={behindSrcs} onSwipe={swipe} compact={compact} />
  ) : (
    <LessonPicture src={imageSrc} isIcon={!isIllustration} onSwipe={swipe} className={className} />
  ));
  const title = (desktop: boolean) => (isTest && testData
    ? <LessonTestTitle lessonLabel={lesson.label} test={testData.lesson} record={testRecord} isDesktop={desktop} />
    : <LessonTitle lesson={lesson} part={activePart} selectedPartIds={selectedPartIds} isDesktop={desktop} />);

  const backButton = (
    <button
      type="button"
      onClick={onClose}
      className="-ml-2 mb-3 flex w-fit items-center gap-1 rounded-compact px-2 py-1.5 text-base font-black text-ui-muted-strong outline-none hover:text-ui-ink-strong focus-ring"
    >
      <AppIcon name="next" size={18} className="-scale-x-100" />
      <span>Learn</span>
    </button>
  );

  if (isDesktop) {
    // Picture width follows both the free width and the free height (16:9), so it grows with the window.
    const pictureWidth = 'min(calc(100cqw - 7rem - 21.25rem - 3.5rem), calc((100cqh - 10.5rem) * 16 / 9))';
    return (
      <div ref={rootRef} className="flex min-h-0 flex-1 overflow-y-auto pb-[4dvh] [container-type:size] custom-scrollbar">
        <div
          className="m-auto grid grid-cols-[var(--picture-w)_21.25rem] gap-x-14 px-14 py-8"
          style={{ '--picture-w': pictureWidth } as React.CSSProperties}
        >
          <div className="flex flex-col">
            {backButton}
            {picture('rounded-modal')}
            {partTabs('mt-3.5')}
          </div>
          {/* The Test tab has the Part tabs' shape: its title block stands where they list their modes. The faces (chat) sit in the back button's row, so the title still lines up with the picture. */}
          <div className="flex flex-col">
            <div className="flex h-12 items-start justify-end"><GlobalPresenceButton /></div>
            {title(true)}
            <HereButton lesson={lessonKey(bookId, lesson.id)} />
            {modeButtons && <div className="mt-6">{modeButtons}</div>}
            <div className="mt-auto pt-5">{actions}</div>
          </div>
        </div>
        {practiceHubDrawer}
      </div>
    );
  }

  return (
    <div ref={rootRef} className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto custom-scrollbar">
        <div className="mx-auto w-full max-w-xl">
          <div className="px-4 pt-3">
            <div className="flex items-start justify-between">{backButton}<GlobalPresenceButton /></div>
            {picture('max-h-[38vh] rounded-modal', true)}
          </div>
          {partTabs('mx-4 mt-2')}
          <div className="px-4 pt-4">{title(false)}<HereButton lesson={lessonKey(bookId, lesson.id)} /></div>
          <div className="px-4 pb-3 pt-3">
            {modeButtons}
          </div>
        </div>
      </div>
      <div className="relative shrink-0">
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-full h-8 bg-gradient-to-t from-ui-canvas to-transparent" />
        <div className="mx-auto w-full max-w-xl px-4 pb-sheet-safe pt-2">{actions}</div>
      </div>
      {practiceHubDrawer}
    </div>
  );
}

function LessonFrame({ ariaLabel, onClose, children }: { ariaLabel: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const modalFocus = useModalFocus({ containerRef: ref, isActive: true, onEscape: onClose });
  return (
    <WorkspaceWindow
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      tabIndex={-1}
      onKeyDown={modalFocus.onKeyDown}
      // Its own rung, below the grammar/reader windows that open over it.
      layer="overlay"
    >
      {children}
    </WorkspaceWindow>
  );
}

/**
 * One lesson, one part at a time. A full-screen page at every size (WorkspaceWindow pads by the side nav, so the nav
 * stays usable); lg+ is two columns, below that one centred column.
 */
export function LessonWindow({ lesson, isHidden, onClose, ...bodyProps }: LessonWindowProps) {
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const [modeState, setModeState] = useState<{ lessonId: number | null; byPart: Record<number, PartModeKey> }>({
    lessonId: null,
    byPart: {},
  });
  const lessonId = lesson?.id ?? null;
  const modes = modeState.lessonId === lessonId ? modeState.byPart : {};
  const onModeChange = (partId: number, mode: PartModeKey) => setModeState({
    lessonId,
    byPart: { ...modes, [partId]: mode },
  });

  // Kept across parts and lessons while the window lives: a learner who picks Quiz usually wants it again.
  const [vocabWay, setVocabWay] = useState<VocabWay>('flashcards');

  const [testLesson, setTestLesson] = useState<{ lessonId: number; mode: LessonTestMode } | null>(null);
  /** The test window opens on Scripts & answers instead of a new test. */
  const [testReview, setTestReview] = useState(false);
  const isOpen = Boolean(lesson) && !isHidden;
  const viewing = lesson ? lessonKey(bodyProps.bookId, lesson.id) : null;
  useEffect(() => {
    useAppStore.getState().setSocial({ socialViewingLesson: viewing });
    return () => useAppStore.getState().setSocial({ socialViewingLesson: null });
  }, [viewing]);
  const ariaLabel = lesson ? `${lesson.label}: ${getEnglishLessonTitle(lesson.title)}` : 'Lesson';
  const body = lesson && (
    <LessonBody
      lesson={lesson}
      isDesktop={isDesktop}
      modes={modes}
      onModeChange={onModeChange}
      vocabWay={vocabWay}
      onVocabWayChange={setVocabWay}
      onClose={onClose}
      onOpenTest={(nextMode) => { setTestReview(false); setTestLesson({ lessonId: lesson.id, mode: nextMode }); }}
      onOpenTestReview={() => { setTestReview(true); setTestLesson({ lessonId: lesson.id, mode: 'both' }); }}
      {...bodyProps}
    />
  );

  return createPortal(
    <AnimatePresence>
      {isOpen && <LessonFrame key="lesson-window" ariaLabel={ariaLabel} onClose={onClose}>{body}</LessonFrame>}
      {isOpen && testLesson !== null && testLesson.lessonId === lessonId && (
        <Suspense key="lesson-test" fallback={null}>
          <LessonTestWindow bookId={bodyProps.bookId} lessonId={testLesson.lessonId} mode={testLesson.mode} review={testReview} onClose={() => setTestLesson(null)} />
        </Suspense>
      )}
    </AnimatePresence>,
    document.body,
  );
}
