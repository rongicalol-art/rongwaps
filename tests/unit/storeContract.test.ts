import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ACCOUNT_SWITCH_DEFAULTS,
  PERSISTED_KEYS,
  useAppStore,
} from '../../src/store/useAppStore';
import { createEmptySessionProgress } from '../../src/utils/srs/reviewProgress';

/**
 * The store's persistence contract. The legacy store persisted exactly these
 * keys under 'rongwaps-storage'; this test fails if a slice key gains or
 * loses persistence silently.
 */
const EXPECTED_PERSISTED_KEYS = [
  'lastActiveUserId',
  'displayName', 'avatarColor', 'coverPreset', 'avatarPath', 'coverPath', 'googlePhoto',
  'activeBookId',
  'characterPreference',
  'favorites',
  'srsData',
  'learningBatches',
  'reviewEvents',
  'pendingReviewEvents',
  'reviewArchive',
  'dailyReviewPlan',
  'learnedCards',
  'sessionProgressIndex',
  'sessionCardOrder',
  'sessionAnswers',
  'deckExclusions',
  'progressResetSeen',
  'streakCelebratedDay',
  'wordConfusions',
  'sentencesRead',
  'syncCheckpoint',
  'activeTab',
  'activeActivity',
  'practiceContext',
  'isReviewMode',
  'selectedBooks',
  'selectedLessonParts',
  'lastOpenedLessons',
  'customFolders',
  'foldersSyncedUserId',
  'libraryActiveFolder',
  'localFlashcards',
  // Grammar progress
  'startedPartIds',
  'completedPageIds',
  'completedPartIds',
  // Lesson progress (readings read, lessons marked done, study days, old-rule check per book, Start Here)
  'readReadingIds',
  'readingStyle',
  'lessonDoneMarks',
  'studyDays',
  'legacyDoneBooks',
  'startHereCompletedLessons',
  'startHerePassed',
  // Practice preferences
  'preset',
  'pace',
  'correctDelayMs',
  'wrongDelayMs',
  'betweenCardsMs',
  'flowFrontDelayMs',
  'flowBackDelayMs',
  'autoAdvanceCorrect',
  'autoAdvanceWrong',
  'repeatMistakes',
  'pronunciationRate',
  'autoPlayAudio',
  'replayAudioAfterAnswer',
  'speakDefinition',
  'showPinyin',
  'toneColors',
  'showTranslation',
  'simpleDefinitions',
  'hideExamplePinyin',
  'characterFont',
  'appearance',
  'quizFormat',
  'quizQuestionType',
  'quizChoiceType',
  'listeningChoiceType',
  'typingPromptType',
  'matchPairType',
  'dockStyle',
  'dockAutoHide',
  'flowExamples',
  'flowSpeakTranslation',
  'flowRepeatPause',
  'sentencesIncludeReadings',
  // Study together (local choices only)
  'showOnline',
  'showProfile',
  'socialMuted',
  // Lesson tests (local to this device for now)
  'lessonTests',
  'lessonTestAttempt',
  'lessonTestLast',
  // Study reminders on this device (on, time, asked once)
  'studyReminder',
].sort();

test('persisted key set matches the declared slices contract exactly', () => {
  assert.deepEqual([...PERSISTED_KEYS].sort(), EXPECTED_PERSISTED_KEYS);
});

/**
 * The account-switch reset contract. This state is cleared whenever a
 * different account signs in; a key added here without a corresponding reset
 * (or vice versa) leaks one account's cached state into another's.
 */
