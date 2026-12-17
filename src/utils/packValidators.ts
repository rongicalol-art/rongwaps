import type { Flashcard } from '../data/flashcards';
import type { CourseExampleRecord, ReadingRecord, InteractiveGrammarPart } from '../types/models';
import { sentenceMatchesForms } from './vocabulary/wordForms';
import type { PackPart } from '../services/packLoader';
import { parseMembers, type PartMember, type PartsIndex } from './characters/parts';
import { parseReadings, type ReadingsIndex } from './pinyin/pronunciation';

export interface GenericContentManifest {
  schemaVersion: number;
  version: string;
  totalCount?: number;
  shardCount?: number;
  shardStrategy?: string;
  parts?: import('./vocabulary/studyPack').StudyPart[];
  books?: Array<{ bookId: number; count: number; path: string; sha256?: string; bytes?: number }>;
  shards?: Array<{ shard: number; count: number; path: string; sha256?: string; bytes?: number }>;
  /** Lesson tests only: one file per lesson, so a lesson window loads its own test and not the whole book's. */
  lessons?: Array<{ bookId: number; lessonId: number; path: string; sha256?: string; bytes?: number }>;
  /** Stroke characters only: every character with its own file, in one string. */
  characters?: string;
}

export interface MemoryHookPackItem {
  id: string;
  character: string;
  mnemonic: string;
  content_type: string;
}

export interface MemoryHookPack {
  schemaVersion: number;
  bookId: number;
  count: number;
  items: MemoryHookPackItem[];
}

export type ContentPackKind =
  | 'study'
  | 'flashcard-extras'
  | 'vocabulary'
  | 'breakdowns'
  | 'dictionary'
  | 'course-examples'
  | 'memory-hooks'
  | 'readings'
  | 'grammar'
  | 'dialogue-alignment'
  | 'levels'
  | 'parts'
  | 'pronunciation'
  | 'dictionary-pos'
  | 'dictionary-examples'
  | 'dictionary-usage'
  | 'strokes'
  | 'stroke-chars'
  | 'lesson-tests'
  | 'lesson-test';

const VALID_CONTENT_TYPES = new Set(['character', 'word', 'story']);

export function isValidMemoryHookItem(item: unknown): item is MemoryHookPackItem {
  if (!item || typeof item !== 'object') return false;
  const candidate = item as Record<string, unknown>;
  return typeof candidate.id === 'string'
    && candidate.id.length > 0
    && typeof candidate.character === 'string'
    && typeof candidate.mnemonic === 'string'
    && candidate.mnemonic.length > 0
    && typeof candidate.content_type === 'string'
    && VALID_CONTENT_TYPES.has(candidate.content_type);
}

/** A book pack: schema 1, this book, `expectedCount` items, each one passing `isItem`. */
function isBookItemsPack<T>(pack: unknown, bookId: number, expectedCount: number, isItem: (item: T) => boolean): boolean {
  if (!pack || typeof pack !== 'object') return false;
  const candidate = pack as { schemaVersion?: number; bookId?: number; count?: number; items?: T[] };
  return candidate.schemaVersion === 1
    && candidate.bookId === bookId
    && candidate.count === expectedCount
    && Array.isArray(candidate.items)
    && candidate.items.length === expectedCount
    && candidate.items.every(isItem);
}

/** A dictionary-shard pack: schema 1, this shard, `expectedCount` keyed items, each value passing `isValue`. */
function isShardRecordPack<T>(pack: unknown, shard: number, expectedCount: number, isValue: (value: T) => boolean): boolean {
  if (!pack || typeof pack !== 'object') return false;
  const candidate = pack as { schemaVersion?: number; shard?: number; count?: number; items?: Record<string, T> };
  if (candidate.schemaVersion !== 1 || candidate.shard !== shard || candidate.count !== expectedCount) return false;
  if (typeof candidate.items !== 'object' || candidate.items === null) return false;
  const values = Object.values(candidate.items);
  return values.length === expectedCount && values.every(isValue);
}

export function isValidMemoryHookPack(pack: unknown, bookId: number, expectedCount: number): pack is MemoryHookPack {
  return isBookItemsPack(pack, bookId, expectedCount, isValidMemoryHookItem);
}

