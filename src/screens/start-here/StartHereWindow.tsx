import { useCallback, useRef, useState } from 'react';
import { WorkspaceWindow } from '../../lib/widgets';
import { useModalFocus } from '../../hooks/useModalFocus';
import { useAppStore } from '../../store/useAppStore';
import { START_HERE_LESSONS } from './data';
import { LessonPlayer } from './LessonPlayer';
import { Path } from './Path';
import { ReadyCheck } from './ReadyCheck';
import './startHere.css';

interface StartHereWindowProps {
  onClose: () => void;
  onGoToLesson1: () => void;
  /** DEV previews open a lesson directly. */
  initialView?: number | 'check';
}

/** Everything to know before Lesson 1, for someone who has never seen Chinese. */
export function StartHereWindow({ onClose, onGoToLesson1, initialView }: StartHereWindowProps) {
  const completed = useAppStore((state) => state.startHereCompletedLessons);
  const passed = useAppStore((state) => state.startHerePassed);
  const finishLesson = useAppStore((state) => state.markStartHereLessonDone);
  const pass = useAppStore((state) => state.markStartHerePassed);
  /** The path, a lesson, or the Ready check. */
  const [view, setView] = useState<number | 'path' | 'check'>(initialView ?? 'path');
  const [hasSheet, setHasSheet] = useState(false);
  const windowRef = useRef<HTMLDivElement>(null);
  const toPath = useCallback(() => setView('path'), []);
  const focus = useModalFocus({ containerRef: windowRef, isActive: !hasSheet, onEscape: view === 'path' ? onClose : toPath });
  const lesson = START_HERE_LESSONS.find(({ id }) => id === view);
  const toLesson1 = () => { onClose(); onGoToLesson1(); };

  return (
    <WorkspaceWindow ref={windowRef} {...focus} role="dialog" aria-modal="true" aria-label="Start here" tabIndex={-1} layer="overlay" tone="canvas" className="sh-root">
      {view === 'path' && <Path completed={completed} passed={passed} onOpenLesson={setView} onOpenCheck={() => setView('check')} onGoToLesson1={toLesson1} onClose={onClose} onSheet={setHasSheet} />}
      {lesson && <LessonPlayer key={lesson.id} lesson={lesson} onFinish={finishLesson} onLeave={toPath} />}
      {view === 'check' && <ReadyCheck onPass={pass} onLeave={toPath} onOpenLesson={setView} onGoToLesson1={toLesson1} />}
    </WorkspaceWindow>
  );
}
