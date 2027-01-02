import type { Flashcard } from '../../data/flashcards';
import type { SentenceAudio } from '../../types/models';
import { extractSearchVariants, sentenceMatchesForms, splitWordRanges } from './wordForms';
import {
  getCardPosition,
  getIdPosition,
  isExampleSourceAvailable,
} from '../lesson/curriculumPosition';

export interface RankedExample {
  chinese: string;
  pinyin: string;
  english: string;
  audio?: SentenceAudio;
  sourceCardId: string;
  sourceFront: string;
  sourceBookId: number;
  sourceLessonId: number;
  sourcePartId: number;
  rank: number;
}

export type RankedExampleGroupId =
  | 'current-match'
  | 'this-lesson'
  | 'previous-lessons'
  | 'other-lessons';

export interface RankedExampleGroup {
  id: RankedExampleGroupId;
  label: string;
  examples: RankedExample[];
}

/** What makes two sentences one: "A:你好嗎？" and "A：你好嗎?", 臺灣 and 台灣 are the same line printed twice. */
const sentenceKey = (text: string) => text.replace(/臺/g, '台').replace(/[^\p{L}\p{N}]/gu, '');

/**
 * Keep richer course sentences while adding official recordings from vocab packs. The word's own card
 * (`ownCardId`) brings its sentences with or without a recording: they were chosen for this word, also when
 * the same line hangs on the card as part of its lesson's text.
 */
export function includeVocabularyAudioExamples(primary: Flashcard[], vocabulary: Flashcard[], ownCardId?: string): Flashcard[] {
  const merged = new Map(primary.map((card) => [card.id, card]));
  for (const source of vocabulary) {
    const audioExamples = source.examples?.filter((example) => example.audio || source.id === ownCardId) ?? [];
    if (audioExamples.length === 0) continue;

    const existing = merged.get(source.id);
    if (!existing) {
      merged.set(source.id, { ...source, examples: audioExamples });
      continue;
    }

    const examples = [...(existing.examples ?? [])];
    for (const audioExample of audioExamples) {
      const index = examples.findIndex((example) => sentenceKey(example.chinese) === sentenceKey(audioExample.chinese));
      if (index === -1) examples.push(audioExample);
      else {
        const line = examples[index];
        examples[index] = { ...line, audio: line.audio ?? audioExample.audio, fromText: line.fromText && source.id !== ownCardId };
      }
    }
    merged.set(source.id, { ...existing, examples });
  }
  return [...merged.values()];
}

const RANKED_EXAMPLE_GROUPS: Array<Pick<RankedExampleGroup, 'id' | 'label'>> = [
  { id: 'current-match', label: 'Current match' },
  { id: 'this-lesson', label: 'This lesson' },
  { id: 'previous-lessons', label: 'Previous lessons' },
  { id: 'other-lessons', label: 'Other lessons' },
];

function getRankedExampleGroupId(rank: number): RankedExampleGroupId {
  if (rank === 1) return 'current-match';
  if (rank === 2 || rank === 3) return 'this-lesson';
  if (rank === 4) return 'previous-lessons';
  return 'other-lessons';
}

/**
 * Keeps the ranking contract in one place so the flashcard can present the
 * most useful context as a readable sequence instead of a flat sentence dump.
 * The helper preserves the order produced by findSmartExamplesForWord.
 */
export function groupRankedExamples(examples: readonly RankedExample[]): RankedExampleGroup[] {
  const groups = new Map<RankedExampleGroupId, RankedExampleGroup>(
    RANKED_EXAMPLE_GROUPS.map((group) => [group.id, { ...group, examples: [] }]),
  );

  examples.forEach((example) => {
    groups.get(getRankedExampleGroupId(example.rank))?.examples.push(example);
  });

  return RANKED_EXAMPLE_GROUPS
    .map(({ id }) => groups.get(id)!)
    .filter((group) => group.examples.length > 0);
}

/**
 * True when the sentence uses the word only inside longer, different words: 盤 in 鍵盤 ("keyboard"),
 * 水 in 水果 ("fruit"). Such a sentence teaches the other word, not this one. A separable word in two
 * parts is lost when another word holds one of them: 今天上午學校… is not 上學.
 */