export function packItemsToMnemonicMap(items: MemoryHookPackItem[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const item of items) map.set(item.id, item.mnemonic);
  return map;
}

export function resolveMnemonicFromMap(map: Map<string, string>, cacheKey: string): string | null {
  const direct = map.get(cacheKey);
  if (direct) return direct;
  if (cacheKey.startsWith('word_')) {
    const stripped = cacheKey.slice(5);
    if ([...stripped].length === 1) return map.get(stripped) ?? null;
  } else if ([...cacheKey].length === 1) {
    return map.get(`word_${cacheKey}`) ?? null;
  }
  return null;
}

export function isValidReadingRecord(item: unknown): item is ReadingRecord {
  if (!item || typeof item !== 'object') return false;
  const candidate = item as Record<string, unknown>;
  return typeof candidate.id === 'string'
    && typeof candidate.bookId === 'number'
    && typeof candidate.lessonId === 'number'
    && typeof candidate.title === 'string'
    && (Array.isArray(candidate.dialogueLines) || Array.isArray(candidate.paragraphs));
}

export function isValidReadingsPack(pack: unknown, bookId: number, expectedCount: number): boolean {
  return isBookItemsPack(pack, bookId, expectedCount, isValidReadingRecord);
}

export function isValidGrammarPack(pack: unknown, bookId: number, expectedCount: number): boolean {
  return isBookItemsPack<InteractiveGrammarPart | undefined>(pack, bookId, expectedCount, (part) => (
    typeof part?.id === 'string'
    && part.bookId === bookId
    && Array.isArray(part.grammarPages)
  ));
}

/** A book's lesson tests: every lesson keyed and in this book, every slot with at least one version. */
export function isValidLessonTestPack(pack: unknown, bookId: number, expectedCount: number): boolean {
  type Lesson = { key?: unknown; bookId?: unknown; slots?: Array<{ versions?: unknown[] }> } | undefined;
  const sounds = (pack as { sounds?: unknown } | null)?.sounds;
  return typeof sounds === 'object' && sounds !== null
    && isBookItemsPack<Lesson>(pack, bookId, expectedCount, (lesson) => (
      typeof lesson?.key === 'string'
      && lesson.bookId === bookId
      && Array.isArray(lesson.slots)
      && lesson.slots.every((slot) => Array.isArray(slot?.versions) && slot.versions.length > 0)
    ));
}

/** Part key of one lesson's test file (Book 3 Lesson 5 -> 305). */
export const lessonTestPartKey = (bookId: number, lessonId: number) => bookId * 100 + lessonId;

export function isValidLessonTestFile(pack: unknown, partKey: number): boolean {
  if (!pack || typeof pack !== 'object') return false;
  const candidate = pack as { schemaVersion?: number; bookId?: number; lessonId?: number; sounds?: unknown; lesson?: { key?: unknown; bookId?: unknown; lessonId?: unknown; slots?: Array<{ versions?: unknown[] }> } };
  const lesson = candidate.lesson;
  return candidate.schemaVersion === 1
    && typeof candidate.bookId === 'number' && typeof candidate.lessonId === 'number'
    && lessonTestPartKey(candidate.bookId, candidate.lessonId) === partKey
    && typeof candidate.sounds === 'object' && candidate.sounds !== null
    && typeof lesson?.key === 'string'
    && lesson.bookId === candidate.bookId
    && lesson.lessonId === candidate.lessonId
    && Array.isArray(lesson.slots)
    && lesson.slots.every((slot) => Array.isArray(slot?.versions) && slot.versions.length > 0);
}

export function isValidDialogueAlignmentPack(pack: unknown, bookId: number, expectedCount: number): boolean {
  if (!pack || typeof pack !== 'object') return false;
  const candidate = pack as { schemaVersion?: number; bookId?: number; count?: number; items?: Record<string, unknown> };
  return candidate.schemaVersion === 1
    && candidate.bookId === bookId
    && candidate.count === expectedCount
    && Boolean(candidate.items)
    && typeof candidate.items === 'object';
}

/**
 * TOCFL levels on the TBCL 1–7 scale. `tbcl` is the official list; `hsk` holds
 * only forms TBCL lacks (New HSK 2025, converted to the TBCL scale). Chars are
 * one string per level, words a "|"-joined string per level.
 */
