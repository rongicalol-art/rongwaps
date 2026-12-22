import { validStudyPack, decodeStudyPack, type StudyPack } from '../utils/vocabulary/studyPack';
import { FLASHCARD_EXTRAS_SHARDS, flashcardExtrasShard, isValidFlashcardExtrasRow, type FlashcardExtrasRow } from '../utils/vocabulary/flashcardExtrasPack';
import type { DBCharacterBreakdown } from '../types/database';
import type { HookPack, TeachHook, WordHook } from '../types/hookPieces';
import { isValidTeachHookPack, isValidWordHookPack, teachHookPackToIndex, wordHookPackToIndex } from '../utils/characters/hookPieces';
import { DICTIONARY_SHARD_COUNT, getDictionaryShard } from '../utils/vocabulary/dictionaryShard';
import type { PackPart } from './packLoader';
import {
  type ContentPackKind,
  type PackConfig,
  getBookParts,
  getLessonTestParts,
  getBreakdownShard,
  getShardParts,
  vocabularyPackBook,
  isValidReadingsPack,
  isValidGrammarPack,
  isValidDialogueAlignmentPack,
  isValidLessonTestPack,
  isValidLessonTestFile,
  isValidLevelPack,
  isValidPartsPack,
  partsPackToIndex,
  type PartsPack,
  isValidPronunciationPack,
  isValidDictionaryPosPack,
  type DictionaryPosPack,
  isValidDictionaryExamplesPack,
  type DictionaryExamplesPack,
  isValidDictionaryUsagePack,
  type DictionaryUsagePack,
  isValidStrokePack,
  type StrokePack,
  smallStrokeShardFile,
  type GenericContentManifest,
  pronunciationPackToIndex,
  type PronunciationPack,
  levelPackToIndex,
  type LevelPack,
} from '../utils/packValidators';

const smallStrokePartsByManifest = new WeakMap<GenericContentManifest, PackPart[]>();
/** The small stroke shards, worked out once per manifest (each lookup searches them). */
function smallStrokeParts(manifest: GenericContentManifest): PackPart[] {
  let parts = smallStrokePartsByManifest.get(manifest);
  if (!parts) {
    parts = (manifest.counts ?? []).map((count, shard) => ({
      key: shard, path: `/data/strokes/small/${smallStrokeShardFile(shard)}`, count, sha256: manifest.version,
    }));
    smallStrokePartsByManifest.set(manifest, parts);
  }
  return parts;
}

