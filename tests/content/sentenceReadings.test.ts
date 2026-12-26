import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { alignSentenceSyllables, alignWordSyllables, getPinyinTone, type WordSyllable } from '../../src/utils/pinyin/pinyinTones';

/**
 * A sentence's pinyin has to say what its characters say, the way the book does: 不 and 一 with their tone changes, and
 * every course word as on its own card (研究 yánjiù, not the mainland yánjiū). Zhuyin is made from this pinyin.
 */
const read = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;
const packs = (folder: string): string[] => readdirSync(folder, { recursive: true, encoding: 'utf8' })
  .filter((name) => name.endsWith('.json') && !name.endsWith('manifest.json')).map((name) => join(folder, name));

interface Card { id: string; traditional: string; pinyin?: string; examples?: string }
const cards = [1, 2, 3, 4].flatMap((book) => read<{ items: Card[] }>(`public/data/vocabulary/book-${book}.json`).items);

/** Text → its pinyin, wherever a pack holds the two side by side. */
const texts = new Map<string, { text: string; pinyin: string; where: string }>();
const add = (text: string, pinyin: string, where: string) => texts.set(`${text}|${pinyin}`, { text, pinyin, where });
function collect(node: unknown, where: string): void {
  if (Array.isArray(node)) return node.forEach((item) => collect(item, where));
  if (!node || typeof node !== 'object') return;
  const { traditional, chinese, pinyin } = node as Record<string, unknown>;
  const text = traditional ?? chinese;
  if (typeof text === 'string' && typeof pinyin === 'string' && pinyin) add(text, pinyin, where);
  Object.values(node).forEach((value) => collect(value, where));
}
for (const folder of ['grammar', 'readings', 'lesson-tests', 'course-examples']) packs(`public/data/${folder}`).forEach((path) => collect(read(path), path));
for (const card of cards) if (card.examples) collect(JSON.parse(card.examples), card.id);
for (const path of packs('public/data/dictionary-examples')) {
  for (const rows of Object.values(read<{ items: Record<string, string[][]> }>(path).items)) rows.forEach(([, text, pinyin]) => add(text, pinyin, path));
}
const aligned = [...texts.values()].flatMap(({ text, pinyin, where }) => {
  const syllables = alignSentenceSyllables(text, pinyin);
  return syllables ? [{ characters: Array.from(text), syllables, where }] : [];
});
const around = (characters: string[], at: number) => characters.slice(Math.max(0, at - 5), at + 6).join('').replace(/\n/g, ' ');

test('every card sentence has one syllable for each character', () => {
  const unmatched = cards.flatMap((card) => (card.examples ? JSON.parse(card.examples) as { chinese: string; pinyin: string }[] : [])
    // Digits, Latin letters and a word given twice (腳踏車／自行車) are read out in another number of syllables.
    .filter(({ chinese }) => !/[\d／]|[a-z]/i.test(chinese)).filter(({ chinese, pinyin }) => !alignSentenceSyllables(chinese, pinyin)).map(({ chinese, pinyin }) => `${card.id} ${chinese} ${pinyin}`));
  assert.deepEqual(unmatched, [], 'A character or a syllable is missing, doubled or wrong');
});

test('不 is bú before a fourth tone and bù before the others', () => {
  const wrong = aligned.flatMap(({ characters, syllables, where }) => characters.flatMap((character, at) => {
    const [own, next] = [syllables[at], syllables[at + 1]];
    if (character !== '不' || !own || !next || getPinyinTone(own.text) === 5 || getPinyinTone(next.text) === 5) return [];
    // 不得不一起 bù yìqǐ: 一 is a first tone underneath.
    const fourth = characters[at + 1] !== '一' && getPinyinTone(next.text) === 4;
    return (getPinyinTone(own.text) === 2) === fourth ? [] : [`${around(characters, at)} ${own.text} ${next.text} (${where})`];
  }));
  assert.deepEqual([...new Set(wrong)], []);
});