export interface LevelPackSection {
  chars: Record<string, string>;
  words: Record<string, string>;
}

export interface LevelPack {
  schemaVersion: number;
  shard: number;
  count: number;
  sources: { tbcl: string; hsk: string };
  tbcl: LevelPackSection;
  hsk: LevelPackSection;
}

export interface LevelIndexSection {
  /** Character → level 1–7, in list order (most frequent first per level). */
  chars: Map<string, number>;
  words: Map<string, number>;
}

export interface LevelIndex {
  tbcl: LevelIndexSection;
  hsk: LevelIndexSection;
}

function isValidLevelSection(section: unknown): section is LevelPackSection {
  if (!section || typeof section !== 'object') return false;
  const candidate = section as Partial<LevelPackSection>;
  return typeof candidate.chars === 'object' && candidate.chars !== null
    && typeof candidate.words === 'object' && candidate.words !== null
    && Object.values(candidate.chars).every((list) => typeof list === 'string')
    && Object.values(candidate.words).every((list) => typeof list === 'string');
}

export function isValidLevelPack(pack: unknown, expectedCount: number): pack is LevelPack {
  if (!pack || typeof pack !== 'object') return false;
  const candidate = pack as Partial<LevelPack>;
  return candidate.schemaVersion === 2
    && candidate.count === expectedCount
    && isValidLevelSection(candidate.tbcl)
    && isValidLevelSection(candidate.hsk);
}

function sectionToIndex(section: LevelPackSection): LevelIndexSection {
  const chars = new Map<string, number>();
  const words = new Map<string, number>();
  for (const [level, list] of Object.entries(section.chars).sort(([a], [b]) => Number(a) - Number(b))) {
    for (const char of Array.from(list)) if (!chars.has(char)) chars.set(char, Number(level));
  }
  for (const [level, list] of Object.entries(section.words).sort(([a], [b]) => Number(a) - Number(b))) {
    for (const word of list.split('|')) if (word && !words.has(word)) words.set(word, Number(level));
  }
  return { chars, words };
}

export function levelPackToIndex(pack: LevelPack): LevelIndex {
  return { tbcl: sectionToIndex(pack.tbcl), hsk: sectionToIndex(pack.hsk) };
}

/**
 * Parts index (public/data/relations/parts.json): part → characters built from
 * it, and character → the part it sounds like. See src/utils/characters/parts.ts.
 */
export interface PartsPack {
  schemaVersion: number;
  shard: number;
  /** Number of `parents` keys plus `phonetic` entries. */
  count: number;
  parents: Record<string, string>;
  phonetic: Record<string, string>;
}

function isStringRecord(value: unknown): value is Record<string, string> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && Object.values(value).every((entry) => typeof entry === 'string' && entry.length > 0);
}

export function isValidPartsPack(pack: unknown, expectedCount: number): pack is PartsPack {
  if (!pack || typeof pack !== 'object') return false;
  const candidate = pack as Partial<PartsPack>;
  return candidate.schemaVersion === 1
    && isStringRecord(candidate.parents)
    && isStringRecord(candidate.phonetic)
    && candidate.count === expectedCount
    && Object.keys(candidate.parents).length + Object.keys(candidate.phonetic).length === candidate.count;
}

export function partsPackToIndex(pack: PartsPack): PartsIndex {
  const parents = new Map<string, PartMember[]>();
  for (const [part, value] of Object.entries(pack.parents)) parents.set(part, parseMembers(value));
  return { parents, phonetic: new Map(Object.entries(pack.phonetic)) };
}

export function getBreakdownShard(character: string, shardCount: number): number {
  const codePoint = character.codePointAt(0);
  return codePoint === undefined ? -1 : codePoint % shardCount;
}

/** The book whose vocabulary pack holds a course word id (B3L05-1-02 → 3); the pack check refuses any other. */
export function vocabularyPackBook(id: string): number | null {
  const match = /^b(\d+)[-_]?l\d+/i.exec(id);
  return match ? Number(match[1]) : null;
}

export const getBookParts = (m: GenericContentManifest): PackPart[] => (m.books || []).map((b) => ({
  key: b.bookId,
  path: b.path,
  count: b.count,
  sha256: b.sha256,
}));

