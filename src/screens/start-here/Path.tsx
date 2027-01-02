import { useEffect, useRef, useState } from 'react';
import classmatePicture from '../../assets/images/readings/b1l01-r01-new-classmate-v8.webp';
import { ActionButton, AppIcon, Drawer, ScreenHeader } from '../../lib/widgets';
import { cn } from '../../utils/cn';
import { START_HERE_CHAPTERS, START_HERE_LESSONS } from './data';
import { PinyinChart } from './PinyinChart';

interface PathProps {
  completed: readonly number[];
  passed: boolean;
  onOpenLesson: (lessonId: number) => void;
  onOpenCheck: () => void;
  onGoToLesson1: () => void;
  onClose: () => void;
  /** A sheet lies over the path: the window gives it the keyboard. */
  onSheet: (isOpen: boolean) => void;
}

/** The way to Lesson 1: twelve lessons in three chapters, and the picture of Lesson 1 waiting at the end. */
export function Path({ completed, passed, onOpenLesson, onOpenCheck, onGoToLesson1, onClose, onSheet }: PathProps) {
  const done = new Set(completed);
  const next = START_HERE_LESSONS.find(({ id }) => !done.has(id));
  const [sheet, setSheet] = useState<'chart' | 'skip' | null>(null);
  const openSheet = (which: 'chart' | 'skip' | null) => { setSheet(which); onSheet(which !== null); };
  const nextRow = useRef<HTMLButtonElement>(null);
  // Coming back after a lesson, the next one is in view.
  useEffect(() => { if (done.size > 0) nextRow.current?.scrollIntoView({ block: 'center' }); }, [done.size]);

  return (
    <>
      <ScreenHeader variant="window" onBack={onClose} title="Start here" social={false}
        rightAction={<ActionButton variant="secondary" size="sm" className="normal-case tracking-normal !text-sm" onClick={() => openSheet('chart')}>Pinyin chart</ActionButton>} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-xl flex-col gap-8 px-4 pb-6 pt-2 min-[1400px]:grid min-[1400px]:max-w-6xl min-[1400px]:grid-cols-3 min-[1400px]:gap-x-8 min-[1400px]:px-10">
          {START_HERE_CHAPTERS.map((chapter) => (
            <section key={chapter.id} className="flex flex-col gap-3">
              <h2 className="text-xl font-black text-ui-ink-strong">{chapter.title}</h2>
              {START_HERE_LESSONS.filter((lesson) => lesson.chapter === chapter.id).map((lesson) => {
                const isNext = lesson.id === next?.id;
                return (
                  <button key={lesson.id} ref={isNext ? nextRow : undefined} type="button" onClick={() => onOpenLesson(lesson.id)}
                    className={cn('tactile flex w-full items-center gap-4 rounded-control border-2 py-3 pl-3 pr-4 text-left focus-ring', isNext ? 'border-brand-primary bg-brand-primary-soft' : 'border-ui-border bg-ui-surface hover:bg-ui-hover')}>
                    <span aria-hidden translate="no" className={cn('font-chinese flex h-12 w-20 shrink-0 items-center justify-center whitespace-nowrap text-2xl font-extrabold', isNext ? 'text-brand-primary-deep' : 'text-ui-muted-strong')}>{lesson.glyph}</span>
                    <span className="min-w-0 flex-1 text-lg font-extrabold leading-snug text-ui-ink-strong">{lesson.title}</span>
                    {done.has(lesson.id) && <AppIcon name="check" size={22} className="shrink-0 text-ui-muted-strong" aria-label="Done" />}
                  </button>
                );
              })}
              {chapter.id === 3 && (
            <button type="button" onClick={onOpenCheck} className={cn('tactile mt-1 flex w-full flex-col overflow-hidden rounded-feature border-2 text-left focus-ring', !next && !passed ? 'border-brand-primary bg-brand-primary-soft' : 'border-ui-border bg-ui-surface hover:bg-ui-hover')}>
              <img src={classmatePicture} alt="" className="aspect-video w-full rounded-t-[22px] border-b-2 border-ui-border" />
              <span className="flex w-full items-center gap-3 px-4 py-3.5">
                <span className="flex-1 text-lg font-extrabold text-ui-ink-strong">Ready for Lesson 1?</span>
                {passed && <AppIcon name="check" size={22} className="text-ui-muted-strong" aria-label="Done" />}
              </span>
            </button>
              )}
            </section>
          ))}
        </div>
      </div>
      <div className="mx-auto flex w-full max-w-xl shrink-0 flex-col items-center gap-1 px-4 pb-sheet-safe pt-3">
        <ActionButton variant="primary" size="lg" fullWidth onClick={() => { if (next) onOpenLesson(next.id); else if (passed) onGoToLesson1(); else onOpenCheck(); }}>
          {next ? (done.size > 0 ? 'Continue' : 'Start') : passed ? 'Go to Lesson 1' : 'Ready check'}
        </ActionButton>
        {!passed && next && <ActionButton variant="quiet" size="md" className="normal-case tracking-normal !text-base" onClick={() => openSheet('skip')}>I know this already</ActionButton>}
      </div>

      <Drawer isOpen={sheet === 'skip'} onClose={() => openSheet(null)} mdPlacement="side" phoneSheet title="Already know pinyin and tones?">
        <div className="flex flex-col gap-3">
          <ActionButton variant="primary" size="lg" fullWidth onClick={() => { openSheet(null); onOpenCheck(); }}>Take the Ready check</ActionButton>
          <ActionButton variant="secondary" size="lg" fullWidth onClick={onGoToLesson1}>Go to Lesson 1</ActionButton>
        </div>
      </Drawer>
      <Drawer isOpen={sheet === 'chart'} onClose={() => openSheet(null)} mdPlacement="side" phoneSheet title="Pinyin chart">
        <div className="-mx-2 h-[70dvh] overflow-hidden rounded-control border-2 border-ui-border md:h-[calc(100dvh-8rem)]"><PinyinChart /></div>
      </Drawer>
    </>
  );
}
