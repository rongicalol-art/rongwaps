import assert from 'node:assert/strict';
import test from 'node:test';
import { englishOfBook, readHelpFile, translationsOf } from '../../scripts/content/exportHelp';
import { HELP_BOOKS as BOOKS, HELP_KINDS, HELP_LANGUAGES, helpFileKey, textKey, translateContent } from '../../src/utils/helpText';
import { normalizeMeaning } from '../../src/utils/vocabulary/meaningChoices';
import { readJson } from '../acceptance_helpers';

/** content/help/: the finished books, and the words of every book, in the languages a learner can choose instead of English. */
const languages = HELP_LANGUAGES.map(({ value }) => value).filter((language) => language !== 'en');
/** Books translated completely; the others (so far) only with their words. */
const COVERED = [1, 2];
const helpFile = (language: string, kind: string, bookId: number) =>
  readJson<{ count: number; words: Record<string, string>; text: Record<string, string> }>(`public/data/help/${language}/${kind}-${bookId}.json`);
const han = (text: string) => (text.match(/\p{Script=Han}+/gu) ?? []).sort().join(' ');
/** A corrected English line may wait for its translation (the app shows the English), but not a whole lesson's worth. */
const MAY_WAIT = 0.01;

for (const language of languages) {
  test(`${language}: the finished books are covered, and every word of the others`, async () => {
    const known = await translationsOf(language);
    for (const bookId of BOOKS) {
      const source = await readHelpFile(language, bookId);
      const english = await englishOfBook(bookId);
      assert.ok(source, `content/help/${language}/book-${bookId}.json`);
      assert.deepEqual([...english.words.keys()].filter((id) => !source.words[id]), []);
      if (!COVERED.includes(bookId)) continue;
      const translated = known(bookId);
      const missing = [...english.text].filter((text) => !translated[text]);
      assert.ok(missing.length <= english.text.size * MAY_WAIT, `Book ${bookId}: ${missing.length} texts without a translation, first: ${missing.slice(0, 5).join(' | ')}`);
    }
  });

  test(`${language}: two words of a book read the same only when their English does`, async () => {
    // A race plans one quiz for all its players on the English meanings, so a translation must not make two answers look alike.
    for (const bookId of BOOKS) {
      const { words } = (await readHelpFile(language, bookId))!;
      const items = readJson<{ items: Array<{ id: string; traditional: string; meaning: string }> }>(`public/data/vocabulary/book-${bookId}.json`).items;
      const english = new Map<string, { meaning: string; word: string }>();
      const alike = items.flatMap(({ id, traditional, meaning }) => {
        const [shown, authored] = [words[id], meaning.replace(/\s*[;,]?\s*\(M:.*$/, '')].map(normalizeMeaning);
        const first = english.get(shown);
        if (!first) english.set(shown, { meaning: authored, word: traditional });
        return first && first.meaning !== authored ? [`${first.word} / ${traditional}: ${words[id]}`] : [];
      });
      assert.deepEqual(alike, []);
    }
  });

  test(`${language}: the Chinese inside an explanation is the same as in the English`, async () => {
    for (const bookId of BOOKS) {
      const { text } = (await readHelpFile(language, bookId))!;
      assert.deepEqual(Object.entries(text).filter(([english, translation]) => han(english) !== han(translation)).map(([english]) => english), []);
    }
  });

  test(`${language}: the exported files hold what the source says`, async () => {
    const known = await translationsOf(language);
    const listed = new Set(readJson<{ books: Array<{ bookId: number }> }>(`public/data/help/${language}/manifest.json`).books.map((file) => file.bookId));
    for (const bookId of BOOKS) {
      const text = known(bookId);
      const { files } = await englishOfBook(bookId);
      for (const kind of HELP_KINDS) {
        const translated = [...files[kind]].filter((english) => text[english] && text[english] !== english);
        if (!listed.has(helpFileKey(kind, bookId))) { assert.deepEqual(translated, []); continue; }
        const file = helpFile(language, kind, bookId);
        assert.equal(file.count, Object.keys(file.words).length + Object.keys(file.text).length);
        assert.deepEqual(translated.filter((english) => file.text[textKey(english)] !== text[english]), []);
      }
    }
  });

  test(`${language}: a card finds all its sentences in the files for cards`, async () => {
    // The extras of one card hold sentences of every book; they load the cards' files and nothing else.
    const known = BOOKS.map(await translationsOf(language));
    const files = BOOKS.map((bookId) => helpFile(language, 'cards', bookId).text);
    const lost: string[] = [];
    for (let shard = 0; shard < 512; shard += 16) {
      translateContent(readJson(`public/data/flashcard-extras/shard-${shard}.json`), {
        word: () => undefined,
        text: (english) => { if (known.some((text) => (text[english] ?? english) !== english) && !files.some((text) => text[textKey(english)])) lost.push(english); return undefined; },
      });
    }
    assert.deepEqual(lost, []);
  });
}
