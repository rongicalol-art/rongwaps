import type { ReactNode } from 'react';

/**
 * Where everything is, on every screen of Start here: the teacher on top, the stage in the middle, what to press at the
 * bottom. On a wide screen the stage stands on the left, with the teacher and the buttons beside it.
 */
export function Layout({ teacher, stage, actions }: { teacher: ReactNode; stage: ReactNode; actions: ReactNode }) {
  return (
    <div className="mx-auto grid min-h-0 w-full max-w-xl flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto] gap-y-4 px-4 pb-sheet-safe pt-1 lg:max-h-[46rem] lg:max-w-6xl lg:grid-cols-[minmax(0,1.5fr)_minmax(20rem,1fr)] lg:grid-rows-[1fr_auto] lg:gap-x-12 lg:gap-y-6 lg:px-12 lg:pb-12 lg:pt-4">
      <div className="lg:col-start-2 lg:row-start-1 lg:pt-6">{teacher}</div>
      <div className="flex min-h-0 lg:col-start-1 lg:row-span-2 lg:row-start-1">{stage}</div>
      <div className="lg:col-start-2 lg:row-start-2">{actions}</div>
    </div>
  );
}
