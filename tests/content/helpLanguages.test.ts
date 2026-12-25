import assert from 'node:assert/strict';
import test from 'node:test';
import { englishOfBook, readHelpFile } from '../../scripts/content/exportHelp';
import { HELP_LANGUAGES, textKey } from '../../src/utils/helpText';
import { normalizeMeaning } from '../../src/utils/vocabulary/meaningChoices';
import { readJson } from '../acceptance_helpers';

/** content/help/: Book 2, and the words of every book, in the languages a learner can choose instead of English. */
const languages = HELP_LANGUAGES.map(({ value }) => value).filter((language) => language !== 'en');
const BOOKS = [1, 2, 3, 4];
const han = (text: string) => (text.match(/\p{Script=Han}+/gu) ?? []).sort().join(' ');
/** A corrected English line may wait for its translation (the app shows the English), but not a whole lesson's worth. */
const MAY_WAIT = 0.01;

for (const language of languages) {
  test(`${language}: Book 2 is covered, and every word of the other books`, async () => {
    for (const bookId of BOOKS) {
      const source = await readHelpFile(language, bookId);
      const english = await englishOfBook(bookId);
      assert.ok(source, `content/help/${language}/book-${bookId}.json`);
      assert.deepEqual([...english.words.keys()].filter((id) => !source.words[id]), []);
      if (bookId !== 2) continue;
      const missing = [...english.text].filter((text) => !source.text[text]);
      assert.ok(missing.length <= english.text.size * MAY_WAIT, `${missing.length} texts without a translation, first: ${missing.slice(0, 5).join(' | ')}`);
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
    const { text } = (await readHelpFile(language, 2))!;
    assert.deepEqual(Object.entries(text).filter(([english, translation]) => han(english) !== han(translation)).map(([english]) => english), []);
  });

  test(`${language}: the exported pack holds what the source says`, async () => {
    const { text } = (await readHelpFile(language, 2))!;
    const pack = readJson<{ count: number; words: Record<string, string>; text: Record<string, string> }>(`public/data/help/${language}/book-2.json`);
    assert.equal(pack.count, Object.keys(pack.words).length + Object.keys(pack.text).length);
    const { text: asked } = await englishOfBook(2);
    assert.deepEqual([...asked].filter((english) => text[english] && text[english] !== english && pack.text[textKey(english)] !== text[english]), []);
  });
}
