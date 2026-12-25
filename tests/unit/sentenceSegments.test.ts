import assert from 'node:assert/strict';
import test from 'node:test';
import { sentenceSegments, validatedSentenceSegments } from '../../src/utils/vocabulary/sentenceSegments';

test('unknown groups split into known words, retaining compounds and UTF-16 offsets', () => {
  const input = '𠀀也把電腦。';
  const result = validatedSentenceSegments([
    { segment: '𠀀也把電腦', index: 0, input, isWordLike: true },
    { segment: '。', index: 6, input, isWordLike: false },
  ], new Set(['電腦']));
  assert.deepEqual(result.map(part => part.segment), ['𠀀', '也', '把', '電腦', '。']);
  for (const part of result) assert.equal(input.slice(part.index, part.index + part.segment.length), part.segment);
});

test('authored boundaries win, while punctuation and sentence text remain intact', () => {
  const text = '也把電腦拿來，忙不忙？';
  const result = sentenceSegments(text, ['電腦', '忙不忙']);
  assert.equal(result.map(part => part.segment).join(''), text);
  assert.ok(result.some(part => part.segment === '忙不忙'));
  assert.ok(result.some(part => part.segment === '電腦'));
});

test('traditional and simplified compounds use the same validation rules', () => {
  for (const word of ['電腦', '电脑']) {
    const text = `也把${word}`;
    const result = validatedSentenceSegments([{ segment: text, index: 0, input: text, isWordLike: true }], new Set([word]));
    assert.deepEqual(result.map(part => part.segment), ['也', '把', word]);
  }
});

test('a borrowed single character never cuts a longer word, but counts in its own sentence', () => {
  const words = (text: string, authored: string[]) => sentenceSegments(text, authored).filter((part) => part.isWordLike).map((part) => part.segment);
  // An exercise line borrows the words of the page's examples: 在 and 們 are among them.
  const borrowed = words('我現在要出去。', ['房間', '在', '我', '出去']);
  assert.ok(borrowed.includes('現在'), borrowed.join('|'));
  assert.ok(borrowed.includes('出去'));
  // The example itself: the words spell it, so 我 + 去 stays two words (我去 is slang in the dictionary).
  assert.deepEqual(words('我去夜市。', ['我', '去', '夜市']), ['我', '去', '夜市']);
});

test('pairs the dictionary would misread are cut the way the sentence means', () => {
  const words = (text: string) => sentenceSegments(text).filter((part) => part.isWordLike).map((part) => part.segment).join('|');
  assert.match(words('你得先寫功課，才能看電視。'), /才\|能/);
  assert.match(words('今天幾月幾號？'), /幾\|號$/);
  assert.match(words('我不知道。'), /不\|知道/);
  assert.match(words('他等了十分鐘。'), /十\|分鐘/);
  assert.match(words('他们都会来。'), /都\|会/);
  assert.match(words('他們是一家人。'), /一家人/);
  const text = '我去等了三十分鐘，才能進去。';
  const parts = sentenceSegments(text);
  assert.equal(parts.map((part) => part.segment).join(''), text);
  for (const part of parts) assert.equal(text.slice(part.index, part.index + part.segment.length), part.segment);
});

test('course words the splitter takes apart stay whole, so a tap explains the word', () => {
  const words = (text: string) => sentenceSegments(text).filter((part) => part.isWordLike).map((part) => part.segment);
  for (const [text, word] of [
    ['我覺得你一個人跟不認識的人見面，不太安全。', '見面'], ['老師叫學生下課以後打掃一下。', '下課'], ['吃了藥還是不舒服。', '不舒服'],
    ['我最近窮死了，連三明治也吃不起。', '三明治'], ['有的外國人吃了會生病。', '有的'], ['百货公司快要关了。', '百货公司'],
  ]) assert.ok(words(text).includes(word), `${text} → ${words(text).join('|')}`);
  // Only where the pieces are exactly the word: 所有 + 的 and 五千 + 萬 are something else.
  assert.ok(!words('請所有的同事吃披薩。').includes('有的'));
});

test("the names in the books' dialogues are one word, in both scripts", () => {
  const words = (text: string) => sentenceSegments(text).filter((part) => part.isWordLike).map((part) => part.segment);
  for (const [text, name] of [
    ['除了生活習慣很不一樣，良介的室友還常常把房間弄得很髒。', '良介'], ['以凡，你貼在豆漿盒子上的那張貼紙，可以給我嗎？', '以凡'],
    ['可欣很喜歡香水，我們送她一瓶香水吧。', '可欣'], ['国安跟家乐去打网球。', '国安'], ['国安跟家乐去打网球。', '家乐'],
  ]) assert.ok(words(text).includes(name), `${text} → ${words(text).join('|')}`);
});