export const PACK_CONFIGS: Record<ContentPackKind, PackConfig<unknown, unknown>> = {
  study: {
    namespace: 'study', manifestPath: '/data/study/manifest.json', manifestLabel: 'Study manifest',
    partPathPrefix: '/data/study/', maxCachedParts: 8,
    partLabel: key => `Study part ${key}`,
    validateManifest: m => m.schemaVersion === 1 && typeof m.version === 'string' && Array.isArray(m.parts)
      && m.parts.every(part => Number.isInteger(part.key) && Array.isArray(part.ids) && part.ids.length === part.count)
      && m.parts.reduce((sum, part) => sum + part.count, 0) === m.totalCount,
    getParts: m => m.parts ?? [],
    validatePack: (pack, part) => validStudyPack(pack, part.key, part.count),
    transform: pack => decodeStudyPack(pack as StudyPack),
  },
  'flashcard-extras': {
    namespace: 'flashcard-extras', manifestPath: '/data/flashcard-extras/manifest.json', manifestLabel: 'Flashcard extras manifest',
    partPathPrefix: '/data/flashcard-extras/', maxCachedParts: 16,
    partLabel: (shard) => `Flashcard extras shard ${shard}`,
    validateManifest: (m) => m.schemaVersion === 1 && typeof m.version === 'string' && m.shardCount === FLASHCARD_EXTRAS_SHARDS && m.shards?.length === FLASHCARD_EXTRAS_SHARDS && m.shardStrategy === 'card-signature-hash-modulo',
    getParts: getShardParts,
    validatePack: (pack, part) => {
      const p = pack as { schemaVersion?: number; shard?: number; count?: number; items?: FlashcardExtrasRow[] };
      return p.schemaVersion === 1 && p.shard === part.key && p.count === part.count && Array.isArray(p.items) && p.items.length === part.count
        && new Set(p.items.map((row) => row?.key)).size === part.count
        && p.items.every((row) => isValidFlashcardExtrasRow(row) && flashcardExtrasShard(row.key) === part.key);
    },
    transform: (pack) => new Map((pack as { items: FlashcardExtrasRow[] }).items.map(({ key, examples }) => [key, { examples }])),
  },
  vocabulary: {
    namespace: 'vocabulary',
    manifestPath: '/data/vocabulary/manifest.json',
    manifestLabel: 'vocabulary manifest',
    partPathPrefix: '/data/vocabulary/',
    partLabel: (bookId) => `vocabulary pack book ${bookId}`,
    validateManifest: (m) => m.schemaVersion === 1 && typeof m.version === 'string' && (m.totalCount ?? 0) > 0 && Array.isArray(m.books) && m.books.reduce((t, b) => t + b.count, 0) === m.totalCount,
    getParts: getBookParts,
    validatePack: (pack, part) => {
      const p = pack as { schemaVersion?: number; bookId?: number; count?: number; items?: Array<{ id?: string }> };
      if (p.schemaVersion !== 1 || p.bookId !== part.key || !Array.isArray(p.items) || p.count !== p.items.length || p.count !== part.count) return false;
      return p.items.every((item) => Boolean(item && typeof item.id === 'string' && vocabularyPackBook(item.id) === p.bookId));
    },
    transform: (pack) => (pack as { items: unknown }).items,
  },
  breakdowns: {
    namespace: 'breakdowns',
    manifestPath: '/data/breakdowns/manifest.json',
    manifestLabel: 'breakdown manifest',
    partPathPrefix: '/data/breakdowns/',
    partLabel: (shard) => `breakdown shard ${shard}`,
    validateManifest: (m) => m.schemaVersion === 1 && typeof m.version === 'string' && m.shardStrategy === 'unicode-code-point-modulo' && (m.shardCount ?? 0) > 0 && (m.shards?.length ?? 0) === m.shardCount,
    getParts: getShardParts,
    validatePack: (pack, part, manifest) => {
      const p = pack as { schemaVersion?: number; shard?: number; count?: number; items?: Array<{ character?: string }> };
      if (p.schemaVersion !== 1 || p.shard !== part.key || !Array.isArray(p.items) || p.count !== p.items.length || p.count !== part.count) return false;
      return p.items.every((item) => item && typeof item.character === 'string' && getBreakdownShard(item.character, manifest.shardCount!) === p.shard);
    },
    transform: (pack) => new Map<string, DBCharacterBreakdown>((pack as { items: DBCharacterBreakdown[] }).items.map((item) => [item.character, item])),
  },
  dictionary: {
    namespace: 'dictionary',
    manifestPath: '/data/dictionary/manifest.json',
    manifestLabel: 'dictionary manifest',
    partPathPrefix: '/data/dictionary/',
    maxCachedParts: 8,
    partLabel: (shard) => `dictionary shard ${shard}`,
    validateManifest: (m) => (m.schemaVersion === 1 || m.schemaVersion === 2) && typeof m.version === 'string' && m.shardStrategy === 'word-hash-modulo' && m.shardCount === DICTIONARY_SHARD_COUNT && (m.shards?.length ?? 0) === DICTIONARY_SHARD_COUNT,
    getParts: getShardParts,
    validatePack: (pack, part) => {
      const p = pack as { schemaVersion?: number; shard?: number; count?: number; items?: unknown[] };
      if ((p.schemaVersion !== 1 && p.schemaVersion !== 2) || p.shard !== part.key || !Array.isArray(p.items) || p.count !== p.items.length || p.count !== part.count) return false;
      if (p.schemaVersion === 2) {
        return (p.items as [number, string, string, string, unknown][]).every(
          (item) => Array.isArray(item) && Number.isInteger(item[0]) && typeof item[1] === 'string' && typeof item[2] === 'string' && [item[1], item[2] || item[1]].some((word) => getDictionaryShard(word) === p.shard),
        );
      }
      return (p.items as Array<{ id?: number; traditional?: string; simplified?: string }>).every(
        (item) => item && Number.isInteger(item.id) && typeof item.traditional === 'string' && typeof item.simplified === 'string' && [item.traditional, item.simplified].some((word) => getDictionaryShard(word) === p.shard),
      );
    },
    transform: (pack) => {
      const p = pack as { schemaVersion?: number; items: unknown[] };
      if (p.schemaVersion === 2) {
        return (p.items as [number, string, string, string, unknown][]).map(
          ([id, simplified, traditional, pinyin_accented, definitions]) => ({
            id,
            simplified,
            traditional: traditional || simplified,
            pinyin_accented,
            definitions,
          }),
        );
      }
      return p.items;
    },
  },
  'course-examples': {
    namespace: 'course-examples',
    manifestPath: '/data/course-examples/manifest.json',
    manifestLabel: 'course example manifest',
    partPathPrefix: '/data/course-examples/',
    partLabel: (bookId) => `course examples book ${bookId}`,
    validateManifest: (m) => m.schemaVersion === 1 && typeof m.version === 'string' && Array.isArray(m.books),
    getParts: getBookParts,
    validatePack: (pack, part, manifest) => {
      const p = pack as { schemaVersion?: number; bookId?: number; count?: number; records?: unknown[] };
      return p.schemaVersion === manifest.schemaVersion && p.bookId === part.key && p.count === p.records?.length && p.count === part.count;
    },
    transform: (pack) => (pack as { records: unknown }).records,
  },
  'hook-pieces': {
    namespace: 'hook-pieces',
    manifestPath: '/data/hook-pieces/manifest.json',
    manifestLabel: 'Character hooks manifest',
    partPathPrefix: '/data/hook-pieces/',
    partLabel: () => 'Character hooks pack',
    validateManifest: (m) => m.schemaVersion === 1 && typeof m.version === 'string' && (m.shards?.length ?? 0) === 1,
    getParts: getShardParts,
    validatePack: (pack, part) => isValidTeachHookPack(pack, part.count),
    transform: (pack) => teachHookPackToIndex(pack as HookPack<TeachHook>),
  },
  'word-hooks': {
    namespace: 'word-hooks',
    manifestPath: '/data/word-hooks/manifest.json',
    manifestLabel: 'Word hooks manifest',
    partPathPrefix: '/data/word-hooks/',
    partLabel: () => 'Word hooks pack',
    validateManifest: (m) => m.schemaVersion === 1 && typeof m.version === 'string' && (m.shards?.length ?? 0) === 1,
    getParts: getShardParts,
    validatePack: (pack, part) => isValidWordHookPack(pack, part.count),
    transform: (pack) => wordHookPackToIndex(pack as HookPack<WordHook>),
  },
  readings: {
    namespace: 'readings',
    // Whole-book packs are large once parsed (a grammar book is about 15 MB of memory): keep the last two books.
    maxCachedParts: 2,
    manifestPath: '/data/readings/manifest.json',
    manifestLabel: 'readings manifest',
    partPathPrefix: '/data/readings/',
    partLabel: (bookId) => `readings pack book ${bookId}`,
    validateManifest: (m) => m.schemaVersion === 1 && typeof m.version === 'string' && Array.isArray(m.books),
    getParts: getBookParts,
    validatePack: (pack, part) => isValidReadingsPack(pack, part.key, part.count),
    transform: (pack) => (pack as { items: unknown }).items,
  },
  grammar: {
    namespace: 'grammar',
    maxCachedParts: 2,
    manifestPath: '/data/grammar/manifest.json',
    manifestLabel: 'grammar manifest',
    partPathPrefix: '/data/grammar/',
    partLabel: (bookId) => `grammar pack book ${bookId}`,
    validateManifest: (m) => m.schemaVersion === 1 && typeof m.version === 'string' && Array.isArray(m.books),
    getParts: getBookParts,
    validatePack: (pack, part) => isValidGrammarPack(pack, part.key, part.count),
    transform: (pack) => (pack as { items: unknown }).items,
  },
  'dialogue-alignment': {
    namespace: 'dialogue-alignment',
    maxCachedParts: 2,
    manifestPath: '/data/dialogue-alignment/manifest.json',
    manifestLabel: 'dialogue alignment manifest',
    partPathPrefix: '/data/dialogue-alignment/',
    partLabel: (bookId) => `dialogue alignment pack book ${bookId}`,
    validateManifest: (m) => m.schemaVersion === 1 && typeof m.version === 'string' && Array.isArray(m.books),
    getParts: getBookParts,
    validatePack: (pack, part) => isValidDialogueAlignmentPack(pack, part.key, part.count),
    transform: (pack) => (pack as { items: unknown }).items,
  },
  'lesson-tests': {
    namespace: 'lesson-tests',
    maxCachedParts: 2,
    manifestPath: '/data/lesson-tests/manifest.json',
    manifestLabel: 'lesson test manifest',
    partPathPrefix: '/data/lesson-tests/',
    partLabel: (bookId) => `lesson test pack book ${bookId}`,
    validateManifest: (m) => m.schemaVersion === 1 && typeof m.version === 'string' && Array.isArray(m.books),
    getParts: getBookParts,
    validatePack: (pack, part) => isValidLessonTestPack(pack, part.key, part.count),
    transform: (pack) => pack,
  },
  'lesson-test': {
    namespace: 'lesson-test',
    maxCachedParts: 4,
    manifestPath: '/data/lesson-tests/manifest.json',
    manifestLabel: 'lesson test manifest',
    partPathPrefix: '/data/lesson-tests/',
    partLabel: (key) => `lesson test book ${Math.floor(key / 100)} lesson ${key % 100}`,
    validateManifest: (m) => m.schemaVersion === 1 && typeof m.version === 'string' && Array.isArray(m.lessons),
    getParts: getLessonTestParts,
    validatePack: (pack, part) => isValidLessonTestFile(pack, part.key),
    transform: (pack) => pack,
  },
  levels: {
    namespace: 'levels',
    manifestPath: '/data/levels/manifest.json',
    manifestLabel: 'Levels manifest',
    partPathPrefix: '/data/levels/',
    partLabel: () => 'Levels pack',
    validateManifest: (m) => m.schemaVersion === 1 && typeof m.version === 'string' && (m.shards?.length ?? 0) === 1,
    getParts: getShardParts,
    validatePack: (pack, part) => isValidLevelPack(pack, part.count),
    transform: (pack) => levelPackToIndex(pack as LevelPack),
  },
  parts: {
    namespace: 'parts',
    manifestPath: '/data/relations/manifest.json',
    manifestLabel: 'Parts manifest',
    partPathPrefix: '/data/relations/',
    partLabel: () => 'Parts index',
    validateManifest: (m) => m.schemaVersion === 1 && typeof m.version === 'string' && (m.shards?.length ?? 0) === 1,
    getParts: getShardParts,
    validatePack: (pack, part) => isValidPartsPack(pack, part.count),
    transform: (pack) => partsPackToIndex(pack as PartsPack),
  },
  pronunciation: {
    namespace: 'pronunciation',
    manifestPath: '/data/pronunciation/manifest.json',
    manifestLabel: 'Pronunciation manifest',
    partPathPrefix: '/data/pronunciation/',
    partLabel: () => 'Pronunciation pack',
    validateManifest: (m) => m.schemaVersion === 1 && typeof m.version === 'string' && (m.shards?.length ?? 0) === 1,
    getParts: getShardParts,
    validatePack: (pack, part) => isValidPronunciationPack(pack, part.count),
    transform: (pack) => pronunciationPackToIndex(pack as PronunciationPack),
  },
  'dictionary-pos': {
    namespace: 'dictionary-pos',
    manifestPath: '/data/dictionary-pos/manifest.json',
    manifestLabel: 'word-type manifest',
    partPathPrefix: '/data/dictionary-pos/',
    maxCachedParts: 8,
    partLabel: (shard) => `word-type shard ${shard}`,
    validateManifest: (m) => m.schemaVersion === 1 && typeof m.version === 'string' && m.shardStrategy === 'word-hash-modulo' && m.shardCount === DICTIONARY_SHARD_COUNT && (m.shards?.length ?? 0) === DICTIONARY_SHARD_COUNT,
    getParts: getShardParts,
    validatePack: (pack, part) => isValidDictionaryPosPack(pack, part.key, part.count),
    transform: (pack) => new Map(Object.entries((pack as DictionaryPosPack).items)),
  },
  strokes: {
    namespace: 'strokes',
    manifestPath: '/data/strokes/manifest.json',
    manifestLabel: 'strokes manifest',
    partPathPrefix: '/data/strokes/',
    maxCachedParts: 24,
    partLabel: (shard) => `strokes shard ${shard}`,
    validateManifest: (m) => m.schemaVersion === 1 && typeof m.version === 'string' && m.shardStrategy === 'unicode-code-point-modulo' && (m.shardCount ?? 0) > 0 && (m.shards?.length ?? 0) === m.shardCount,
    getParts: getShardParts,
    validatePack: (pack, part) => isValidStrokePack(pack, part.key, part.count),
    transform: (pack) => new Map(Object.entries((pack as StrokePack).items)),
  },
  // 1024 small shards: the writing screen downloads about 3 characters per character it draws, not 11. `strokes`
  // above is kept for app versions from before this (scripts/strokes/buildStrokePack.ts).
  'strokes-small': {
    namespace: 'strokes-small',
    manifestPath: '/data/strokes/small/manifest.json',
    manifestLabel: 'small strokes manifest',
    partPathPrefix: '/data/strokes/small/',
    maxCachedParts: 64,
    partLabel: (shard) => `small strokes shard ${shard}`,
    validateManifest: (m) => m.schemaVersion === 1 && typeof m.version === 'string' && m.version.length >= 16
      && m.shardStrategy === 'unicode-code-point-modulo' && (m.shardCount ?? 0) > 0 && m.counts?.length === m.shardCount
      && m.counts!.reduce((sum, count) => sum + count, 0) === m.totalCount,
    getParts: smallStrokeParts,
    validatePack: (pack, part) => isValidStrokePack(pack, part.key, part.count),
    transform: (pack) => new Map(Object.entries((pack as StrokePack).items)),
  },
  'dictionary-examples': {
    namespace: 'dictionary-examples',
    manifestPath: '/data/dictionary-examples/manifest.json',
    manifestLabel: 'dictionary examples manifest',
    partPathPrefix: '/data/dictionary-examples/',
    maxCachedParts: 8,
    partLabel: (shard) => `dictionary examples shard ${shard}`,
    validateManifest: (m) => m.schemaVersion === 1 && typeof m.version === 'string' && m.shardStrategy === 'word-hash-modulo' && m.shardCount === DICTIONARY_SHARD_COUNT && (m.shards?.length ?? 0) === DICTIONARY_SHARD_COUNT,
    getParts: getShardParts,
    validatePack: (pack, part) => isValidDictionaryExamplesPack(pack, part.key, part.count),
    transform: (pack) => new Map(Object.entries((pack as DictionaryExamplesPack).items)),
  },
  'dictionary-usage': {
    namespace: 'dictionary-usage',
    manifestPath: '/data/dictionary-usage/manifest.json',
    manifestLabel: 'dictionary usage manifest',
    partPathPrefix: '/data/dictionary-usage/',
    maxCachedParts: 8,
    partLabel: (shard) => `dictionary usage shard ${shard}`,
    validateManifest: (m) => m.schemaVersion === 1 && typeof m.version === 'string' && m.shardStrategy === 'word-hash-modulo' && m.shardCount === DICTIONARY_SHARD_COUNT && (m.shards?.length ?? 0) === DICTIONARY_SHARD_COUNT,
    getParts: getShardParts,
    validatePack: (pack, part) => isValidDictionaryUsagePack(pack, part.key, part.count),
    transform: (pack) => new Map(Object.entries((pack as DictionaryUsagePack).items)),
  },
};
