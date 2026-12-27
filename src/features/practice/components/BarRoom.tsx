import { useCallback, useLayoutEffect, useRef, type RefObject } from 'react';

/**
 * Tells a scrolling question how much of it the bottom result bar covers (`--bar-cover` on the scroller), measured,
 * because the bar grows with its result. Once an answer is checked the question scrolls up with the bar, so the
 * answers stay in view right above it. Returns the bar's `barRef`.
 */
export function useBarCover(scrollerRef: RefObject<HTMLElement | null>, isChecked: boolean) {
  const checkedRef = useRef(isChecked);
  useLayoutEffect(() => { checkedRef.current = isChecked; });
  return useCallback((bar: HTMLDivElement | null) => {
    const scroller = scrollerRef.current;
    if (!bar || !scroller) return undefined;
    const observer = new ResizeObserver(() => {
      // offsetTop, not the box on screen: the bar slides in, and only its resting place counts.
      const top = (bar.offsetParent?.getBoundingClientRect().top ?? 0) + bar.offsetTop;
      scroller.style.setProperty('--bar-cover', `${Math.max(0, Math.ceil(scroller.getBoundingClientRect().bottom - top))}px`);
      if (checkedRef.current) scroller.scrollTop = scroller.scrollHeight;
    });
    observer.observe(bar);
    observer.observe(scroller);
    return () => {
      observer.disconnect();
      scroller.style.removeProperty('--bar-cover');
    };
  }, [scrollerRef]);
}

/**
 * The last row of a question's scroller: the room the result bar comes up into. On a tall screen it is kept free from
 * the start, so nothing moves when the bar arrives. On a short one it gives way to the question until the bar is up,
 * and then takes what the bar really covers.
 */
export function BarRoom({ isBarUp }: { isBarUp: boolean }) {
  return (
    <div
      aria-hidden
      className="min-h-4 w-full shrink basis-[max(6.5rem,calc(13.5rem-var(--dock-inset,0px)))] md:basis-[max(6.5rem,calc(12.5rem-var(--dock-inset,0px)))]"
      style={isBarUp ? { minHeight: 'calc(var(--bar-cover, 0px) + 1rem)' } : undefined}
    />
  );
}
