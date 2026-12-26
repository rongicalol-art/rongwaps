import type { ReadingStyle } from '../../utils/pinyin/zhuyin';

export type PracticePreset = 'comfortable' | 'balanced' | 'sprint' | 'custom';
export type MistakeRepeat = 'off' | 'soon' | 'end';
export type CharacterFont = 'huninn' | 'kai';
export type Appearance = 'light' | 'dark';
export type QuizFormatPreference = 'mixed' | 'fixed';
export type QuizQuestionType = 'hanzi' | 'pinyin' | 'meaning';
export type QuizChoiceType = 'meaning' | 'hanzi' | 'pinyin';
export type ListeningChoiceType = 'meaning' | 'hanzi' | 'pinyin';
export type TypingPromptType = 'hanzi' | 'meaning';
export type MatchPairType = 'characters' | 'audio' | 'mixed';
export type PracticeDockStyle =
  | 'bottom-center'
  | 'bottom-right'
  | 'right-column'
  | 'right-middle'
  | 'top-right'
  | 'left-column';

export const PRACTICE_DOCK_STYLE_OPTIONS: ReadonlyArray<{ value: PracticeDockStyle; label: string }> = [
  { value: 'bottom-center', label: 'Bottom center' },
  { value: 'bottom-right', label: 'Bottom right' },
  { value: 'right-column', label: 'Right column' },
  { value: 'right-middle', label: 'Right middle' },
  { value: 'top-right', label: 'Top right' },
  { value: 'left-column', label: 'Left column' },
];

export interface PracticePreferences {
  preset: PracticePreset;
  pace: number;
  correctDelayMs: number;
  wrongDelayMs: number;
  betweenCardsMs: number;
  flowFrontDelayMs: number;
  flowBackDelayMs: number;
  autoAdvanceCorrect: boolean;
  autoAdvanceWrong: boolean;
  repeatMistakes: MistakeRepeat;
  pronunciationRate: number;
  autoPlayAudio: boolean;
  replayAudioAfterAnswer: boolean;
  speakDefinition: boolean;
  showPinyin: boolean;
  /** Pinyin, or zhuyin beside the characters. `showPinyin` and the other switches show or hide whichever is chosen. */
  readingStyle: ReadingStyle;
  toneColors: boolean;
  showTranslation: boolean;
  simpleDefinitions: boolean;
  hideExamplePinyin: boolean;
  characterFont: CharacterFont;
  /** Warm off-white or warm charcoal; applied by useAppearance. */
  appearance: Appearance;
  /** Mixed: the director varies the vocab quiz. Fixed: the chosen question and choice formats. */
  quizFormat: QuizFormatPreference;
  quizQuestionType: QuizQuestionType;
  quizChoiceType: QuizChoiceType;
  listeningChoiceType: ListeningChoiceType;
  typingPromptType: TypingPromptType;
  matchPairType: MatchPairType;
  dockStyle: PracticeDockStyle;
  /** Fade the practice dock when idle. */
  dockAutoHide: boolean;
  /** Flashcard Flow also plays the card's top example sentence. */
  flowExamples: boolean;
  /** Flow speaks a sentence's English after it (Sentences, flashcard examples). */
  flowSpeakTranslation: boolean;
  /** Flow waits as long as a sentence after playing it, so it can be repeated aloud. */
  flowRepeatPause: boolean;
  /** Sentences also lists the readings' sentences (dialogue lines, Reading, essays), not just the lessons' authored examples. */
  sentencesIncludeReadings: boolean;
}

type PaceTimings = Pick<
  PracticePreferences,
  'correctDelayMs' | 'wrongDelayMs' | 'betweenCardsMs' | 'flowFrontDelayMs' | 'flowBackDelayMs'
>;

const lerp = (slow: number, fast: number, pace: number) =>
  Math.round(slow + (fast - slow) * (Math.min(100, Math.max(0, pace)) / 100));

export function getPaceTimings(pace: number): PaceTimings {
  return {
    correctDelayMs: lerp(400, 100, pace),
    wrongDelayMs: lerp(4200, 1100, pace),
    betweenCardsMs: lerp(200, 30, pace),
    flowFrontDelayMs: lerp(1600, 350, pace),
    flowBackDelayMs: lerp(2400, 650, pace),
  };
}

export function getPaceLabel(pace: number) {
  if (pace < 35) return 'Careful';
  if (pace < 70) return 'Balanced';
  return 'Rapid';
}

const PRESET_PACE: Record<Exclude<PracticePreset, 'custom'>, number> = {
  comfortable: 28,
  balanced: 58,
  sprint: 90,
};