export function onlyInsideOtherWords(sentence: string, forms: readonly string[], containingWords: readonly string[]): boolean {
  const spans: Array<[number, number]> = [];
  for (const word of containingWords) {
    for (let at = sentence.indexOf(word); at !== -1; at = sentence.indexOf(word, at + 1)) spans.push([at, at + word.length]);
  }
  if (spans.length === 0) return false;
  let used = false;
  for (const form of forms) {
    if (!form) continue;
    for (let at = sentence.indexOf(form); at !== -1; at = sentence.indexOf(form, at + 1)) {
      used = true;
      if (!spans.some(([start, end]) => start <= at && at + form.length <= end)) return false;
    }
  }
  return used || splitWordRanges(sentence, forms).some(([from, to]) => spans.some(([start, end]) => start <= from && to <= end));
}

export interface SmartExampleOptions {
  /**
   * Other vocabulary words that contain the target but mean something else (鍵盤 for 盤; see
   * `createOtherWordFinder`). A sentence from another card
   * that uses the target only inside them is left out. The card's own sentences always stay.
   */
  containingWords?: readonly string[];
}

/**
 * Smartly prioritize and find sentences for a given word using the block ranking algorithm.
 * @param searchWords The word/phrase(s) to search for — pass both the raw
 *   traditional and simplified forms so sentences in either script match.
 * @param targetCardId The ID of the flashcard that we are finding examples for.
 * @param pos The card's part of speech, so separable verb-object words match
 *   their split usage (找錢 → 找…錢).
 */
