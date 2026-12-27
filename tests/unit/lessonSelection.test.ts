import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { resetClearedBooksForTesting, useLessonSelection } from '../../src/screens/curriculum/hooks/useLessonSelection';
import type { LessonPartSelectionMap } from '../../src/types/models';
import { selectLesson, tapLesson, type LessonPicking } from '../../src/utils/lesson/lessonPicking';

test.beforeEach(() => {
  resetClearedBooksForTesting();
});

const PARTS_BY_LESSON: Record<number, number[]> = {
  1: [1, 2, 3],
  2: [1, 2],
  4: [1],
};

function harness(
  initial: LessonPartSelectionMap,
  activeBookId: number,
  defaultId: number | null,
) {
  let map = initial;
  const writes: LessonPartSelectionMap[] = [];
  const setSelectedLessonParts = (
    parts: LessonPartSelectionMap | ((prev: LessonPartSelectionMap) => LessonPartSelectionMap),
  ) => {
    map = typeof parts === 'function' ? parts(map) : parts;
    writes.push(map);
  };

  let selection: ReturnType<typeof useLessonSelection> | undefined;
  function Harness() {
    selection = useLessonSelection({
      activeBookId,
      defaultId,
      selectedLessonParts: map,
      availablePartsByLesson: PARTS_BY_LESSON,
      setSelectedLessonParts,
    });
    return null;
  }

  const render = () => {
    renderToStaticMarkup(createElement(Harness));
    assert.ok(selection);
    return selection;
  };

  return { render, writes, map: () => map };
}

test('lesson selection follows the saved deck for the active book', () => {
  const saved = { '1:2': [1, 2], '1:4': [1], '2:7': [1, 2, 3] };

  assert.deepEqual(harness(saved, 1, 1).render().selectedIds, [2, 4]);
  assert.deepEqual(harness(saved, 2, 3).render().selectedIds, [7]);
  assert.deepEqual(harness({}, 3, 5).render().selectedIds, [5]);
});

test('taking a lesson out persists only the active book with all of its parts', () => {
  const h = harness({ '1:2': [1], '1:4': [1], '2:7': [1] }, 1, 1);
  h.render().tap(4);

  assert.deepEqual(h.map(), {
    '2:7': [1],
    '1:2': [1, 2],
  });
});

test('cancelling returns to the book default lesson', () => {
  const h = harness({ '1:2': [1, 2], '1:4': [1], '2:7': [1] }, 1, 1);
  h.render().exit();

  assert.deepEqual(h.map(), {
    '2:7': [1],
    '1:1': [1, 2, 3],
  });
});

test('a tap adds a lesson while several are picked', () => {
  const h = harness({ '1:1': [1, 2, 3], '1:2': [1, 2] }, 1, 1);
  assert.equal(h.render().isPicking, true, 'a saved selection of several is still being picked');
  h.render().tap(4);
  assert.deepEqual(h.map(), {
    '1:1': [1, 2, 3],
    '1:2': [1, 2],
    '1:4': [1],
  });
});

test('tapping the only picked lesson drops it', () => {
  const h = harness({ '1:2': [1] }, 1, 1);
  assert.deepEqual(h.render().selectedIds, [2]);
  h.render().tap(2);
  assert.deepEqual(h.map(), {});
  assert.deepEqual(h.render().selectedIds, []);
});

test('Select picks a lesson, whether or not it was the one already picked', () => {
  // It used to take out the lesson the app had picked by itself, and Start went with it.
  assert.deepEqual(selectLesson({ ids: [1], isPicking: false }, 1), { ids: [1], isPicking: true });
  // Another lesson starts alone: the current one, far down the list, doesn't come along unseen.
  assert.deepEqual(selectLesson({ ids: [7], isPicking: false }, 1), { ids: [1], isPicking: true });
  assert.deepEqual(selectLesson({ ids: [1, 2], isPicking: true }, 3), { ids: [1, 2, 3], isPicking: true });
  assert.deepEqual(selectLesson({ ids: [1, 2], isPicking: true }, 2), { ids: [1, 2], isPicking: true });
});

test('with one lesson left, the next tap still adds instead of replacing it', () => {
  let state: LessonPicking = selectLesson({ ids: [7], isPicking: false }, 1);
  for (const id of [2, 2, 3]) state = tapLesson(state, id);
  assert.deepEqual(state, { ids: [1, 3], isPicking: true });
});

test('taking out the last lesson ends the picking, on the lesson the learner is on', () => {
  assert.deepEqual(tapLesson({ ids: [2], isPicking: true }, 2), { ids: [], isPicking: false });
  const h = harness({ '1:2': [1, 2], '1:4': [1] }, 1, 1);
  h.render().tap(4);
  assert.deepEqual(h.render().selectedIds, [2]);
  h.render().exit();
  assert.deepEqual(h.render().selectedIds, [1]);
});

test('not picking, a tap picks one lesson at a time', () => {
  assert.deepEqual(tapLesson({ ids: [1], isPicking: false }, 3), { ids: [3], isPicking: false });
  assert.deepEqual(tapLesson({ ids: [3], isPicking: false }, 3), { ids: [], isPicking: false });
});
