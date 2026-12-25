/**
 * Meanings and explanations in a learner's own language (src/services/helpLanguage.ts):
 * content/help/<language>/book-N.json -> public/data/help/<language>/. The source keeps the English beside each
 * translation, so an English text that changes shows up here as missing; until it is translated the app shows the
 * English. Run after `content:export` or a change to the vocabulary packs.
 *
 *   npm run help:export
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { HELP_LANGUAGES, textKey, translateContent } from '../../src/utils/helpText';

const ROOT = process.cwd();
const BOOKS = [1, 2, 3, 4];
/** Where the English of a book stands. The other packs (study parts, flashcard extras) repeat these texts. */
const PACKS = ['vocabulary', 'grammar', 'readings'];

export interface HelpFile {
  /** Course word id -> its meaning, without the measure word (that comes from the English meaning). */
  words: Record<string, string>;
  /** English text -> the same text in this language. */
  text: Record<string, string>;
}

const readJson = async <T>(file: string): Promise<T | null> =>
  JSON.parse(await readFile(resolve(ROOT, file), 'utf8').catch(() => 'null')) as T | null;
export const readHelpFile = (language: string, bookId: number) => readJson<HelpFile>(`content/help/${language}/book-${bookId}.json`);

/** Formulas name parts of speech by their letters (Vs, Neg, Vaux) and Chinese has words like KTV: neither is English to translate. */
const isEnglish = (text: string) => /[a-z]{3}/.test(text.replace(/\bVaux\b/g, ''));

/** "pharmacy (M: 家 jiā)" -> "(M: 家 jiā)": the measure word is the same in every language. */
const measureWord = (meaning = '') => /\s*[;,]?\s*(\(M:[^()]*(?:\([^)]*\)[^()]*)*\))/.exec(meaning)?.[1];

/** Every word (with its measure word, if a meaning names one) and every other English text of a book that the app would translate, found by the app's own walk. */
export async function englishOfBook(bookId: number): Promise<{ words: Map<string, string | undefined>; text: Set<string> }> {
  const words = new Map<string, string | undefined>();
  const text = new Set<string>();
  for (const kind of PACKS) {
    const pack = await readJson<{ items: Array<{ id: string; meaning: string; simple?: string }> }>(`public/data/${kind}/book-${bookId}.json`);
    if (kind === 'vocabulary') pack?.items.forEach(({ id, meaning, simple }) => words.set(id, measureWord(meaning) ?? measureWord(simple)));
    translateContent(pack, {
      word: () => undefined,
      text: (english) => { if (isEnglish(english)) text.add(english); return undefined; },
    });
  }
  return { words, text };
}

async function exportLanguage(language: string) {
  const directory = resolve(ROOT, 'public/data/help', language);
  const books: { bookId: number; count: number; path: string; sha256: string; bytes: number }[] = [];
  for (const bookId of BOOKS) {
    const source = await readHelpFile(language, bookId);
    if (!source) continue;
    const english = await englishOfBook(bookId);
    const words: Record<string, string> = {};
    for (const [id, measure] of english.words) {
      if (source.words[id]) words[id] = measure ? `${source.words[id]} ${measure}` : source.words[id];
    }
    const text: Record<string, string> = {};
    const keys = new Map<string, string>();
    for (const sentence of english.text) {
      const translation = source.text[sentence];
      if (!translation || translation === sentence) continue;
      const key = textKey(sentence);
      if (keys.has(key)) throw new Error(`${language} book ${bookId}: "${sentence}" and "${keys.get(key)}" share the key ${key}.`);
      keys.set(key, sentence);
      text[key] = translation;
    }
    // A book that only has its words (so mixed quizzes stay in one language) has no text to miss.
    const covered = Object.keys(source.text).length > 0;
    const missing = [...[...english.words.keys()].filter((id) => !source.words[id]), ...(covered ? [...english.text].filter((sentence) => !source.text[sentence]) : [])];
    const unused = [...Object.keys(source.words).filter((id) => !english.words.has(id)), ...Object.keys(source.text).filter((sentence) => !english.text.has(sentence))];
    const count = Object.keys(words).length + Object.keys(text).length;
    const json = `${JSON.stringify({ schemaVersion: 1, bookId, count, words, text })}\n`;
    await mkdir(directory, { recursive: true });
    await writeFile(resolve(directory, `book-${bookId}.json`), json, 'utf8');
    books.push({ bookId, count, path: `/data/help/${language}/book-${bookId}.json`, sha256: createHash('sha256').update(json).digest('hex'), bytes: Buffer.byteLength(json) });
    console.log(`${language} book ${bookId}: ${Object.keys(words).length} words, ${Object.keys(text).length} texts, ${Buffer.byteLength(json)} bytes; ${missing.length} still in English, ${unused.length} no longer used.`);
    missing.slice(0, 15).forEach((entry) => console.log(`  in English: ${entry}`));
    unused.slice(0, 15).forEach((entry) => console.log(`  not used: ${entry}`));
  }
  if (!books.length) return;
  const version = createHash('sha256').update(books.map((book) => book.sha256).join()).digest('hex').slice(0, 16);
  await writeFile(resolve(directory, 'manifest.json'), `${JSON.stringify({ schemaVersion: 1, version, totalCount: books.reduce((sum, book) => sum + book.count, 0), books }, null, 2)}\n`, 'utf8');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  for (const { value } of HELP_LANGUAGES) if (value !== 'en') await exportLanguage(value);
}