/** 一 keeps its first tone in an order, a date, a floor, one o'clock (as the book prints it), a string of digits and these words. */
const FIRST_TONE = /第一|[二三四五六七八九十百零〇]一|一[二三四五六七八九十零〇]|(?:星期|禮拜|週)一|一[樓月號]|月一日|點一的|(?:^|上午|下午|從|我們)一點(?=$|[到在寫])|一年級|萬一|之一|唯一|統一|初一|[高大]一[的時]|一對一|買一送一|一一|，一是/;

test('一 changes its tone before another syllable', () => {
  const wrong = aligned.flatMap(({ characters, syllables, where }) => characters.flatMap((character, at) => {
    const [own, next] = [syllables[at], syllables[at + 1]];
    if (character !== '一' || !own || !next || getPinyinTone(own.text) !== 1) return [];
    // One of the exceptions, with this 一 in it.
    const start = Math.max(0, at - 3);
    const window = characters.slice(start, at + 4).join('');
    const kept = [...window.matchAll(new RegExp(FIRST_TONE, 'g'))].some((match) => match.index <= at - start && at - start < match.index + match[0].length);
    return kept ? [] : [`${around(characters, at)} ${own.text} ${next.text} (${where})`];
  }));
  assert.deepEqual([...new Set(wrong)], []);
});

const plain = (syllable: WordSyllable | null | undefined) => syllable?.text.toLowerCase().replace(/['’\s]/g, '') ?? '';
const toneless = (syllable: string) => syllable.normalize('NFD').replace(/[̀́̄̌]/g, '').normalize('NFC');
/** The same letters are another word here: 穿著 zhe "is wearing", 教會 "teach until known", 得了 "able to", 當天 "that same day". */
const OTHER_WORD = /穿著|教會|教學|教法|得了|得到|得很|當天/;
/** Two words that only touch: 好奇怪, 上當面, 大都市, 有空氣, 出差錯, 好好處罰. */
const ACROSS = /好奇怪|上當面|大都市|有空氣|出差錯|好處[理罰]/;

test('a sentence reads a course word as its card does', () => {
  const readings = new Map<string, string[][]>();
  for (const { traditional, pinyin } of cards) {
    if (Array.from(traditional).length < 2 || !pinyin || /[/(（.…]/.test(traditional)) continue;
    const forms = pinyin.split(/\s+\/\s+/).map((form) => alignWordSyllables(traditional, form)?.map(plain)).filter((form) => form?.every(Boolean)) as string[][];
    if (forms.length) readings.set(traditional, [...readings.get(traditional) ?? [], ...forms]);
  }
  const longest = Math.max(...[...readings.keys()].map((word) => Array.from(word).length));
  const wrong = new Map<string, string>();
  for (const { characters, syllables, where } of aligned) {
    for (let at = 0; at < characters.length; at += 1) {
      for (let length = Math.min(longest, characters.length - at); length >= 2; length -= 1) {
        const word = characters.slice(at, at + length).join('');
        const forms = readings.get(word);
        if (!forms) continue;
        const said = syllables.slice(at, at + length).map(plain);
        const same = !said.every(Boolean) || forms.some((form) => form.every((syllable, index) => (
          // 這/那 zhè/zhèi on a card; a light tone; 一 and 不 have their own tests.
          syllable.split('/').some((one) => one === said[index] || toneless(one) === said[index] || one === toneless(said[index])) || '一不'.includes(characters[at + index]))));
        if (!same && !OTHER_WORD.test(word) && !ACROSS.test(characters.slice(Math.max(0, at - 1), at + length + 2).join(''))) wrong.set(`${word} ${forms[0].join(' ')} ≠ ${said.join(' ')}`, `${around(characters, at)} (${where})`);
        at += length - 1;
        break;
      }
    }
  }
  assert.deepEqual([...wrong].map((entry) => entry.join(' · ')), []);
});
