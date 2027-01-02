import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import ts from 'typescript';

/**
 * A learner may read zhuyin instead of pinyin. A screen that prints a stored reading itself would still show pinyin, so
 * every reading goes through src/lib/widgets/Reading.tsx: <Reading>, <ReadText>, useReadingText, useReadingsInText.
 */
const READING = /pinyin|syllable|soundShift|numberToToneMarks|\bpy\b/i;
/** Text these return is already in the learner's choice; `className` and the like never print a reading. */
const CONVERTED = /^(?:readingText|readingsInText|choiceText|zhuyinLine|cn)$/;

/** Files that print pinyin on purpose, and why. */
const STAYS_PINYIN: Record<string, string> = {
  'src/lib/widgets/Reading.tsx': 'the shared code itself',
  'src/lib/widgets/SmartSentence.tsx': 'pinyin above a word; zhuyin takes the branch before it',
  'src/screens/reader/components/ReaderChunk.tsx': 'pinyin above a character; zhuyin takes the branch before it',
  'src/screens/lesson-test/components/PinyinText.tsx': 'pinyin above a character; zhuyin takes the branch before it',
  'src/screens/sentences/components/SentenceFeed.tsx': 'pinyin above a character; zhuyin takes the branch before it',
  'src/features/flashcards/components/FlashcardBackFace.tsx': 'pinyin above a character; zhuyin takes the branch before it',
  'src/app/components/AppSettingsDrawer.tsx': 'the sample sentence shows the choice itself',
  'src/app/components/StudyYourWay.tsx': 'the sample word shows the choice itself',
  ...Object.fromEntries(['PinyinChart', 'play/BuildStep', 'stage/CharacterFigure', 'stage/SceneFigure', 'stage/Syllable', 'stage/TuneFigure', 'stage/WordFigure', 'play/ShowStep']
    .map((file) => [`src/screens/start-here/${file}.tsx`, 'Start here teaches pinyin itself'])),
};
/** Public pages, read before anyone can choose, and the owner's previews. */
const PUBLIC = /\/screens\/(?:landing|word-list|grammar-page|guides|lesson-page|legal|public-doc|debug)\/|Preview\.tsx$|\/dev\//;
const LABELS = new Set(['aria-label', 'aria-description', 'title', 'alt', 'label', 'ariaLabel']);

const files = readdirSync('src', { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && entry.name.endsWith('.tsx'))
  .map((entry) => join(entry.parentPath, entry.name));

/** The values an expression can print. */
function leaves(node: ts.Expression | undefined): ts.Expression[] {
  if (!node) return [];
  if (ts.isParenthesizedExpression(node)) return leaves(node.expression);
  if (ts.isConditionalExpression(node)) return [...leaves(node.whenTrue), ...leaves(node.whenFalse)];
  if (ts.isBinaryExpression(node)) {
    return node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken ? leaves(node.right) : [...leaves(node.left), ...leaves(node.right)];
  }
  if (ts.isTemplateExpression(node)) return node.templateSpans.flatMap((span) => leaves(span.expression));
  if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node) || ts.isStringLiteralLike(node) || ts.isArrowFunction(node)) return [];
  if (ts.isCallExpression(node)) {
    if (ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'map') {
      const [draw] = node.arguments;
      return draw && ts.isArrowFunction(draw) && !ts.isBlock(draw.body) ? leaves(draw.body) : [];
    }
    if (CONVERTED.test(node.expression.getText())) return [];
    // A call that draws elements (createPortal): what they print is visited by itself.
    if (/<[A-Za-z>]/.test(node.getText())) return [];
  }
  return [node];
}

function printedReadings(file: string, text = readFileSync(file, 'utf8')): string[] {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found: string[] = [];
  const check = (expression: ts.Expression | undefined) => {
    for (const leaf of leaves(expression)) {
      const code = leaf.getText();
      if (READING.test(code)) found.push(`${file}:${source.getLineAndCharacterOfPosition(leaf.getStart()).line + 1} ${code.replace(/\s+/g, ' ').slice(0, 80)}`);
    }
  };
  const visit = (node: ts.Node): void => {
    if (ts.isJsxExpression(node) && node.parent && (ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent))) check(node.expression);
    if (ts.isJsxAttribute(node) && LABELS.has(node.name.getText()) && node.initializer && ts.isJsxExpression(node.initializer)) check(node.initializer.expression);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

test('no screen prints a stored reading without the learner’s choice of pinyin or zhuyin', () => {
  const found = files.filter((file) => !PUBLIC.test(file) && !(file in STAYS_PINYIN)).flatMap((file) => printedReadings(file));
  assert.deepEqual(found, [], 'Show these with <Reading>, <ReadText>, useReadingText or useReadingsInText (src/lib/widgets/Reading.tsx)');
});

test('the check sees a reading printed by itself, in a label and behind a condition', () => {
  assert.equal(printedReadings('x.tsx', 'const a = <p>{card.pinyin}</p>;').length, 1);
  assert.equal(printedReadings('x.tsx', 'const a = <p aria-label={`Hear ${card.pinyin}`}>{show && numberToToneMarks(card.pinyin)}</p>;').length, 2);
  assert.equal(printedReadings('x.tsx', 'const a = <p>{rows.map((row) => row.pinyin)}</p>;').length, 1);
  assert.equal(printedReadings('x.tsx', 'const a = <p>{show ? <Reading pinyin={card.pinyin} /> : readingText(card.pinyin)}</p>;').length, 0);
});

test('a file on the list of exceptions still exists', () => {
  assert.deepEqual(Object.keys(STAYS_PINYIN).filter((file) => !files.includes(file)), []);
});
