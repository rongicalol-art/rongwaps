import assert from 'node:assert/strict';
import test from 'node:test';
import type { CorrectedSentence } from '../../src/types/models';
import { correctedIssues, correctionOf, plainText, sentenceUnits, waysToFix, wordGaps } from '../../src/utils/grammar/correctedSentence';

const words = (text: string) => text.split(' ').map((word) => ({ traditional: word }));
const move: CorrectedSentence = { wrong: words('今天 我 有事 ， 要 一下 出去 。'), right: words('今天 我 有事 ， 要 出去 一下 。'), wrongAt: 5, rightAt: 6 };
const missing: CorrectedSentence = { wrong: words('雖然 很貴 ， 我 喜歡 。'), right: words('雖然 很貴 ， 可是 我 喜歡 。'), rightAt: 3 };
const extra: CorrectedSentence = { wrong: words('他 是 姓 李 。'), right: words('他 姓 李 。'), wrongAt: 1 };
const swap: CorrectedSentence = { wrong: words('我 不 看完 書 。'), right: words('我 還沒 看完 書 。'), wrongAt: 1, rightAt: 1 };

test('the kind of correction follows from the sentence', () => {
  assert.deepEqual([move, missing, extra, swap].map(correctionOf), ['move', 'in', 'out', 'swap']);
  assert.deepEqual([move, missing, extra, swap].flatMap(correctedIssues), []);
});

test('a mark stays with the word before it, and a word that stays keeps its identity', () => {
  const [wrong, right] = [sentenceUnits(move, 'wrong'), sentenceUnits(move, 'right')];
  assert.deepEqual(wrong.map((unit) => unit.word.traditional + unit.after.map((mark) => mark.text.traditional).join('')), ['今天', '我', '有事，', '要', '一下', '出去。']);
  assert.deepEqual(right.map((unit) => unit.word.traditional + unit.after.map((mark) => mark.text.traditional).join('')), ['今天', '我', '有事，', '要', '出去', '一下。']);
  const key = (units: typeof wrong, word: string) => units.find((unit) => unit.word.traditional === word)?.key;
  for (const word of ['今天', '有事', '出去', '一下']) assert.equal(key(wrong, word), key(right, word));
  // A swapped word is two different words: one leaves, one comes.
  assert.notEqual(key(sentenceUnits(swap, 'wrong'), '不'), key(sentenceUnits(swap, 'right'), '還沒'));
});

test('an opening quote belongs to the word after it', () => {
  const quoted: CorrectedSentence = { wrong: words('他 說 ： 「 你 好 」 。'), right: words('他 說 ： 「 您 好 」 。'), wrongAt: 4, rightAt: 4 };
  const unit = sentenceUnits(quoted, 'wrong').find((entry) => entry.changed)!;
  assert.deepEqual([unit.before.map((mark) => mark.text.traditional), unit.word.traditional], [['「'], '你']);
});

test('a lifted word can go anywhere but back, and one gap makes the sentence right', () => {
  const gaps = wordGaps(move);
  const rest = move.wrong.filter((_, index) => index !== move.wrongAt);
  const put = (to: number) => plainText([...rest.slice(0, to), move.wrong[move.wrongAt!], ...rest.slice(to)]);
  assert.ok(gaps.every((gap) => put(gap.to) !== plainText(move.wrong)));
  assert.deepEqual(gaps.filter((gap) => put(gap.to) === plainText(move.right)).map((gap) => gap.to), [move.rightAt]);
  assert.equal(new Set(gaps.map((gap) => gap.to)).size, gaps.length);
});

test('of two neighbours in the wrong order, moving either one repairs the sentence', () => {
  assert.deepEqual(waysToFix(move).map(({ wrongAt, rightAt }) => [wrongAt, rightAt]), [[5, 6], [6, 5]]);
  // Both ways draw the same words with the same identities; only the word that moves differs.
  const drawn = waysToFix(move).map((way) => [...sentenceUnits(way, 'wrong'), ...sentenceUnits(way, 'right')]);
  assert.deepEqual(drawn[0].map((unit) => unit.key), drawn[1].map((unit) => unit.key));
  assert.deepEqual(drawn.map((units) => units.find((unit) => unit.changed)?.word.traditional), ['一下', '出去']);
  assert.ok(waysToFix(move).every((way) => correctedIssues(way).length === 0));
  const far: CorrectedSentence = { wrong: words('我 很 喜歡 吃 臭豆腐 也 。'), right: words('我 也 很 喜歡 吃 臭豆腐 。'), wrongAt: 5, rightAt: 1 };
  assert.deepEqual([far, missing, extra, swap].map((sentence) => waysToFix(sentence).length), [1, 1, 1, 1]);
});

test('two sentences that differ in more than the marked word are refused', () => {
  assert.match(correctedIssues({ ...move, right: words('今天 他 有事 ， 要 出去 一下 。') }).join(), /more than the marked word/);
  assert.match(correctedIssues({ ...move, wrongAt: 3 }).join(), /not a word of the wrong sentence/);
  assert.match(correctedIssues({ wrong: move.wrong, right: move.right }).join(), /mark the word/);
});
