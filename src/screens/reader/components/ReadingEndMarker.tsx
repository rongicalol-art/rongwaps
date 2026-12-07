import { useCallback, useEffect, useRef, useState } from 'react';
import { useAppStore } from '../../../store/useAppStore';

/** A glance is not a read: the end only counts after the reading has been open this long. */
const MIN_OPEN_MS = 8_000;

/**
 * Sits right after a reading's last line. The reading counts as read (for the lesson's done state, and as a study
 * day for the streak) once its recording plays through, or once the learner scrolls here after reading for a
 * while. Reading it again on another day counts as that day's study too.
 */
export function ReadingEndMarker({ readingId, hasFinished }: { readingId: string; hasFinished: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [counted, setCounted] = useState(false);
  const finish = useCallback(() => {
    const state = useAppStore.getState();
    state.markReadingRead(readingId);
    state.recordStudyDay();
    setCounted(true);
  }, [readingId]);

  useEffect(() => {
    if (hasFinished && !counted) finish();
  }, [counted, finish, hasFinished]);

  useEffect(() => {
    const el = ref.current;
    if (counted || !el || typeof IntersectionObserver === 'undefined') return undefined;
    const openedAt = Date.now();
    let timer: number | undefined;
    const observer = new IntersectionObserver(([entry]) => {
      window.clearTimeout(timer);
      if (!entry?.isIntersecting) return;
      timer = window.setTimeout(finish, Math.max(0, MIN_OPEN_MS - (Date.now() - openedAt)));
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, [counted, finish]);

  return <span ref={ref} aria-hidden className="block h-px w-full" />;
}
