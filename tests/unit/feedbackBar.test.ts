import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FeedbackBottomBar, type FeedbackBottomBarProps } from '../../src/features/practice/components/FeedbackBottomBar';

const bar = (props: Partial<FeedbackBottomBarProps>) => renderToStaticMarkup(createElement(FeedbackBottomBar, {
  status: 'wrong', onContinue: () => {}, showCheck: false, ...props,
}));

test('the words a match round mixed up are one row each, in the study font, with their reading', () => {
  const html = bar({
    correctAnswer: '中國 China, 英國 the UK',
    words: [{ hanzi: '中國', pinyin: 'Zhōngguó', meaning: 'China' }, { hanzi: '英國', pinyin: 'Yīngguó', meaning: 'the UK; England', simple: 'the UK' }],
  });
  const rows = [...html.matchAll(/<li[^>]*>(.*?)<\/li>/g)].map(([, row]) => row);
  assert.equal(rows.length, 2);
  assert.match(rows[0], /<span lang="zh[^"]*" class="font-chinese[^"]*">中國<\/span>/);
  assert.match(rows[0], /Zhōngguó/);
  assert.match(rows[1], /the UK</, 'the short meaning, like the rest of the quiz');
  // The run-on line stays for screen readers only.
  assert.equal(html.split('中國 China').length - 1, 1);
});

test('the result and its word stand together, and Report this word sits on the result line', () => {
  const html = bar({ word: { hanzi: '老師', pinyin: 'lǎoshī', meaning: 'teacher' }, onReport: () => {} });
  assert.equal(html.split('Report this word"').length - 1, 2, 'one flag: its label and its tooltip');
  assert.ok(html.indexOf('Not quite') < html.indexOf('Report this word'));
  assert.ok(html.indexOf('Report this word') < html.indexOf('老師</span>'));
});