export const getLessonTestParts = (m: GenericContentManifest): PackPart[] => (m.lessons || []).map((l) => ({
  key: lessonTestPartKey(l.bookId, l.lessonId),
  path: l.path,
  count: 1,
  sha256: l.sha256,
}));

export const getShardParts = (m: GenericContentManifest): PackPart[] => (m.shards || []).map((s) => ({
  key: s.shard,
  path: s.path,
  count: s.count,
  sha256: s.sha256,
}));

export interface PackConfig<TPack, TLoaded> {
  maxCachedParts?: number;
  namespace: string;
  manifestPath: string;
  manifestLabel: string;
  partPathPrefix: string;
  partLabel: (key: number) => string;
  validateManifest: (manifest: GenericContentManifest) => boolean;
  getParts: (manifest: GenericContentManifest) => PackPart[];
  validatePack: (pack: TPack, part: PackPart, manifest: GenericContentManifest) => boolean;
  transform?: (pack: TPack) => TLoaded;
}

export function recordsToExampleCards(
  records: CourseExampleRecord[],
  searchTerms: string[],
  pos?: string,
): Flashcard[] {
  const terms = Array.from(new Set(searchTerms.map((term) => term.trim()).filter(Boolean)));
  if (terms.length === 0) return [];

  const matching = records.filter((r) => (
    sentenceMatchesForms(r.traditional, terms, pos) || sentenceMatchesForms(r.simplified, terms, pos)
  ));
  const cards = new Map<string, Flashcard>();

  matching.forEach((r) => {
    const existing = cards.get(r.sourceCardId);
    // Ids ending -E##/-R## are sentences written for the word; -D## are dialogue lines
    // the importer hung on the part's first card.
    const fromText = !/-[ER]\d+$/.test(r.id);
    const example = {
      chinese: r.traditional,
      pinyin: r.pinyin,
      english: r.english,
      ...(r.audio ? { audio: r.audio } : {}),
      ...(fromText ? { fromText } : {}),
    };
    if (existing) {
      if (!existing.examples?.some((item) => item.chinese === example.chinese)) {
        existing.examples?.push(example);
      }
      return;
    }
    cards.set(r.sourceCardId, {
      id: r.sourceCardId,
      bookId: r.bookId,
      lessonId: r.lessonId,
      partId: r.partId,
      front: r.sourceFront,
      back: r.sourceMeaning,
      examples: [example],
    });
  });

  return [...cards.values()];
}

/**
 * Pronunciation pack (public/data/pronunciation/pronunciation.json): character →
 * its readings, Taiwan-first. See src/utils/pinyin/pronunciation.ts.
 */
export interface PronunciationPack {
  schemaVersion: number;
  shard: number;
  count: number;
  readings: Record<string, string>;
}

export function isValidPronunciationPack(pack: unknown, expectedCount: number): pack is PronunciationPack {
  if (!pack || typeof pack !== 'object') return false;
  const candidate = pack as Partial<PronunciationPack>;
  return candidate.schemaVersion === 1
    && candidate.count === expectedCount
    && typeof candidate.readings === 'object' && candidate.readings !== null
    && Object.keys(candidate.readings).length === expectedCount;
}

/**
 * Word types for dictionary senses (public/data/dictionary-pos/, one shard per dictionary shard):
 * `posTagsKey(word, pinyin)` → "<sense checksum>|<one tag per sense>". See src/utils/vocabulary/wordEntry.ts.
 */
export interface DictionaryPosPack {
  schemaVersion: number;
  shard: number;
  count: number;
  items: Record<string, string>;
}

export function isValidDictionaryPosPack(pack: unknown, shard: number, expectedCount: number): pack is DictionaryPosPack {
  return isShardRecordPack(pack, shard, expectedCount, (value) => typeof value === 'string');
}

/**
 * One example per word type for learner readings (public/data/dictionary-examples/, shards like the
 * dictionary's): `posTagsKey(word, pinyin)` → rows of
 * [sense text, chinese, pinyin, english, book recording or null, Tatoeba credit or null].
 */
export type SenseExampleRow = [string, string, string, string, unknown, string | null];

export interface DictionaryExamplesPack {
  schemaVersion: number;
  shard: number;
  count: number;
  items: Record<string, SenseExampleRow[]>;
}