export function findSmartExamplesForWord(
  FLASHCARDS_DATA: Flashcard[],
  searchWords: string | string[],
  targetCardId: string,
  pos?: string,
  { containingWords = [] }: SmartExampleOptions = {},
): RankedExample[] {
  const words = Array.isArray(searchWords) ? searchWords : [searchWords];
  const variants = new Set<string>();
  for (const word of words) {
    for (const variant of extractSearchVariants(word)) variants.add(variant);
  }
  const variantList = Array.from(variants).sort((a, b) => b.length - a.length);

  const targetContext = getIdPosition(targetCardId);
  if (!targetContext || variantList.length === 0) return [];

  const targetIndex = FLASHCARDS_DATA.findIndex(c => c.id === targetCardId);

  const results: (RankedExample & { _sourceIndex: number; _matchLength: number; _fromText: boolean })[] = [];

  FLASHCARDS_DATA.forEach((sourceCard, sourceIndex) => {
    if (!sourceCard.examples || sourceCard.examples.length === 0) return;

    // Longest-form matching: scan the expanded variants longest-first so a
    // sentence that contains the full form (一點兒) is never recorded as a
    // bare-char hit (點). `_matchLength` drives ordering within each group.
    const sameCard = sourceCard.id === targetCardId;
    const matchingExamples = sourceCard.examples.filter(ex => (
      sentenceMatchesForms(ex.chinese, variantList, pos)
      && (sameCard || !onlyInsideOtherWords(ex.chinese, variantList, containingWords))
    ));
    if (matchingExamples.length === 0) return;

    const sourceContext = getCardPosition(sourceCard);
    if (!sourceContext) return;

    // The whole course (books 1–4) is fair game: sources from the learner's
    // current or earlier curriculum rank as "previous", anything not yet
    // studied ranks as "other" instead of being dropped.
    const baseRank = isExampleSourceAvailable(targetCardId, sourceCard) ? 4 : 5;
    const sameLesson = (
      sourceContext.bookId === targetContext.bookId &&
      sourceContext.lessonId === targetContext.lessonId
    );
    const sameParts = sameLesson && sourceContext.partId === targetContext.partId;
    const earlierLesson = (
      sourceContext.bookId < targetContext.bookId ||
      (sourceContext.bookId === targetContext.bookId && sourceContext.lessonId < targetContext.lessonId)
    );

    matchingExamples.forEach(ex => {
      const fromText = ex.fromText === true;
      let rank = baseRank;
      // 🥇 Top match only for a sentence written for this very word; textbook
      // dialogue lines merely attached to the card never count.
      if (sameCard && !fromText) rank = 1;
      else if (sameParts) rank = 2; // 🥈 Same Lesson Part
      else if (sameLesson) rank = 3; // 🥉 Same Lesson, Different Part
      else if (earlierLesson) rank = 4; // 🏅 Previous Lessons

      // First hit in longest-first order is the most specific form present.
      const matchLength = variantList.find(v => ex.chinese.includes(v))?.length ?? 0;
      results.push({
        chinese: ex.chinese,
        pinyin: ex.pinyin,
        english: ex.english,
        ...(ex.audio ? { audio: ex.audio } : {}),
        sourceCardId: sourceCard.id,
        sourceFront: sourceCard.front,
        sourceBookId: sourceContext.bookId,
        sourceLessonId: sourceContext.lessonId,
        sourcePartId: sourceContext.partId,
        rank,
        _sourceIndex: sourceIndex,
        _matchLength: matchLength,
        _fromText: fromText,
      });
    });
  });

  // Sort the results based on rankings and distances. Within a rank group the
  // most specific form wins (longest match first), then the existing
  // proximity ordering decides.
  results.sort((a, b) => {
    if (a.rank !== b.rank) {
      return a.rank - b.rank; // Primary sort by rank (1 to 5)
    }

    const lengthDelta = b._matchLength - a._matchLength;
    if (lengthDelta !== 0) return lengthDelta;

    // The sentence under the word is one that can be heard, when the card has two.
    if (a.rank === 1 && Boolean(a.audio) !== Boolean(b.audio)) return a.audio ? -1 : 1;

    // Sentences written for a word beat dialogue lines; then the shorter one is simpler.
    if (a._fromText !== b._fromText) return a._fromText ? 1 : -1;
    if (a.rank <= 3 && a.chinese.length !== b.chinese.length) return a.chinese.length - b.chinese.length;

    if (a.rank === 2) {
      // Rank 2: Same Lesson Part, Different Block
      // Prioritize the cards that come *after* the target card first, then by distance
      const aIsAfter = a._sourceIndex > targetIndex;
      const bIsAfter = b._sourceIndex > targetIndex;
      
      if (aIsAfter && !bIsAfter) return -1;
      if (!aIsAfter && bIsAfter) return 1;
      
      const aDist = Math.abs(a._sourceIndex - targetIndex);
      const bDist = Math.abs(b._sourceIndex - targetIndex);
      return aDist - bDist;
    }

    if (a.rank === 3) {
      // Rank 3: Same Lesson, Different Part
      // Prioritize by absolute distance
      const aDist = Math.abs(a._sourceIndex - targetIndex);
      const bDist = Math.abs(b._sourceIndex - targetIndex);
      return aDist - bDist; // closer parts first
    }

    if (a.rank === 4) {
      // Rank 4: Previous Lessons
      // Prioritize closest previous (highest index, smallest target - source)
      return b._sourceIndex - a._sourceIndex;
    }

    // Rank 5: Other lessons (later books or lessons) — read in curriculum
    // order so the sentences progress naturally from Book 2 to Book 4.
    if (a.sourceBookId !== b.sourceBookId) return a.sourceBookId - b.sourceBookId;
    if (a.sourceLessonId !== b.sourceLessonId) return a.sourceLessonId - b.sourceLessonId;
    return a._sourceIndex - b._sourceIndex;
  });

  // One sentence once: the same line often hangs on several cards (盤 and 盤子 share 這幾盤菜都是我媽媽做的).
  // The best-ranked copy stays and borrows a recording from a later copy when it has none.
  const firstByText = new Map<string, (typeof results)[number]>();
  const unique = results.filter((result) => {
    const text = sentenceKey(result.chinese);
    const first = firstByText.get(text);
    if (!first) {
      firstByText.set(text, result);
      return true;
    }
    if (!first.audio && result.audio) first.audio = result.audio;
    return false;
  });

  // Clean up private properties
  return unique.map((result) => ({
    chinese: result.chinese,
    pinyin: result.pinyin,
    english: result.english,
    ...(result.audio ? { audio: result.audio } : {}),
    sourceCardId: result.sourceCardId,
    sourceFront: result.sourceFront,
    sourceBookId: result.sourceBookId,
    sourceLessonId: result.sourceLessonId,
    sourcePartId: result.sourcePartId,
    rank: result.rank,
  }));
}
