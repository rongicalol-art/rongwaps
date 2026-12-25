import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { build } from 'esbuild';
import type { FixItem, GrammarPractice } from '../../src/types/models';
import type { GrammarPracticeViewProps } from '../../src/features/grammar-practice/GrammarPracticeView';

/** Render the real presentation owners, isolating their dock and unrelated exercise dependencies. */
async function renderer(entry: string, exported: string) {
  const resolve = createRequire(import.meta.url).resolve;
  const bundled = await build({
    entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', write: false,
    plugins: [{ name: 'practice-presentation', setup(plugin) {
      plugin.onResolve({ filter: /^react(?:-dom)?(?:\/.*)?$/ }, ({ path }) => ({ path: pathToFileURL(resolve(path)).href, external: true }));
      plugin.onResolve({ filter: /^(\.\/exercises|\.\/components\/PracticeDock|\.\/ExerciseFrame|\.\.\/\.\.\/practice)$/ }, ({ path }) => ({ path, namespace: 'presentation-fixture' }));
      plugin.onLoad({ filter: /.*/, namespace: 'presentation-fixture' }, ({ path }) => ({ contents: path === './exercises'
        ? 'import {createElement as h} from "react"; const Exercise=({item})=>h("output",null,JSON.stringify(item)); export const PRACTICE_EXERCISES={"order-build":Exercise,"match-pairs":Exercise};'
        : path === './components/PracticeDock' ? 'export const PracticeDock=()=>null;'
          : path === './ExerciseFrame' ? 'import {createElement as h} from "react"; export const ExerciseFrame=({task,children})=>h("li",null,h("p",null,task),children); export const ExerciseResult=({sentence})=>h("output",null,sentence.english);'
            : 'import {createElement as h} from "react"; export const PracticeChoiceButton=({children,onClick,"aria-label":label})=>h("button",{onClick,"aria-label":label},children);' }));
    } }],
  });
  const module = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`);
  return module[exported];
}

const view = renderer('src/features/grammar-practice/GrammarPracticeView.tsx', 'GrammarPracticeView') as Promise<ComponentType<GrammarPracticeViewProps>>;
const fix = renderer('src/features/grammar-practice/components/FixExerciseItem.tsx', 'FixExerciseItem') as Promise<ComponentType<Record<string, unknown>>>;
const noop = () => {};

async function renderPractice(practice: GrammarPractice) {
  return renderToStaticMarkup(createElement(await view, {
    practice, script: 'traditional', showPinyin: false, showTranslation: false, contextTokens: [],
    onOpenWord: noop, onComplete: noop, barHost: null,
  }));
}

test('matching keeps its authored task visible even when marked quiet', async () => {
  const html = await renderPractice({ bookPage: 0, title: 'Book instruction', items: [{
    id: 'matching-fixture', source: 'own', kind: 'match-pairs', quiet: true,
    prompt: 'Match each reason to its result.', lines: [], replies: [],
  }] });
  assert.match(html, /<h1[^>]*>Match each reason to its result\.<\/h1>/);
});

test('the rendered bank is mixed without losing repeated words or changing the authored answer', async () => {
  const practice: GrammarPractice = { bookPage: 0, title: 'Build', items: [{
    id: 'repeat-fixture', source: 'own', kind: 'order-build',
    tiles: ['他', '又', '高', '又', '帥', '很'].map((traditional) => ({ traditional, pinyin: '' })),
    accepted: [{ order: ['他', '又', '高', '又', '帥'], sentence: { traditional: '他又高又帥。', pinyin: '', english: '' } }],
    fallbackRepair: 'Try again.',
  }] };
  const before = JSON.stringify(practice);
  const html = await renderPractice(practice);
  const rendered = JSON.parse(html.match(/<output>(.*?)<\/output>/s)![1].replaceAll('&quot;', '"'));
  assert.notDeepEqual(rendered.tiles, practice.items[0].kind === 'order-build' && practice.items[0].tiles);
  assert.deepEqual(rendered.tiles.map((tile: { traditional: string }) => tile.traditional).sort(), ['他', '又', '高', '又', '帥', '很'].sort());
  assert.equal(rendered.tiles.filter((tile: { traditional: string }) => tile.traditional === '又').length, 2);
  assert.equal(JSON.stringify(practice), before);
  assert.deepEqual(rendered.accepted, practice.items[0].kind === 'order-build' && practice.items[0].accepted);
});

test('fixing starts with the mistaken sentence: no gap, no choice and no corrected sentence before the wrong word is found', async () => {
  const words = (text: string) => text.split(' ').map((word) => ({ traditional: word }));
  const item: FixItem = {
    id: 'fix-fixture', source: 'own', kind: 'fix', wrong: words('我 吃 飯 完 了 。'), right: words('我 吃 完 飯 了 。'), wrongAt: 3, rightAt: 2,
    hint: 'It stays with its verb.', successNote: '吃完 is finished eating.',
    result: { traditional: '我吃完飯了。', pinyin: 'Wǒ chīwán fàn le.', english: 'I have finished eating.' },
  };
  const html = renderToStaticMarkup(createElement(await fix, {
    item, index: 3, active: true, script: 'traditional', showPinyin: false, shortcutsDisabled: false, onActivate: noop, onDone: noop,
  }));
  assert.match(html, /Tap the word in the wrong place/);
  for (const word of ['我', '吃', '飯', '完', '了']) assert.ok(html.includes(`aria-label="Fix ${word}"`));
  assert.ok(!html.includes('Put it'), 'the gaps open once the word is found');
  assert.ok(!html.includes(item.result.english) && !html.includes(item.successNote) && !html.includes(item.hint));
});
