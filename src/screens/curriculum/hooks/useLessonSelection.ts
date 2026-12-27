import { useCallback, useMemo, useState } from 'react';
import type { LessonPartSelectionMap } from '../../../types/models';
import { getSelectedLessonIds, setBookLessonSelection } from '../../../utils/lesson/lessonPartSelection';
import { selectLesson, tapLesson, type LessonPicking } from '../../../utils/lesson/lessonPicking';

interface UseLessonSelectionOptions {
  activeBookId: number;
  defaultId?: number | null;
  selectedLessonParts: LessonPartSelectionMap;
  availablePartsByLesson: Record<number, number[]>;
  setSelectedLessonParts: (
    parts: LessonPartSelectionMap
      | ((prev: LessonPartSelectionMap) => LessonPartSelectionMap),
  ) => void;
}

const clearedBooks = new Set<number>();

export function resetClearedBooksForTesting() {
  clearedBooks.clear();
}

/**
 * The lessons picked on the Learn screen, persisted in the same per-book deck
 * selection the practice screens use. "Select" in a lesson's menu (long press,
 * right-click) starts picking several; a tap then adds or removes a lesson
 * (`utils/lesson/lessonPicking.ts`). Cancel, opening one lesson, or taking out
 * the last one ends it. A saved selection of several is picked up as it was.
 */
export function useLessonSelection({
  activeBookId,
  defaultId,
  selectedLessonParts,
  availablePartsByLesson,
  setSelectedLessonParts,
}: UseLessonSelectionOptions) {
  const selectedIds = useMemo(() => {
    const saved = getSelectedLessonIds(selectedLessonParts, activeBookId);
    if (saved.length > 0) return saved;
    if (clearedBooks.has(activeBookId)) return [];
    return typeof defaultId === 'number' ? [defaultId] : [];
  }, [activeBookId, defaultId, selectedLessonParts]);

  /** The book lessons are being picked in: kept apart from the count, so one lesson left is still picking. */
  const [pickingBookId, setPickingBookId] = useState<number | null>(null);
  const isPicking = pickingBookId === activeBookId || selectedIds.length > 1;

  const write = useCallback((ids: number[]) => {
    if (ids.length === 0) {
      clearedBooks.add(activeBookId);
    } else {
      clearedBooks.delete(activeBookId);
    }
    setSelectedLessonParts((current) => (
      setBookLessonSelection(current, activeBookId, ids, availablePartsByLesson)
    ));
  }, [activeBookId, availablePartsByLesson, setSelectedLessonParts]);

  const apply = useCallback((next: LessonPicking) => {
    setPickingBookId(next.isPicking ? activeBookId : null);
    write(next.ids);
  }, [activeBookId, write]);

  /** Picks this lesson alone. */
  const enter = useCallback((id: number) => apply({ ids: [id], isPicking: false }), [apply]);
  const exit = useCallback(() => apply({ ids: typeof defaultId === 'number' ? [defaultId] : [], isPicking: false }), [apply, defaultId]);
  const tap = useCallback((id: number) => {
    const next = tapLesson({ ids: selectedIds, isPicking }, id);
    // The last of several taken out: back to the lesson the learner is on, like Cancel, so Start never disappears.
    if (isPicking && !next.isPicking) exit();
    else apply(next);
  }, [apply, exit, isPicking, selectedIds]);
  const select = useCallback((id: number) => apply(selectLesson({ ids: selectedIds, isPicking }, id)), [apply, isPicking, selectedIds]);
  /** Picks a run of lessons (Shift-click). */
  const selectRange = useCallback((ids: number[]) => apply({ ids, isPicking: true }), [apply]);

  return { selectedIds, isPicking, enter, exit, tap, select, selectRange };
}
