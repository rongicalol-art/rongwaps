/** The 29 mouth positions the drawing can make. */
export type MouthSoundId =
  | 'b' | 'p' | 'm' | 'f'
  | 'd' | 't' | 'n' | 'l'
  | 'g' | 'k' | 'h'
  | 'z' | 'c' | 's'
  | 'zh' | 'ch' | 'sh' | 'r'
  | 'j' | 'q' | 'x'
  | 'a' | 'o' | 'e' | 'i' | 'u' | 'ü'
  | '-n' | '-ng';

export type Tone = 1 | 2 | 3 | 4;
/**
 * How a beat sounds, drawn as one line: the four tones, `low` (tone 3 inside a word, which never comes back up) and
 * `light` (a beat with no tone of its own).
 */
export type Tune = Tone | 'low' | 'light';

/** A syllable in its three pieces. The initial is '' when there is none. `fin` is written as pinyin writes it. */
export interface Pieces { ini: string; fin: string; tone: Tone }

/**
 * A recording: a word of `WORDS`, a syllable of the pronunciation pack ("ma1"), or a line of the Lesson 1 dialogue.
 */
export type Clip = string | { file: string; start: number; end: number };

/** One thing on the stage. The other cards of a step wait as keys under it. */
export interface StageCard {
  /** A word of `WORDS`: its characters, pinyin, meaning and recording. */
  word?: string;
  hanzi?: string;
  pinyin?: string;
  meaning?: string;
  play?: Clip | Clip[];
  /** What its key says, when not the characters or the pinyin. */
  keyLabel?: string;
  pieces?: Pieces;
  tunes?: Tune[];
  /** When each beat is spoken in the recording, in ms, so its line is drawn as it is said. */
  beats?: Array<[start: number, end: number]>;
  sound?: MouthSoundId;
  /** Strokes of the character to light up (from, up to but not including), e.g. the person part of 你. */
  part?: [from: number, to: number];
}

/** What a line points at; the rest of the card steps back. */
export type Look = 'all' | 'hanzi' | 'pinyin' | 'pieces' | 'ini' | 'fin' | 'tone' | 'marks';
export type Figure = 'word' | 'tune' | 'mouth' | 'character' | 'scene';

/** One line of the teacher. `_word_` is set in the accent colour. */
export interface Beat {
  say: string;
  /** The card that steps onto the stage with this line (default: stays). */
  on?: number;
  look?: Look;
  /** `all`: every card is said in turn. `none`: the line is silent. Default: the card that steps on is said. */
  hear?: 'all' | 'none';
}

export interface ShowStep {
  k: 'show';
  figure: Figure;
  /** The illustration of a scene. */
  picture?: 'hello' | 'classmate';
  cards: StageCard[];
  beats: Beat[];
}

/** Pinyin that is spelled another way: `from` turns into `to`. */
export interface SpellingRow { from: string; to: string; word: string }
export interface SpellingStep { k: 'spelling'; rows: SpellingRow[]; beats: Beat[] }

export interface Choice {
  label?: string;
  hanzi?: string;
  tunes?: Tune[];
  icon?: 'puff' | 'noPuff';
}

/** What the stage shows before the answer: only the sound, or a part of the word. */
export type Shown = 'sound' | 'pinyin' | 'hanzi' | 'meaning';

export interface RoundItem {
  word?: string;
  /** For what is no word of the course: a syllable, or a character of a longer word. */
  hanzi?: string;
  pinyin?: string;
  meaning?: string;
  play?: Clip | Clip[];
  tunes?: Tune[];
  show?: Shown;
  ask?: string;
  choices?: Choice[];
  answer: number;
  /** The same syllable said each way, in the order of the choices: a wrong pick plays both, one after the other. */
  versions?: string[];
  /** Why, for a wrong pick. */
  because?: string;
}

/** Quick questions on one stage. */
export interface RoundStep {
  k: 'round';
  ask: string;
  show?: Shown;
  choices?: Choice[];
  columns?: 1 | 2 | 3;
  items: RoundItem[];
}

/** Put the pieces in order, one at a time. */
export interface BuildStep {
  k: 'build';
  say: string;
  word?: string;
  play?: Clip | Clip[];
  meaning?: string;
  /** A syllable: initial, final and tone, each picked from its own few. */
  syllable?: { pieces: Pieces; ini: string[]; fin: string[]; tone: Tone[] };
  /** A sentence: its words in order, and words that do not belong. */
  sentence?: { words: string[]; extra: string[] };
}

/** Say it out loud first, then hear it. Nobody is scored. */
export interface ReadStep { k: 'read'; say: string; words: string[] }
export interface ChartStep { k: 'chart'; beats: Beat[] }

export type Step = ShowStep | SpellingStep | RoundStep | BuildStep | ReadStep | ChartStep;

export type ChapterId = 1 | 2 | 3;
export interface StartHereLesson {
  id: number;
  chapter: ChapterId;
  title: string;
  /** What its row on the path shows: a taste of the lesson itself. */
  glyph: string;
  steps: Step[];
}
export interface Chapter { id: ChapterId; title: string }
