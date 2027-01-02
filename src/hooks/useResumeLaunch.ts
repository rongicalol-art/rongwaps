import { useCallback, useState } from 'react';
import { useAppStore } from '../store/useAppStore';
import type { PracticeContext } from '../store/slices/navigationSlice';
import type { ActivityType } from '../types/models';
import { getDeckIdentityKey, getSelectedLessonIds } from '../utils/lesson/lessonPartSelection';
import { clearQuizSnapshot, getFlashcardResume, getQuizResume, getSavedQuiz, quizSessionKey, stashQuizTypes, type ResumeState } from '../utils/srs/resumeState';

export interface PendingResume {
  /** What the learner tapped; Continue opens the saved session's own screen instead when it differs. */
  activity: NonNullable<ActivityType>;
  resume: ResumeState;
  context?: PracticeContext;
  /** What starting over clears: only the session it restarts, so the deck's other modes keep their place. */
  clearKeys: string[];
  /** The second button: begin this session again, or open the flashcards and leave the quiz saved. */
  startOverLabel: string;
  /** The deck the saved session belongs to, so the dialog can read its size. */
  deck: { bookId: number; lessons: number[]; isReview: boolean; isLibrary: boolean };
}

/**
 * A flashcard or quiz session that has saved progress asks before its window opens: the screen the
 * learner tapped from stays up behind the dialog. `intercept` returns true when it took the launch over.
 */
export function useResumeLaunch(open: (activity: ActivityType, context?: PracticeContext) => void) {
  const [pending, setPending] = useState<PendingResume | null>(null);

  const intercept = useCallback((activity: ActivityType, context?: PracticeContext) => {
    const state = useAppStore.getState();
    if (!activity || state.activeActivity) return false;
    // A race or a challenge link plays its own deck: the learner's saved place belongs to another deck.
    if (state.racePlaying || state.challengePlaying) return false;
    const isFlashcards = activity === 'flashcards' || activity === 'flashcards-library' || activity === 'flashcards-review';
    if (!isFlashcards && activity !== 'quiz') return false;
    const deck = {
      bookId: state.activeBookId,
      lessons: getSelectedLessonIds(state.selectedLessonParts, state.activeBookId),
      isReview: state.isReviewMode || activity === 'flashcards-review',
      isLibrary: activity === 'flashcards-library' || state.activeTab === 'library',
    };
    // The quiz picker asks Continue or New quiz itself, per quiz type. A daily review has one quiz only.
    if (activity === 'quiz' && state.quizFormat === 'mixed' && !deck.isReview) return false;
    const sessionKey = getDeckIdentityKey({
      activeBookId: deck.bookId,
      selectedLessons: deck.lessons,
      selectedLessonParts: state.selectedLessonParts,
      libraryActiveFolder: state.libraryActiveFolder,
      isReviewDeck: deck.isReview,
      isLibraryDeck: deck.isLibrary,
    });
    const cards = isFlashcards ? getFlashcardResume(sessionKey, state) : null;
    const quiz = getQuizResume(sessionKey, state);
    // One entry, two modes: the deck opens where it was left (last activity), whichever button was tapped.
    const resume = isFlashcards
      ? (state.lastActivity === 'quiz' && quiz) || cards || quiz
      : quiz;
    if (!resume) return false;
    const opensCardsInstead = isFlashcards && resume.mode === 'quiz' && !deck.isReview;
    // Restart quiz clears the quiz it asks about and the place it opens at, not the learner's quizzes of other types.
    const restarted = () => [...(getSavedQuiz(sessionKey, resume.quizTypes ?? [], state)?.keys ?? []), quizSessionKey(sessionKey)];
    const clearKeys = deck.isReview ? [...(cards?.keys ?? []), ...(quiz?.keys ?? [])] : opensCardsInstead ? [] : isFlashcards ? resume.keys : restarted();
    const startOverLabel = !isFlashcards ? 'Restart quiz' : opensCardsInstead ? 'Flashcards' : 'Study again';
    setPending({ activity, resume, clearKeys, startOverLabel, deck, context });
    return true;
  }, []);

  const launch = useCallback((continued: boolean) => {
    if (!pending) return;
    const types = continued && pending.resume.kind !== 'cards' ? pending.resume.quizTypes ?? null : null;
    // Mixed ([]) only means something while the mixed quiz is the chosen format.
    stashQuizTypes(types && (types.length > 0 || useAppStore.getState().quizFormat === 'mixed') ? types : null);
    setPending(null);
    open(continued && pending.resume.mode === 'quiz' ? 'quiz' : pending.activity, pending.context);
  }, [open, pending]);

  const onContinue = useCallback(() => launch(true), [launch]);
  const onStartOver = useCallback(() => {
    const { clearSessionProgressIndex } = useAppStore.getState();
    pending?.clearKeys.forEach((key) => { clearSessionProgressIndex(key); clearQuizSnapshot(key); });
    launch(false);
  }, [launch, pending]);
  /** Closing the question leaves the saved progress alone. */
  const onClose = useCallback(() => {
    setPending(null);
    useAppStore.getState().setIsReviewMode(false);
    useAppStore.getState().setActiveReviewSessionCards(null);
  }, []);

  return { pending, intercept, onContinue, onStartOver, onClose };
}
