import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { readJson } from '../acceptance_helpers';
import type { LessonTestFile, LessonTestLesson, LessonTestPack } from '../../src/types/lessonTest';
import { isValidLessonTestFile, lessonTestPartKey, type GenericContentManifest } from '../../src/utils/packValidators';
import { loadLessonTestContext, pictureProblems, runProblems, scopeProblems, structureProblems, wordProblems } from '../../scripts/content/lessonTestRules';
import { lessonTestEdition } from '../../scripts/content/lessonTestEdition';

/**
 * Authored lesson tests (content/lesson-tests): only taught words, TOCFL-shaped questions with one key each,
 * every grammar point of the lesson in every possible run, and a review share from earlier lessons.
 * The rules live in scripts/content/lessonTestRules.ts (shared with the draft checker); guide: content/lesson-tests/README.md.
 */

const lessons: LessonTestLesson[] = readdirSync('content/lesson-tests').filter((folder) => /^book-\d+$/.test(folder))
  .flatMap((folder) => readdirSync(`content/lesson-tests/${folder}`).filter((file) => /^lesson\d+\.json$/.test(file))
    .map((file) => readJson<LessonTestLesson>(`content/lesson-tests/${folder}/${file}`)));
const ctx = loadLessonTestContext();

test('lesson tests use only words taught by their lesson', () => {
  assert.deepEqual(lessons.flatMap((lesson) => scopeProblems(lesson, ctx)), []);
});

test('lesson test questions are well formed', () => {
  assert.deepEqual(lessons.flatMap((lesson) => structureProblems(lesson, ctx)), []);
});

test('every picture a lesson test names exists', () => {
  assert.deepEqual(lessons.flatMap((lesson) => pictureProblems(lesson, ctx)), []);
});

test('every possible run tests every grammar point of the lesson and reviews earlier lessons', () => {
  assert.deepEqual(lessons.flatMap((lesson) => runProblems(lesson, ctx)), []);
});

test('from Book 2 on, a test shows most of its lesson\'s new words', () => {
  assert.deepEqual(lessons.flatMap((lesson) => wordProblems(lesson, ctx)), []);
});

test('the exported pack matches the authored tests, and every spoken line has a recording', () => {
  const problems: string[] = [];
  for (const lesson of lessons) {
    const pack = readJson<LessonTestPack>(`public/data/lesson-tests/book-${lesson.bookId}.json`);
    const exported = pack.items.find((item) => item.key === lesson.key);
    if (!exported) { problems.push(`${lesson.key}: not exported (npm run lesson-tests:export)`); continue; }
    // The pack is the authored lesson plus recordings and content fingerprints: without them it must be identical.
    const withoutAudio = JSON.parse(JSON.stringify(exported, (field, value) => (field === 'audio' || field === 'edition' ? undefined : value)));
    for (const [slotIndex, slot] of lesson.slots.entries()) {
      for (const [index, version] of slot.versions.entries()) {
        if (exported.slots[slotIndex]?.versions[index]?.edition !== lessonTestEdition(version)) problems.push(`${version.id}: edition is out of date (npm run lesson-tests:export)`);
      }
    }
    if (JSON.stringify(withoutAudio) !== JSON.stringify(lesson)) problems.push(`${lesson.key}: pack is out of date (npm run lesson-tests:export)`);
    const visit = (node: unknown, path: string): void => {
      if (!node || typeof node !== 'object') return;
      const record = node as Record<string, unknown>;
      if ('speaker' in record && !record.audio) problems.push(`${lesson.key}: no recording at ${path}`);
      for (const [field, value] of Object.entries(record)) if (field !== 'audio') visit(value, `${path}.${field}`);
    };
    visit(exported, lesson.key);
    const letters = lesson.band === 'B' ? (['A', 'B', 'C', 'D'] as const) : (['A', 'B', 'C'] as const);
    if (!pack.sounds.ding || letters.some((letter) => !pack.sounds.letters?.[letter])) {
      problems.push(`book ${lesson.bookId}: the ding or a letter has no recording`);
    }
  }
  assert.deepEqual(problems, []);
});

test('every lesson has its own test file, the same as in its book pack and listed in the manifest', () => {
  const manifest = readJson<GenericContentManifest>('public/data/lesson-tests/manifest.json');
  const problems: string[] = [];
  const listed = new Set<string>();
  for (const entry of manifest.lessons ?? []) {
    listed.add(`b${entry.bookId}l${String(entry.lessonId).padStart(2, '0')}`);
    const text = readFileSync(`public${entry.path}`, 'utf8');
    const file = JSON.parse(text) as LessonTestFile;
    const pack = readJson<LessonTestPack>(`public/data/lesson-tests/book-${entry.bookId}.json`);
    const inBook = pack.items.find((item) => item.lessonId === entry.lessonId);
    if (!isValidLessonTestFile(file, lessonTestPartKey(entry.bookId, entry.lessonId))) problems.push(`${entry.path}: not a valid lesson test file`);
    if (createHash('sha256').update(text).digest('hex') !== entry.sha256) problems.push(`${entry.path}: sha256 differs from the manifest`);
    if (JSON.stringify(file.lesson) !== JSON.stringify(inBook) || JSON.stringify(file.sounds) !== JSON.stringify(pack.sounds)) {
      problems.push(`${entry.path}: differs from book-${entry.bookId}.json (npm run lesson-tests:export)`);
    }
  }
  for (const lesson of lessons) if (!listed.has(lesson.key)) problems.push(`${lesson.key}: no lesson file in the manifest (npm run lesson-tests:export)`);
  assert.deepEqual(problems, []);
});
