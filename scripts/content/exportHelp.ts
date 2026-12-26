/**
 * Meanings and explanations in a learner's own language (src/services/helpLanguage.ts):
 * content/help/<language>/book-N.json -> public/data/help/<language>/, three files a book. The source keeps the English beside each
 * translation, so an English text that changes shows up here as missing; until it is translated the app shows the
 * English. Run after `content:export` or a change to the vocabulary packs.
 *
 *   npm run help:export
 */
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { HELP_BOOKS, HELP_KINDS, HELP_LANGUAGES, helpFileKey, TEST_FIELDS, textKey, translateContent, type HelpKind } from '../../src/utils/helpText';

const ROOT = process.cwd();
/** Where the English of a book stands, by the help file that serves it. The study parts and the flashcard extras repeat the texts of the cards. */
const PACKS: Record<HelpKind, string[]> = { cards: ['vocabulary', 'course-examples'], lessons: ['grammar', 'readings'], tests: ['lesson-tests'] };

export interface HelpFile {
  /** Course word id -> its meaning, without the measure word (that comes from the English meaning). */
  words: Record<string, string>;
  /** English text -> the same text in this language. */
  text: Record<string, string>;
}

const readJson = async <T>(file: string): Promise<T | null> =>
  JSON.parse(await readFile(resolve(ROOT, file), 'utf8').catch(() => 'null')) as T | null;
export const readHelpFile = (language: string, bookId: number) => readJson<HelpFile>(`content/help/${language}/book-${bookId}.json`);

/** Formulas name parts of speech by their letters (Vs, Neg, Vaux) and Chinese has words like KTV: neither is English to translate. Short titles are: “And You?”, "Who", "if …". */
const isEnglish = (text: string) => /[a-z]{2}|\ba\b|\be\.g\./.test(text.replace(/\b(?:Vaux|Aux|Neg|Adv)\b/g, ''));

/** "pharmacy (M: 家 jiā)" -> "(M: 家 jiā)": the measure word is the same in every language. */
const measureWord = (meaning = '') => /\s*[;,]?\s*(\(M:[^()]*(?:\([^)]*\)[^()]*)*\))/.exec(meaning)?.[1];

/** Every word (with its measure word, if a meaning names one) and every other English text of a book that the app would translate, found by the app's own walk. */
export async function englishOfBook(bookId: number): Promise<{ words: Map<string, string | undefined>; text: Set<string>; files: Record<HelpKind, Set<string>> }> {
  const words = new Map<string, string | undefined>();
  const files: Record<HelpKind, Set<string>> = { cards: new Set(), lessons: new Set(), tests: new Set() };
  for (const file of HELP_KINDS) for (const kind of PACKS[file]) {
    const pack = await readJson<{ items: Array<{ id: string; meaning: string; simple?: string }> }>(`public/data/${kind}/book-${bookId}.json`);
    if (kind === 'vocabulary') pack?.items.forEach(({ id, meaning, simple }) => words.set(id, measureWord(meaning) ?? measureWord(simple)));
    translateContent(pack, {
      word: () => undefined,
      // A lesson loads the cards' file too. A test loads only its own.
      text: (english) => { if (isEnglish(english) && !(file === 'lessons' && files.cards.has(english))) files[file].add(english); return undefined; },
    }, file === 'tests' ? TEST_FIELDS : undefined);
  }
  return { words, text: new Set(HELP_KINDS.flatMap((file) => [...files[file]])), files };
}

/** A text may stand in two books; its translation is written down once, in either. */
export async function translationsOf(language: string): Promise<(bookId: number) => Record<string, string>> {
  const files = new Map<number, Record<string, string>>(await Promise.all(HELP_BOOKS.map(async (bookId) => [bookId, (await readHelpFile(language, bookId))?.text ?? {}] as const)));
  const everywhere = Object.assign({}, ...[...files.values()].reverse()) as Record<string, string>;
  return (bookId) => ({ ...everywhere, ...files.get(bookId) });
}

async function exportLanguage(language: string) {
  const directory = resolve(ROOT, 'public/data/help', language);
  const translations = await translationsOf(language);
  const books: { bookId: number; count: number; path: string; sha256: string; bytes: number }[] = [];
  /** Any two files may be read together, so a key means one text in all of them. */
  const keys = new Map<string, string>();
  await mkdir(directory, { recursive: true });
  for (const bookId of HELP_BOOKS) {
    const source = await readHelpFile(language, bookId);
    if (!source) continue;
    const english = await englishOfBook(bookId);
    const words: Record<string, string> = {};
    for (const [id, measure] of english.words) {
      if (source.words[id]) words[id] = measure ? `${source.words[id]} ${measure}` : source.words[id];
    }
    const known = translations(bookId);
    const sizes: string[] = [];
    for (const kind of HELP_KINDS) {
      const text: Record<string, string> = {};
      for (const sentence of english.files[kind]) {
        const translation = known[sentence];
        if (!translation || translation === sentence) continue;
        const key = textKey(sentence);
        if ((keys.get(key) ?? sentence) !== sentence) throw new Error(`${language} book ${bookId}: "${sentence}" and "${keys.get(key)}" share the key ${key}.`);
        keys.set(key, sentence);
        text[key] = translation;
      }
      const file = { schemaVersion: 1, bookId: helpFileKey(kind, bookId), count: 0, words: kind === 'cards' ? words : {}, text };
      file.count = Object.keys(file.words).length + Object.keys(text).length;
      if (!file.count) continue;
      const json = `${JSON.stringify(file)}\n`;
      await writeFile(resolve(directory, `${kind}-${bookId}.json`), json, 'utf8');
      books.push({ bookId: file.bookId, count: file.count, path: `/data/help/${language}/${kind}-${bookId}.json`, sha256: createHash('sha256').update(json).digest('hex'), bytes: Buffer.byteLength(json) });
      sizes.push(`${kind} ${Object.keys(text).length} texts, ${Buffer.byteLength(json)} bytes`);
    }
    // A book that only has its words (so mixed quizzes stay in one language) has no text to miss.
    const covered = Object.keys(source.text).length > 0;
    const missing = [...[...english.words.keys()].filter((id) => !source.words[id]), ...(covered ? [...english.text].filter((sentence) => !known[sentence]) : [])];
    const unused = [...Object.keys(source.words).filter((id) => !english.words.has(id)), ...Object.keys(source.text).filter((sentence) => !english.text.has(sentence))];
    console.log(`${language} book ${bookId}: ${Object.keys(words).length} words; ${sizes.join('; ')}; ${missing.length} still in English, ${unused.length} no longer used.`);
    missing.slice(0, 15).forEach((entry) => console.log(`  in English: ${entry}`));
    unused.slice(0, 15).forEach((entry) => console.log(`  not used: ${entry}`));
  }
  if (!books.length) return;
  const kept = new Set(['manifest.json', ...books.map(({ path }) => path.split('/').pop())]);
  for (const name of await readdir(directory)) if (name.endsWith('.json') && !kept.has(name)) await rm(resolve(directory, name));
  const version = createHash('sha256').update(books.map((book) => book.sha256).join()).digest('hex').slice(0, 16);
  await writeFile(resolve(directory, 'manifest.json'), `${JSON.stringify({ schemaVersion: 1, version, totalCount: books.reduce((sum, book) => sum + book.count, 0), books }, null, 2)}\n`, 'utf8');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  for (const { value } of HELP_LANGUAGES) if (value !== 'en') await exportLanguage(value);
}
