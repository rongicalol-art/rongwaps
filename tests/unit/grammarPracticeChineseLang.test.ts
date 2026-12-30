import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

/**
 * Chinese in grammar practice is marked as Chinese (`lang`), so a screen reader reads it with a Chinese voice. Without
 * the mark it takes the page's language: on an Indonesian or Vietnamese page, VoiceOver read the sentences and tiles
 * with an Indonesian or Vietnamese voice. Every element set in the Chinese font carries `lang`, is hidden from screen
 * readers, or only holds `ContextualChineseText` (whose SmartSentence marks its own text). Those holders are listed
 * here, with a hidden picture's text: a `lang` on a holder would also reach the English labels of the blanks inside.
 */
const HOLDS_MARKED_TEXT: Array<[file: string, opening: string]> = [
  ['components/ExerciseItem.tsx', "<p key={at} className={cn('flex items-baseline font-chinese"],
  ['components/CountdownScene.tsx', '<span className="font-chinese font-semibold text-sm text-ui-ink-strong sm:text-base">'],
  ['exercises/OrderBuildExercise.tsx', '<div className="font-chinese font-semibold text-2xl leading-relaxed'],
  ['exercises/SlotBuildExercise.tsx', '<p className="text-center font-chinese font-semibold text-2xl'],
  ['exercises/SlotBuildExercise.tsx', '<p className="text-center font-chinese font-semibold text-3xl'],
  ['exercises/SlotReelsExercise.tsx', '<p className="text-center font-chinese font-semibold text-3xl'],
  // Inside a picture hidden from screen readers.
  ['components/CountdownScene.tsx', '<text x="60" y="41"'],
];

const ROOT = 'src/features/grammar-practice';
const files = readdirSync(ROOT, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.tsx'));

test('every element in the Chinese font in grammar practice is marked as Chinese', () => {
  const unmarked: string[] = [];
  for (const file of files) {
    const source = readFileSync(join(ROOT, file), 'utf8');
    for (const found of source.matchAll(/font-chinese/g)) {
      const before = source.slice(0, found.index);
      if (/wordClassName="[^"]*$/.test(before)) continue;
      const start = Math.max(...[...before.matchAll(/<[a-z][\w.]*[\s>]/g)].map((tag) => tag.index));
      const end = source.indexOf('>', found.index);
      const opening = source.slice(start, end + 1);
      if (/\blang=|aria-hidden/.test(opening)) continue;
      if (HOLDS_MARKED_TEXT.some(([listed, start]) => listed === file && opening.startsWith(start))) continue;
      unmarked.push(`${file}: ${opening.slice(0, 120)}`);
    }
  }
  assert.deepEqual(unmarked, []);
});

test('the list of containers is still current', () => {
  for (const [file, opening] of HOLDS_MARKED_TEXT) {
    assert.ok(readFileSync(join(ROOT, file), 'utf8').includes(opening), `${file}: ${opening}`);
  }
});
