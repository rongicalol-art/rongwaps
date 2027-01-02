/**
 * The language a learner reads meanings and explanations in. Lesson content is written in English; the help files
 * (`content/help/<language>/book-N.json`, exported to `/data/help/`) hold the same words, sentences and
 * explanations in another language, and take the English text's place as a content file is loaded.
 */
import { parseVocabularyId } from './vocabulary/vocabularyId';

export type HelpLanguage = 'en' | 'id' | 'vi';

export const HELP_LANGUAGES: ReadonlyArray<{ value: HelpLanguage; label: string; speech: string }> = [
  { value: 'en', label: 'English', speech: 'en-US' },
  { value: 'id', label: 'Bahasa Indonesia', speech: 'id-ID' },
  { value: 'vi', label: 'Tiếng Việt', speech: 'vi-VN' },
];

/** Where a language's dictionary lies: files with the same names as the English ones (scripts/performance/dictionaryHelp.ts). */
export const dictionaryFolder = (language: HelpLanguage): string => (language === 'en' ? '/data' : `/data/help/${language}`);

/**
 * The files a language has for each book, so a screen loads no more than it shows: the words with the sentences on
 * their cards, the lessons (grammar and readings), and the reasons after a lesson test.
 */
export const HELP_KINDS = ['cards', 'lessons', 'tests'] as const;
export type HelpKind = (typeof HELP_KINDS)[number];
export const HELP_BOOKS = [1, 2, 3, 4] as const;
/** A file's number in the manifest: 2 for the cards of Book 2, 12 for its lessons, 22 for its tests. */
export const helpFileKey = (kind: HelpKind, bookId: number): number => HELP_KINDS.indexOf(kind) * 10 + bookId;

/** A help language the device is set to, to be asked about once: null when it has none, or when the learner already chose. */
export function languageToOffer(saved: string | null, deviceLanguages: readonly string[]): Exclude<HelpLanguage, 'en'> | null {
  if (saved !== null) return null;
  const set = deviceLanguages.map((language) => language.toLowerCase().split('-')[0]);
  return (['id', 'vi'] as const).find((language) => set.includes(language)) ?? null;
}

/** Where a translation comes from: the app looks it up, the exporter writes down what is asked for. */
export interface HelpSource {
  /** A course word's meaning, by word id. */
  word: (id: string, meaning: string) => string | undefined;
  /** Any other English text a learner reads. */
  text: (english: string) => string | undefined;
}

/** A short key for an English text (cyrb53), so a help file does not carry the English again. The exporter refuses two texts with one key. */
export function textKey(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** Fields that hold English a learner reads (a pattern or a title may mix it with Chinese). Ids, kinds, Chinese and pinyin are never touched. */
const TEXT_FIELDS = new Set(['english', 'title', 'titleEnglish', 'titleTraditional', 'titleSimplified', 'setting', 'pattern', 'prompt', 'note', 'why', 'hint', 'successNote', 'fallbackRepair', 'explanation', 'explanationEnglish']);
/** A lesson test: why an answer is right and what to look at again. Its lines and questions stay behind the "English" switch, in English. */
export const TEST_FIELDS = new Set(['why', 'en']);
/** A cell of a pattern table can name a role ("degree adverb") where other cells hold Chinese. */
const isEnglishCell = (field: string, value: string) => (field === 'traditional' || field === 'simplified') && /^[a-z;, ]{4,}$/.test(value);
/** Lists of such texts. */
const LIST_FIELDS = new Set(['summary', 'patternColumns', 'patternColumnDetails']);
/** Book 1's first exercises and pictures, which no screen shows any more. */
const UNSEEN = new Set(['questions', 'lessonWorld', 'contrast', 'comprehension', 'sentenceSpine']);
const TITLE_PARTS = ' · ';
/** Where a course word's meaning sits, with the field that names the word. */
const WORD_FIELDS = [['id', 'meaning'], ['id', 'back'], ['sourceCardId', 'sourceMeaning']] as const;

/** Puts a freshly loaded content file into the learner's language, in place. A text without a translation stays as it is. */
export function translateContent(node: unknown, help: HelpSource, fields: ReadonlySet<string> = TEXT_FIELDS): void {
  if (Array.isArray(node)) {
    node.forEach((entry) => translateContent(entry, help, fields));
    return;
  }
  if (!node || typeof node !== 'object') return;
  const record = node as Record<string, unknown>;
  // A title names its kind, its Chinese and its English in one line; each part is a text of its own.
  const say = (text: string) => text.split(TITLE_PARTS).map((part) => help.text(part) ?? part).join(TITLE_PARTS);
  for (const [id, meaning] of WORD_FIELDS) {
    if (typeof record[id] !== 'string' || typeof record[meaning] !== 'string') continue;
    const word = help.word(record[id], record[meaning]);
    if (!word) {
      // A word inside a sentence, with its English: without it, a tap looks the word up in the learner's language.
      if (typeof record.traditional === 'string' && !parseVocabularyId(record[id])) record[meaning] = '';
      continue;
    }
    // Two players of a race may read in different languages: their shared quiz is planned and compared on the English.
    record.authored = { back: record[meaning], simple: record.simple };
    record[meaning] = word;
    // The one-line English definition would show instead of the meaning; the translation is short already.
    delete record.simple;
  }
  for (const [field, value] of Object.entries(record)) {
    if (typeof value === 'string') {
      // The page shows its printed English explanation when it has one; the other is not read then.
      if (field === 'explanation' && record.explanationEnglish) continue;
      if (fields.has(field) || (fields === TEXT_FIELDS && isEnglishCell(field, value))) record[field] = say(value);
      // The vocabulary pack keeps a word's sentences as JSON text.
      else if (field === 'examples' && value.startsWith('[')) {
        const examples: unknown = JSON.parse(value);
        translateContent(examples, help, fields);
        record[field] = examples;
      }
    } else if (LIST_FIELDS.has(field) && Array.isArray(value)) {
      record[field] = value.map((line) => (typeof line === 'string' ? say(line) : line));
    } else if (fields !== TEXT_FIELDS || !UNSEEN.has(field)) translateContent(value, help, fields);
  }
}
