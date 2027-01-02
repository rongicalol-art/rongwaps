import type { PracticeText, SentenceAudio } from './grammarPractice';

export interface AlignedWord {
  w: string;
  start: number;
  end: number;
  charStart?: number;
  charEnd?: number;
}

/** One spoken syllable's timing from character-level forced alignment. */
export interface AlignedChar {
  charStart: number;
  charEnd: number;
  start: number;
  end: number;
  score?: number;
}

export interface AlignedLine {
  index: number;
  speaker: string;
  text: string;
  start: number;
  end: number;
  words: AlignedWord[];
  chars?: AlignedChar[];
  score?: number;
  unmatched?: boolean;
}

export interface DialogueAlignment {
  audioFile: string;
  lessonId: number;
  dialogueNumber: number;
  trimSec: number;
  lines: AlignedLine[];
}

/** One line of a dialogue, exposed as a flowing paragraph in readings. */
export interface ReadingParagraph {
  speaker: string;
  traditional: string;
  simplified: string;
  pinyin: string;
  english: string;
  /** Recording of this line, used when the book has no hosted track. */
  audio?: SentenceAudio;
}

/** Font size preference for reader mode */
export type ReaderTextSize = 'normal' | 'large' | 'extra-large';

/** Chinese with its reading, for text a learner may see with pinyin on. */
export interface ReadChinese extends PracticeText {
  pinyin: string;
}

/**
 * A question after a reading (content/reading-questions/, merged at export), from the book's own list. A right answer
 * shows and plays the sentence that says so.
 */
export interface ReadingQuestion extends ReadChinese {
  /** Three answers; the reader mixes them. */
  options: ReadChinese[];
  /** Index of the right option as authored. */
  answer: number;
  /** The sentence of the reading that answers it. */
  proof: ReadChinese & {
    /** Paragraph index, for the speaker. */
    line: number;
    /** The words in the sentence that answer the question; marked. */
    clue: PracticeText;
    audio?: SentenceAudio;
  };
}

/** A dialogue-as-reading, paragraph by paragraph. */
export interface ReadingRecord {
  id: string;
  bookId: number;
  lessonId: number;
  dialogueNumber: number;
  title: string;
  setting: string;
  printedPages: number[];
  audioReference: string;
  paragraphs: ReadingParagraph[];
  questions?: ReadingQuestion[];
}

/** An optional hero illustration shown at the top of a reading narrative. */
export interface ReadingIllustration {
  url: string;
  alt: string;
}
