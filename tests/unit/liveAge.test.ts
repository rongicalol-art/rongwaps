import assert from 'node:assert/strict';
import test from 'node:test';
import { readJson } from '../acceptance_helpers';
import type { GrammarPractice, SlotBuildItem } from '../../src/types/models';
import { checkSlotBuild, practiceSlots } from '../../src/utils/grammar/grammarPracticeCheck';
import { validateGrammarPractice } from '../../src/utils/grammar/validateGrammarPractice';
import { ageOn, chineseNumber, withLiveAge } from '../../src/utils/grammar/liveAge';

const lessonFour = readJson<Record<string, GrammarPractice>>('content/grammar-practice/lessonFour.json');
const practice = Object.values(lessonFour).find((page) => page.items.some((item) => item.id === 'l4g5-5'))!;
const ageItem = practice.items.find((item) => item.id === 'l4g5-5') as SlotBuildItem;

const answerFor = (item: SlotBuildItem) => Object.fromEntries(practiceSlots(item).map((slot) => [slot.id, slot.answers[0]]));

test('the age item is a live age born 2016-01-01', () => {
  assert.deepEqual(ageItem.liveAge, { born: '2016-01-01' });
});

test('December 2026: the child is a little over ten (十歲多)', () => {
  const live = withLiveAge(ageItem, new Date(2026, 11, 17, 12));
  assert.equal(live.result.traditional, '十歲多。');
  assert.equal(live.result.english, 'A little over ten.');
  assert.deepEqual(answerFor(live), { s1: '十', s2: '歲', s3: '多' });
  assert.deepEqual(live.tiles.map((tile) => tile.traditional).sort(), ['九', '十', '十一', '多', '幾', '歲'].sort());
  assert.equal(checkSlotBuild(live, { s1: '十', s2: '歲', s3: '多' }).correct, true);
  assert.equal(checkSlotBuild(live, { s1: '十一', s2: '歲', s3: '多' }).correct, false);
});

test('January 2027: the child is a little over eleven (十一歲多)', () => {
  const live = withLiveAge(ageItem, new Date(2027, 0, 15, 12));
  assert.equal(live.result.traditional, '十一歲多。');
  assert.equal(live.result.simplified, '十一岁多。');
  assert.equal(live.result.pinyin, 'Shíyī suì duō.');
  assert.equal(live.result.english, 'A little over eleven.');
  assert.deepEqual(live.tiles.map((tile) => tile.traditional).sort(), ['十', '十一', '十二', '多', '幾', '歲'].sort());
  assert.equal(live.tiles.find((tile) => tile.traditional === '十二')?.pinyin, "shí'èr");
  assert.equal(checkSlotBuild(live, { s1: '十一', s2: '歲', s3: '多' }).correct, true);
  assert.equal(checkSlotBuild(live, { s1: '十', s2: '歲', s3: '多' }).correct, false);
  assert.match(live.repairs?.find((repair) => repair.placed?.includes('十'))?.note ?? '', /past eleven: 十一歲多/);
});

test('the live item still passes validation in later years', () => {
  for (const year of [2026, 2027, 2030, 2036]) {
    const live = withLiveAge(ageItem, new Date(year, 5, 1));
    const issues = validateGrammarPractice({ ...practice, items: practice.items.map((item) => (item.id === ageItem.id ? live : item)) }, `B1L04 ${year}`, 1);
    assert.deepEqual(issues, [], `${year}: ${issues.join('; ')}`);
  }
});

test('items without liveAge are left alone', () => {
  const other = practice.items.find((item) => item.id !== 'l4g5-5')!;
  assert.equal(withLiveAge(other, new Date(2030, 0, 1)), other);
});

test('ages and numbers', () => {
  assert.equal(ageOn('2016-01-01', new Date(2026, 11, 31)), 10);
  assert.equal(ageOn('2016-01-01', new Date(2027, 0, 1)), 11);
  assert.equal(ageOn('2016-06-15', new Date(2027, 5, 14)), 10);
  assert.deepEqual([9, 10, 11, 20, 21, 35].map(chineseNumber), ['九', '十', '十一', '二十', '二十一', '三十五']);
});