const ACCOUNT_SWITCH_RESET_KEYS = [
  'displayName', 'avatarColor', 'coverPreset', 'avatarPath', 'coverPath', 'googlePhoto',
  'srsData',
  'learningBatches',
  'reviewEvents',
  'pendingReviewEvents',
  'reviewArchive',
  'dailyReviewPlan',
  'learnedCards',
  'favorites',
  'customFolders',
  'foldersSyncedUserId',
  'sessionProgress',
  'sessionProgressIndex',
  'sessionCardOrder',
  'sessionAnswers',
  'deckExclusions',
  'streakCelebratedDay',
  'wordConfusions',
  'sentencesRead',
  'selectedLessonParts',
  'lastOpenedLessons',
  'selectedBooks',
  'activeActivity',
  'practiceContext',
  'lastActivity',
  'lastCloudUpdate',
  // Session-scoped review snapshot: a pinned due-set must never leak
  // into another account's view (added with the stale-snapshot fix).
  'activeReviewSessionCards',
  // Sync status + message: a failed sync is surfaced on the profile screen, so
  // its message must not follow the previous account into the new one.
  'syncStatus',
  'syncError',
  // The pull cursor + upload baseline of the previous account.
  'syncCheckpoint',
  // Library view pointers into account-scoped folders: clearing the folder
  // list without them pins the library to a folder that no longer exists.
  'libraryActiveFolder',
  'libraryActiveView',
  // Grammar progress is account-scoped
  'startedPartIds',
  'completedPageIds',
  'completedPartIds',
  // Readings read, lessons marked done, study days and Start Here progress are the account's too.
  'readReadingIds',
  'lessonDoneMarks',
  'studyDays',
  'legacyDoneBooks',
  'startHereCompletedLessons',
  'startHerePassed',
  // Study together: live state and blocks belong to the signed-in account.
  'race', 'racePlaying', 'racePending', 'raceStatus', 'challenge', 'challengePlaying', 'challengeStartedAt', 'challengeKey', 'challengeDoneMs', 'socialBlocks', 'socialSafety', 'socialOnlineTotal', 'socialChat', 'socialCards', 'socialCheer', 'socialCounts', 'socialInvite', 'socialMe', 'socialMentionDraft',
  'socialFaces', 'socialPartyChat', 'socialOnline', 'socialPanel', 'socialPeople', 'socialRooms', 'socialStatus', 'socialChatRead', 'socialChatUnread', 'socialFriends', 'socialInbox', 'socialThreads', 'socialSaved', 'socialRecent', 'socialUsername', 'socialViewingLesson', 'socialStudying', 'socialHere',
  'socialMentions', 'socialMentionToast', 'socialMentionTarget', 'socialReadingParty',
  // Lesson test scores and the attempt in progress belong to the signed-in account.
  'lessonTests', 'lessonTestAttempt', 'lessonTestLast',
  // A device's study reminders belong to the account that turned them on (sign-out turns them off).
  'studyReminder',
].sort();

test('account-switch defaults match the reset contract exactly', () => {
  assert.deepEqual(Object.keys(ACCOUNT_SWITCH_DEFAULTS).sort(), ACCOUNT_SWITCH_RESET_KEYS);
  assert.deepEqual(ACCOUNT_SWITCH_DEFAULTS.sessionProgress, createEmptySessionProgress());
});