export function isValidDictionaryExamplesPack(pack: unknown, shard: number, expectedCount: number): pack is DictionaryExamplesPack {
  return isShardRecordPack<SenseExampleRow[]>(pack, shard, expectedCount, (rows) => Array.isArray(rows) && rows.every((row) => Array.isArray(row) && row.length === 6
    && row.slice(0, 4).every((cell) => typeof cell === 'string')));
}

/** A grammar point a word is the key of: [part id, page id, book, lesson, title, simplified title or '', English title]. */
export type GrammarLinkRow = [string, string, number, number, string, string, string];
/** A book sentence where a separable verb's halves stand apart: [chinese, pinyin, english, recording or null]. */
export type SplitRow = [string, string, string, unknown];

/**
 * How to use a word (public/data/dictionary-usage/, shards like the dictionary's), by its
 * traditional form: the grammar lessons it is the point of (`g`), book sentences that split it
 * (`s`, separable verbs), and the words it goes with (`w`: [partner word, phrase]).
 */
export interface WordUsage {
  g?: GrammarLinkRow[];
  s?: SplitRow[];
  w?: Array<[string, string]>;
}

export interface DictionaryUsagePack {
  schemaVersion: number;
  shard: number;
  count: number;
  items: Record<string, WordUsage>;
}

const isStringCells = (row: unknown, length: number, strings: number[]) => Array.isArray(row) && row.length === length && strings.every((index) => typeof row[index] === 'string');

export function isValidDictionaryUsagePack(pack: unknown, shard: number, expectedCount: number): pack is DictionaryUsagePack {
  return isShardRecordPack<WordUsage>(pack, shard, expectedCount, (item) => Boolean(item) && typeof item === 'object'
      && (item.g === undefined || (Array.isArray(item.g) && item.g.every((row) => isStringCells(row, 7, [0, 1, 4, 5, 6]) && typeof row[2] === 'number' && typeof row[3] === 'number')))
      && (item.s === undefined || (Array.isArray(item.s) && item.s.every((row) => isStringCells(row, 4, [0, 1, 2]))))
      && (item.w === undefined || (Array.isArray(item.w) && item.w.every((row) => isStringCells(row, 2, [0, 1])))));
}

/**
 * How a character is written, the Taiwan way (public/data/strokes/): outlines and centre lines in writing order,
 * in hanzi-writer's format. Built by scripts/strokes/buildStrokePack.ts.
 */
export interface CharacterStrokes {
  strokes: string[];
  medians: number[][][];
}

export interface StrokePack {
  schemaVersion: number;
  shard: number;
  count: number;
  items: Record<string, CharacterStrokes>;
}

/** One character's file (public/data/strokes/chars/): its own name, so the file matches the address. */
export interface StrokeCharFile extends CharacterStrokes {
  schemaVersion: number;
  char: string;
}

/** A character's file name in public/data/strokes/chars/: its code point in hex (說 → 8aaa.json). */
export const strokeCharFile = (char: string) => `${char.codePointAt(0)!.toString(16)}.json`;

const isCharacterStrokes = (item: Partial<CharacterStrokes> | undefined): item is CharacterStrokes => (
  Array.isArray(item?.strokes) && item.strokes.length > 0
  && Array.isArray(item.medians) && item.medians.length === item.strokes.length
);

export function isValidStrokeCharFile(file: unknown, codePoint: number): file is StrokeCharFile {
  const candidate = file as Partial<StrokeCharFile> | null;
  return Boolean(candidate) && candidate!.schemaVersion === 1 && typeof candidate!.char === 'string'
    && [...candidate!.char].length === 1 && candidate!.char.codePointAt(0) === codePoint && isCharacterStrokes(candidate!);
}

export function isValidStrokePack(pack: unknown, shard: number, expectedCount: number): pack is StrokePack {
  return isShardRecordPack<CharacterStrokes | undefined>(pack, shard, expectedCount, isCharacterStrokes);
}

export function pronunciationPackToIndex(pack: PronunciationPack): ReadingsIndex {
  const index: ReadingsIndex = new Map();
  for (const [char, value] of Object.entries(pack.readings)) index.set(char, parseReadings(value));
  return index;
}
