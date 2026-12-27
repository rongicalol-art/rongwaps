/** The lessons picked in the list, and whether the learner is picking several. */
export interface LessonPicking {
  ids: number[];
  isPicking: boolean;
}

/**
 * A tap on a lesson. Picking several: it adds the lesson or takes it out, also when only one is left; taking out the
 * last one ends the picking. Otherwise it picks this lesson alone, or drops it when it was the picked one.
 */
export function tapLesson({ ids, isPicking }: LessonPicking, id: number): LessonPicking {
  if (!isPicking) return { ids: ids.includes(id) ? [] : [id], isPicking: false };
  const next = ids.includes(id) ? ids.filter((value) => value !== id) : [...ids, id];
  return { ids: next, isPicking: next.length > 0 };
}

/**
 * "Select" in a lesson's menu: starts picking with this lesson, or adds it. It never takes a lesson out, and the lesson
 * the app had picked by itself doesn't come along: far down the list, nobody would see it is there.
 */
export function selectLesson({ ids, isPicking }: LessonPicking, id: number): LessonPicking {
  return { ids: isPicking && !ids.includes(id) ? [...ids, id] : isPicking ? ids : [id], isPicking: true };
}
