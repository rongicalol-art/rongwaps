import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import ts from 'typescript';
import { interfaceKey } from '../../src/utils/interfaceText';
import { readJson } from '../acceptance_helpers';

/** src/data/interface/: every text of the app's own screens, in the languages a learner can choose instead of English. */
const id = readJson<Record<string, string>>('src/data/interface/id.json');
const vi = readJson<Record<string, string>>('src/data/interface/vi.json');
const places = (text: string) => (text.match(/[#字*]|<[a-z]>/g) ?? []).sort().join('');

test('both languages have the same texts, and every number, name and element keeps its place', () => {
  assert.deepEqual(Object.keys(vi), Object.keys(id));
  for (const [language, table] of [['id', id], ['vi', vi]] as const) {
    for (const [key, text] of Object.entries(table)) {
      assert.equal(interfaceKey(key).key, key, `${key}: write a number as #, Chinese as 字 and ’ as '`);
      assert.equal(places(text.replace(/([#字*])\d/g, '$1')), places(key), `${language}: ${key} → ${text}`);
    }
  }
});

test('a translation is never the English of another text, which would translate it twice', () => {
  for (const table of [id, vi]) {
    assert.deepEqual(Object.values(table).filter((text) => text in table && table[text] !== text), []);
  }
});

/** Shown to the owner and to search engines, or public pages that stay English. */
const ENGLISH_ONLY = /\/dev\/|\/screens\/(?:debug|legal|public-doc|lesson-page|word-list|guides|grammar-page)\/|(?:DailyReview|Quiz|Sentences|Tone)Preview\.tsx$|DebugToolsOverlay/;
/** Props and fields that hold a text a learner reads or hears. */
const TEXT_NAMES = new Set(['aria-label', 'aria-description', 'ariaLabel', 'title', 'placeholder', 'label', 'message', 'description', 'actionLabel', 'dismissLabel', 'confirmLabel',
  'cancelLabel', 'closeLabel', 'loadingLabel', 'confirmLoadingLabel', 'hint', 'subtitle', 'headline', 'line', 'emptyTitle', 'emptyDescription']);
/** Names, what search engines read, and the question asked in the learner's own language. */
const STAYS_ENGLISH = new Set(['TOCFL', 'Kai', 'Flashcard actions · safe preview', 'Failed to load animation']);
const OWN_WORDS = /HelpLanguageOffer|StudyYourWay\.tsx|landing\/landingContent|[a-z]Preview\.ts$/;

const files = readdirSync('src', { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name)).map((entry) => join(entry.parentPath, entry.name))
  .filter((file) => !ENGLISH_ONLY.test(file) && !OWN_WORDS.test(file) && !/^src\/(?:data|types|services|store|utils)\//.test(file));

const HOLE = '\u0000';
/** The texts a source file shows, with a hole for each value and `<a>` for each element inside. */
function textsOf(file: string): string[] {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const texts: string[] = [];
  const strings = (node: ts.Node | undefined): void => {
    if (!node) return;
    if (ts.isStringLiteralLike(node)) texts.push(node.text);
    else if (ts.isTemplateExpression(node)) texts.push(node.head.text + node.templateSpans.map((span) => HOLE + span.literal.text).join(''));
    else if (ts.isJsxExpression(node) || ts.isParenthesizedExpression(node)) strings(node.expression);
    else if (ts.isConditionalExpression(node)) { strings(node.whenTrue); strings(node.whenFalse); }
    else if (ts.isBinaryExpression(node) && [ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.AmpersandAmpersandToken].includes(node.operatorToken.kind)) strings(node.right);
  };
  const visit = (node: ts.Node): void => {
    if (ts.isJsxElement(node) || ts.isJsxFragment(node)) {
      const children = node.children.filter((child) => !(ts.isJsxText(child) && child.containsOnlyTriviaWhiteSpaces) && !(ts.isJsxExpression(child) && !child.expression));
      if (children.length === 1 && ts.isJsxExpression(children[0])) strings(children[0]);
      else if (children.some((child) => ts.isJsxText(child))) {
        let elements = 0;
        texts.push(children.map((child) => (ts.isJsxText(child) ? decode(child.text) : ts.isJsxExpression(child) ? (child.expression && ts.isStringLiteralLike(child.expression) ? child.expression.text : HOLE) : `<${String.fromCharCode(97 + elements++)}>`)).join(''));
      }
    } else if (ts.isJsxAttribute(node) && TEXT_NAMES.has(node.name.getText())) strings(node.initializer);
    else if (ts.isPropertyAssignment(node) && TEXT_NAMES.has(node.name.getText().replace(/['"]/g, ''))) strings(node.initializer);
    else if (ts.isCallExpression(node) && /showFeedbackToast$/.test(node.expression.getText())) strings(node.arguments[0]);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return texts;
}
/** JSX drops the line breaks and indentation around a text. */
const decode = (text: string) => text.split('\n').map((line, index, lines) => (index ? line.trimStart() : line).slice(0, index < lines.length - 1 ? (index ? line.trimStart() : line).trimEnd().length : undefined)).filter(Boolean).join(' ').replace(/&apos;|&#39;|&rsquo;/g, "'").replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/&rarr;/g, '→').replace(/&hellip;/g, '…');

const keys = Object.keys(id);
function isTranslated(text: string): boolean {
  const { key } = interfaceKey(text);
  if (!/[A-Za-z]{2}/.test(key.replace(/<[a-z]>/g, '')) || key in id) return true;
  if (key.includes(HOLE)) {
    const shape = new RegExp(`^${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').split(HOLE).join('.*')}$`);
    if (keys.some((known) => shape.test(known))) return true;
  }
  // Elements at the edges (an icon, a key hint) are not part of the sentence; joined labels are looked up one by one.
  const inner = key.replace(/^(?:<[a-z]>\s*)+|(?:\s*<[a-z]>)+$/g, '');
  if (inner !== key) return isTranslated(inner);
  const parts = key.split(/ [·/] |[,:] |<[a-z]>/);
  return parts.length > 1 && parts.every(isTranslated);
}

test('every text of the app’s screens is in the table', () => {
  const missing = files.flatMap((file) => [...new Set(textsOf(file))]
    .filter((text) => /[A-Z]|\s/.test(text.trim()) && !STAYS_ENGLISH.has(text.trim()) && !isTranslated(text))
    .map((text) => `${file}: ${text.trim().replaceAll(HOLE, '{…}')}`));
  assert.deepEqual(missing, [], 'Add these to src/data/interface/id.json and vi.json');
});