export const DEFAULT_PREFERENCES: PracticePreferences = {
  preset: 'balanced',
  pace: PRESET_PACE.balanced,
  ...getPaceTimings(PRESET_PACE.balanced),
  autoAdvanceCorrect: true,
  autoAdvanceWrong: false,
  repeatMistakes: 'off',
  pronunciationRate: 1,
  autoPlayAudio: true,
  replayAudioAfterAnswer: false,
  speakDefinition: true,
  showPinyin: true,
  readingStyle: 'pinyin',
  toneColors: true,
  showTranslation: true,
  simpleDefinitions: false,
  hideExamplePinyin: true,
  characterFont: 'kai',
  appearance: 'light',
  quizFormat: 'mixed',
  quizQuestionType: 'hanzi',
  quizChoiceType: 'meaning',
  listeningChoiceType: 'meaning',
  typingPromptType: 'hanzi',
  matchPairType: 'mixed',
  dockStyle: 'bottom-center',
  dockAutoHide: false,
  flowExamples: true,
  flowSpeakTranslation: false,
  flowRepeatPause: false,
  sentencesIncludeReadings: false,
};

export interface PracticePreferencesActions {
  updatePreferences: (preferences: Partial<PracticePreferences>) => void;
  updatePracticePreferences: (preferences: Partial<PracticePreferences>) => void;
  setPace: (pace: number) => void;
  setPracticePace: (pace: number) => void;
  applyPreset: (preset: Exclude<PracticePreset, 'custom'>) => void;
  applyPracticePreset: (preset: Exclude<PracticePreset, 'custom'>) => void;
  resetPreferences: () => void;
  resetPracticePreferences: () => void;
}

export type PracticePreferencesState = PracticePreferences & PracticePreferencesActions;

export const PRACTICE_PREFERENCES_PERSISTED_KEYS = [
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
  'readingStyle',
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
] as const;

export const PRACTICE_PREFERENCES_ACCOUNT_SWITCH_DEFAULTS = {};

export function normalizePracticePreferences(persisted: unknown): PracticePreferences {
  const preferences = (
    typeof persisted === 'object' && persisted !== null ? { ...persisted } : {}
  ) as Partial<PracticePreferences> & { focusMode?: boolean; instantChoiceCheck?: boolean };
  delete preferences.focusMode;
  delete preferences.instantChoiceCheck;

  if (preferences.autoAdvanceCorrect === false && preferences.preset && preferences.preset !== 'custom') {
    preferences.autoAdvanceCorrect = true;
  }
  if ((preferences.characterFont as string) === 'sans') {
    preferences.characterFont = 'huninn';
  }
  if (preferences.appearance !== 'light' && preferences.appearance !== 'dark') {
    preferences.appearance = DEFAULT_PREFERENCES.appearance;
  }
  if (preferences.readingStyle !== 'zhuyin') {
    preferences.readingStyle = DEFAULT_PREFERENCES.readingStyle;
  }
  if (preferences.quizFormat !== 'mixed' && preferences.quizFormat !== 'fixed') {
    preferences.quizFormat = DEFAULT_PREFERENCES.quizFormat;
  }
  const pace = typeof preferences.pace === 'number' ? preferences.pace : DEFAULT_PREFERENCES.pace;
  return {
    ...DEFAULT_PREFERENCES,
    ...preferences,
    ...getPaceTimings(pace),
  };
}

type SetState = (
  partial:
    | Partial<PracticePreferencesState>
    | ((state: PracticePreferencesState) => Partial<PracticePreferencesState>),
) => void;

export function createPracticePreferencesSlice(set: SetState): PracticePreferencesState {
  const update = (preferences: Partial<PracticePreferences>) =>
    set((state) => ({
      ...preferences,
      preset: preferences.preset ?? (Object.keys(preferences).some((k) => k === 'pace') ? 'custom' : state.preset),
    }));

  const setPace = (pace: number) =>
    set({ pace, ...getPaceTimings(pace), preset: 'custom' });

  const applyPreset = (preset: Exclude<PracticePreset, 'custom'>) => {
    const pace = PRESET_PACE[preset];
    set({ preset, pace, ...getPaceTimings(pace) });
  };

  const reset = () => set(DEFAULT_PREFERENCES);

  return {
    ...DEFAULT_PREFERENCES,
    updatePreferences: update,
    updatePracticePreferences: update,
    setPace,
    setPracticePace: setPace,
    applyPreset,
    applyPracticePreset: applyPreset,
    resetPreferences: reset,
    resetPracticePreferences: reset,
  };
}

export function selectPracticePreferences(state: PracticePreferences): PracticePreferences {
  return Object.fromEntries(
    PRACTICE_PREFERENCES_PERSISTED_KEYS.map((key) => [key, state[key]]),
  ) as unknown as PracticePreferences;
}