test('resetAccountScopedState clears account-scoped state and nothing else', () => {
  const store = useAppStore;

  // Simulate a signed-in user's state.
  store.setState({
    srsData: { card_a: { cardId: 'card_a', interval: 1, repetition: 1, efactor: 2.5, nextReviewDate: 0 } },
    learnedCards: ['card_a'],
    favorites: ['word_你好'],
    customFolders: [{ id: 'f1', name: 'Mine', color: 'blue' }],
    libraryActiveFolder: 'f1',
    libraryActiveView: 'folder',
    foldersSyncedUserId: 'user-a',
    sessionProgress: { startTime: 1, cardsReviewed: 5, cardsLearned: 2 },
    sessionProgressIndex: { key: 3 },
    deckExclusions: { 'vocab-1-2': ['card_x'] },
    streakCelebratedDay: '2026-10-15',
    sentencesRead: { '1:2:1': 5 },
    selectedLessonParts: { '1:2': [1] },
    selectedBooks: [1],
    activeActivity: 'quiz',
    lastActivity: 'quiz',
    lastCloudUpdate: '2026-01-01T00:00:00.000Z',
    syncCheckpoint: { userId: 'user-a', cursor: '2026-01-01T00:00:00.000Z', srs: {} },
    activeReviewSessionCards: ['card_a'],
    syncStatus: 'error',
    syncError: "Couldn't save your progress.",
    // Grammar progress (account-scoped)
    startedPartIds: ['b1-l1-p1'],
    completedPageIds: ['b1-l1-g1'],
    completedPartIds: ['b1-l1-p1'],
    readReadingIds: ['B1L01-R01'],
    lessonDoneMarks: { b1l01: { done: true, at: '2026-11-08T00:00:00.000Z' } },
    startHereCompletedLessons: [1, 2],
    startHerePassed: true,
    // Account-agnostic state that must survive the switch:
    activeTab: 'library',
    activeBookId: 1,
    characterPreference: 'simplified',
    isReviewMode: true,
    localFlashcards: [],
    lastActiveUserId: 'user-a',
    preset: 'comfortable',
    pace: 28,
  });

  store.getState().resetAccountScopedState();

  const state = store.getState();
  assert.deepEqual(state.srsData, {});
  assert.deepEqual(state.learnedCards, []);
  assert.deepEqual(state.favorites, []);
  assert.deepEqual(state.customFolders, []);
  assert.equal(state.libraryActiveFolder, 'all');
  assert.equal(state.libraryActiveView, 'home');
  assert.equal(state.foldersSyncedUserId, null);
  assert.deepEqual(state.sessionProgress, createEmptySessionProgress());
  assert.deepEqual(state.sessionProgressIndex, {});
  assert.deepEqual(state.deckExclusions, {});
  assert.equal(state.streakCelebratedDay, null);
  assert.deepEqual(state.sentencesRead, {});
  assert.deepEqual(state.selectedLessonParts, {});
  assert.deepEqual(state.selectedBooks, []);
  assert.equal(state.activeActivity, null);
  assert.equal(state.lastActivity, null);
  assert.equal(state.lastCloudUpdate, null);
  assert.equal(state.syncCheckpoint, null);
  assert.deepEqual(state.activeReviewSessionCards, null);
  assert.equal(state.syncStatus, 'idle');
  assert.equal(state.syncError, null);
  assert.deepEqual(state.startedPartIds, []);
  assert.deepEqual(state.completedPageIds, []);
  assert.deepEqual(state.completedPartIds, []);
  assert.deepEqual(state.readReadingIds, []);
  assert.deepEqual(state.lessonDoneMarks, {});
  assert.deepEqual(state.startHereCompletedLessons, []);
  assert.equal(state.startHerePassed, false);

  // Account-agnostic state survives.
  assert.equal(state.activeTab, 'library');
  assert.equal(state.activeBookId, 1);
  assert.equal(state.characterPreference, 'simplified');
  assert.equal(state.isReviewMode, true);
  assert.equal(state.lastActiveUserId, 'user-a');
  assert.equal(state.preset, 'comfortable');
  assert.equal(state.pace, 28);
});

test('persist version 3 migrates all older script choices to traditional without losing preferences', async () => {
  const options = useAppStore.persist.getOptions();
  assert.equal(options.version, 3);
  for (const version of [0, 1, 2]) {
    const migrated = await options.migrate?.({ characterPreference: 'simplified', characterFont: 'kai', showPinyin: false }, version);
    assert.equal(migrated?.characterPreference, 'traditional');
    assert.equal(migrated?.characterFont, 'kai');
    assert.equal(migrated?.showPinyin, false);
  }
});

test('hydration retires the standalone Pinyin activity and keeps its quiz prompt preference', () => {
  const { merge } = useAppStore.persist.getOptions();
  const current = useAppStore.getState();
  const restored = merge?.({
    activeActivity: 'pinyin', lastActivity: 'pinyin', activeQuizMode: 'typing', practiceContext: 'lesson', typingPromptType: 'meaning',
  }, current);
  assert.equal(restored?.activeActivity, null);
  assert.equal(restored?.practiceContext, null);
  assert.equal(restored?.lastActivity, 'quiz');
  assert.equal(restored?.typingPromptType, 'meaning');
  assert.equal(Object.hasOwn(restored ?? {}, 'activeQuizMode'), false);
});

test('losing the stored saved words also drops their sync starting point, so the next pull cannot read it as removals', () => {
  const { merge } = useAppStore.persist.getOptions();
  const syncCheckpoint = { userId: 'user-a', cursor: 'c', srs: {}, learned: ['x'], favorites: ['a', 'b'] };
  const current = useAppStore.getState();
  for (const broken of [{ favorites: null, syncCheckpoint }, { syncCheckpoint }]) {
    const restored = merge?.(broken, current) as typeof current;
    assert.equal(restored.syncCheckpoint?.favorites, undefined);
    assert.deepEqual(restored.syncCheckpoint?.learned, ['x']);
  }
  const kept = merge?.({ favorites: ['a'], syncCheckpoint }, current) as typeof current;
  assert.deepEqual(kept.syncCheckpoint?.favorites, ['a', 'b']);
});
