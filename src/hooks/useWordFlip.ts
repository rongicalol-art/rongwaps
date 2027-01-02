import { useCallback, useLayoutEffect, useRef, type RefObject } from 'react';
import { useReducedMotion } from 'motion/react';

/** How high the changed word rises over the others (px), and how long the change takes. */
const HOP = 26;
export const WORD_FLIP_MS = 620;
const EASE = 'cubic-bezier(.45,0,.2,1)';

interface Place { x: number; y: number; node: HTMLElement }

/**
 * Words that change places travel there. Mark each word's element with `data-word="<key>"` and the word the change
 * is about with `data-changed`, call the returned `capture` right before the change, and pass a value that differs
 * once the change is drawn. Every word then glides from its old place to its new one. With `capture(true)` the
 * changed word rises over its neighbours on the way, drops in when it is new, and lifts off when it is gone.
 */
export function useWordFlip(ref: RefObject<HTMLElement | null>, order: string) {
  const reduceMotion = useReducedMotion();
  const before = useRef<{ places: Map<string, Place>; hop: boolean } | null>(null);

  // Measured inside the sentence, so scrolling between the two moments changes nothing.
  const places = useCallback(() => {
    const root = ref.current;
    const found = new Map<string, Place>();
    if (!root) return found;
    const origin = root.getBoundingClientRect();
    root.querySelectorAll<HTMLElement>('[data-word]').forEach((node) => {
      const box = node.getBoundingClientRect();
      found.set(node.dataset.word ?? '', { x: box.left - origin.left, y: box.top - origin.top, node });
    });
    return found;
  }, [ref]);

  const capture = useCallback((hop = false) => {
    const found = places();
    // The changed word may be gone after the change: keep a copy that can still fly off.
    found.forEach((place) => { if ('changed' in place.node.dataset) place.node = place.node.cloneNode(true) as HTMLElement; });
    before.current = { places: found, hop };
  }, [places]);

  useLayoutEffect(() => {
    const change = before.current;
    const root = ref.current;
    before.current = null;
    if (!change || !root || reduceMotion) return;
    const from = change.places;
    const to = places();
    to.forEach((end, key) => {
      const start = from.get(key);
      const hops = change.hop && 'changed' in end.node.dataset;
      if (!start) {
        if (hops) end.node.animate([{ opacity: 0, transform: `translateY(${-HOP}px)` }, { opacity: 1, transform: 'none' }], { duration: WORD_FLIP_MS * 0.7, delay: WORD_FLIP_MS * 0.25, easing: EASE, fill: 'backwards' });
        return;
      }
      const x = start.x - end.x;
      const y = start.y - end.y;
      if (Math.abs(x) < 0.5 && Math.abs(y) < 0.5) return;
      end.node.animate(
        [{ transform: `translate(${x}px, ${y}px)` }, ...(hops ? [{ transform: `translate(${x / 2}px, ${y / 2 - HOP}px)` }] : []), { transform: 'none' }],
        { duration: WORD_FLIP_MS, easing: EASE },
      );
    });
    from.forEach((start, key) => {
      if (to.has(key) || !change.hop || !('changed' in start.node.dataset)) return;
      const ghost = start.node;
      ghost.removeAttribute('data-word');
      ghost.setAttribute('aria-hidden', 'true');
      Object.assign(ghost.style, { position: 'absolute', left: `${start.x}px`, top: `${start.y}px`, pointerEvents: 'none' });
      root.append(ghost);
      ghost.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateY(${-HOP}px)` }], { duration: WORD_FLIP_MS * 0.6, easing: EASE, fill: 'forwards' })
        .finished.catch(() => {}).finally(() => ghost.remove());
    });
  }, [order, places, reduceMotion, ref]);

  return capture;
}
