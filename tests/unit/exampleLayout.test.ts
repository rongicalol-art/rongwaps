import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SmartSentence } from '../../src/lib/widgets/SmartSentence';

/** Clauses a flashcard keeps on one line. One that doesn't fit would wrap inside its box and pull the label to its last line. */
const keptWhole = (text: string) => renderToStaticMarkup(h(SmartSentence, { text, exampleLayout: true })).split('inline-block max-w-full').length - 1;

test('a clause is kept whole only when it fits beside the label of its speaker', () => {
  assert.equal(keptWhole('他很高興，許多國家都承認那所大學的學位。'), 2);
  assert.equal(keptWhole('A：他很高興。B：許多國家都承認那所大學的學位。'), 1);
});

test('the first line of a dialogue shares its line with the play button', () => {
  assert.equal(keptWhole('A：你要不要去看電視？B：好。'), 2);
  assert.equal(keptWhole('A：你要不要去樓下看電視？B：好。'), 1);
});
