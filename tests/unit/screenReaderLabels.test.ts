import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PracticeChoiceButton } from '../../src/features/practice/components/PracticeChoiceButton';
import { SettingsDropdownPicker } from '../../src/lib/widgets/SettingsDropdownPicker';
import { SmartSentence } from '../../src/lib/widgets/SmartSentence';

const choice = (props: Partial<Parameters<typeof PracticeChoiceButton>[0]>) =>
  renderToStaticMarkup(h(PracticeChoiceButton, { children: 'teacher', ...props }));

test('a checked choice says correct or wrong, an open one says neither', () => {
  assert.match(choice({ state: 'correct' }), /teacher<span class="sr-only">, correct<\/span>/);
  assert.match(choice({ state: 'wrong' }), /teacher<span class="sr-only">, wrong<\/span>/);
  for (const state of ['idle', 'selected', 'muted'] as const) assert.doesNotMatch(choice({ state }), /sr-only/);
});

test('a choice named by a label carries the verdict in the label', () => {
  const html = choice({ state: 'wrong', 'aria-label': 'A red bag' });
  assert.match(html, /aria-label="A red bag, wrong"/);
  assert.doesNotMatch(html, /sr-only/);
});

test('Chinese sentences are marked as Chinese and their words are named by the word', () => {
  const html = renderToStaticMarkup(h(SmartSentence, { text: '你好' }));
  assert.match(html, /^<span lang="zh-Hant"/);
  assert.doesNotMatch(html, /aria-label/);
  assert.match(renderToStaticMarkup(h(SmartSentence, { text: '你好', characterPreference: 'simplified' })), /^<span lang="zh-Hans"/);
});

test('a settings picker says which option is chosen, not only what it sets', () => {
  const html = renderToStaticMarkup(h(SettingsDropdownPicker, {
    label: 'Time', ariaLabel: 'Reminder time', value: '20', onChange: () => {},
    options: [{ value: '19', label: '7 PM' }, { value: '20', label: '8 PM' }],
  }));
  assert.match(html, /aria-label="Reminder time: 8 PM"/);
});
