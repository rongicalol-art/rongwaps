import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Reading, ReadingStyleProvider, ReadingUnder, ReadText } from '../../src/lib/widgets';
import { toZhuyin, zhuyinInText, zhuyinLine } from '../../src/utils/pinyin/zhuyin';

test('a syllable becomes its symbols and its tone mark', () => {
  assert.deepEqual(toZhuyin('xué'), { symbols: ['ㄒ', 'ㄩ', 'ㄝ'], tone: 'ˊ' });
  assert.deepEqual(toZhuyin('shī'), { symbols: ['ㄕ'], tone: '' });
  assert.deepEqual(toZhuyin('ma'), { symbols: ['ㄇ', 'ㄚ'], tone: '˙' });
  assert.deepEqual(toZhuyin('lǜ'), { symbols: ['ㄌ', 'ㄩ'], tone: 'ˋ' });
  assert.deepEqual(toZhuyin('jù'), { symbols: ['ㄐ', 'ㄩ'], tone: 'ˋ' });
  assert.deepEqual(toZhuyin('yái'), { symbols: ['ㄧ', 'ㄞ'], tone: 'ˊ' });
  assert.deepEqual(toZhuyin('r'), { symbols: ['ㄦ'], tone: '' });
  assert.equal(toZhuyin('sxng'), null);
});

test('a line of pinyin keeps its punctuation, its spaces and its Latin letters', () => {
  assert.equal(zhuyinLine('Péngyǒu ne?'), 'ㄆㄥˊ ㄧㄡˇ ˙ㄋㄜ?');
  assert.equal(zhuyinLine("Xī'ān"), 'ㄒㄧ ㄢ');
  assert.equal(zhuyinLine('mǎ → mā'), 'ㄇㄚˇ → ㄇㄚ');
  assert.equal(zhuyinLine('KTV hěn guì'), 'KTV ㄏㄣˇ ㄍㄨㄟˋ');
});

test('in an explanation only the readings right behind their characters change', () => {
  assert.equal(zhuyinInText('book (M: 本 běn)'), 'book (M: 本 ㄅㄣˇ)');
  assert.equal(zhuyinInText('最 (zuì) means most'), '最 (ㄗㄨㄟˋ) means most');
  // A sound named by itself, an English gloss, and Vietnamese with its own accents stay.
  for (const text of ['You hear yíxià', '歌(song)', '口 mouth', 'Từ 本 đứng sau số đếm', '書 (sách)']) assert.equal(zhuyinInText(text), text);
});

const show = (style: 'pinyin' | 'zhuyin', node: ReturnType<typeof createElement>) => (
  renderToStaticMarkup(createElement(ReadingStyleProvider, { value: style }, node)));

test('the learner’s choice decides what is shown', () => {
  assert.equal(show('pinyin', createElement(Reading, { pinyin: 'xue2' })), 'xué');
  assert.equal(show('zhuyin', createElement(Reading, { pinyin: 'xué' })).replace(/<[^>]+>/g, ''), 'ㄒㄩㄝˊ');
  assert.match(show('zhuyin', createElement(Reading, { pinyin: 'xué', both: true })), /ㄒㄩㄝˊ.*xué/);
  // Without a choice around it (public pages) a reading is pinyin.
  assert.equal(renderToStaticMarkup(createElement(Reading, { pinyin: 'xué' })), 'xué');
});

test('pinyin stands under a sentence, zhuyin beside its characters, never both and never neither', () => {
  const sentence = { text: '學生。', pinyin: 'xuéshēng.' };
  assert.equal(show('pinyin', createElement(ReadText, sentence)), '學生。');
  assert.match(show('pinyin', createElement(ReadingUnder, sentence)), /xuéshēng/);
  assert.equal(show('zhuyin', createElement(ReadText, sentence)).match(/zy-col/g)?.length, 2);
  assert.equal(show('zhuyin', createElement(ReadText, sentence)).replace(/<[^>]+>/g, ''), '學ㄒㄩㄝˊ生ㄕㄥ。');
  assert.equal(show('zhuyin', createElement(ReadingUnder, sentence)), '');
  // Pinyin that can't be matched to the characters stays a line, in zhuyin.
  const unmatched = { text: '學生', pinyin: 'xuéshēng men' };
  assert.equal(show('zhuyin', createElement(ReadText, unmatched)), '學生');
  assert.match(show('zhuyin', createElement(ReadingUnder, unmatched)), /ㄒㄩㄝˊ/);
});
