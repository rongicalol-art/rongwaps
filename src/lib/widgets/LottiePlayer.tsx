import { debugLogger } from '../../utils/debug/debugLogger';
import React, { useState, useEffect, useRef } from 'react';
import { useReducedMotion } from 'motion/react';
import type { ComponentType } from 'react';
import type { LottieComponentProps, LottieRefCurrentProps } from 'lottie-react';

// The lottie-react chunk and each animation's JSON are cached at module level so a
// remounted player renders its animation on the first frame. Until they are loaded the
// player is an empty box of its final size: no spinner, nothing to swap out.
let LottieComponent: ComponentType<LottieComponentProps> | null = null;
let lottieLoad: Promise<void> | null = null;
const animationCache = new Map<() => Promise<unknown>, unknown>();

/** Fetches the lottie-react chunk; safe to call early (idle after boot) and repeatedly. */
export function preloadLottie(): Promise<void> {
  lottieLoad ??= import('lottie-react').then((m) => { LottieComponent = m.default as ComponentType<LottieComponentProps>; });
  return lottieLoad;
}

type LottieAnimationData = LottieComponentProps['animationData'];

export interface LottiePlayerProps extends Omit<LottieComponentProps, 'animationData'> {
  /**
   * A dynamic import of a local animation JSON, e.g.
   * `() => import('../assets/anim.json').then((m) => m.default)`: the JSON
   * stays out of the caller's chunk and loads on demand. MUST be a
   * module-level constant — an inline arrow gets a new identity each render
   * and reloads the animation.
   */
  loadAnimationData: () => Promise<LottieAnimationData>;
  /** Restart a completed one-shot animation when it becomes visible again. */
  replayOnVisible?: boolean;
  width?: number | string;
  height?: number | string;
}

export const LottiePlayer: React.FC<LottiePlayerProps> = ({ 
  loadAnimationData,
  replayOnVisible = false,
  width = '100%', 
  height = '100%',
  style,
  ...props 
}) => {
  const cached = animationCache.get(loadAnimationData) as LottieAnimationData | undefined;
  const [data, setData] = useState<LottieAnimationData>(cached);
  const [loading, setLoading] = useState<boolean>(!cached);
  const [lottieReady, setLottieReady] = useState(LottieComponent !== null);
  useEffect(() => { if (!LottieComponent) void preloadLottie().then(() => setLottieReady(true)); }, []);
  const [error, setError] = useState<boolean>(false);
  const hostRef = useRef<HTMLDivElement>(null);
  const internalRef = useRef<LottieRefCurrentProps>(null);
  const playerRef = props.lottieRef ?? internalRef;
  const reduceMotion = useReducedMotion();
  const syncPlaybackRef = useRef<() => void>(() => {});
  const completedRef = useRef(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || loading || !lottieReady) return;
    // Treat the initial state as visible. Safari can deliver DOMLoaded before
    // the first IntersectionObserver callback; starting false pauses autoplay
    // in that window and can leave one-shot animations frozen on frame zero.
    let inView = true;
    let hasObserved = false;
    let resume = false;
    const sync = () => {
      const player = playerRef.current;
      if (!player?.animationItem) return;
      if (document.hidden || !inView || reduceMotion) {
        resume ||= !player.animationItem.isPaused;
        player.pause();
      } else if (resume) {
        resume = false;
        player.play();
      }
    };
    syncPlaybackRef.current = sync;
    const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([entry]) => {
      const nextInView = entry.isIntersecting && entry.intersectionRatio > 0;
      if (hasObserved && !inView && nextInView && replayOnVisible && completedRef.current && !reduceMotion) {
        completedRef.current = false;
        resume = false;
        playerRef.current?.goToAndPlay(0, true);
      }
      inView = nextInView;
      hasObserved = true;
      sync();
    });
    observer?.observe(host);
    document.addEventListener('visibilitychange', sync);
    return () => {
      observer?.disconnect();
      document.removeEventListener('visibilitychange', sync);
      syncPlaybackRef.current = () => {};
    };
  }, [data, loading, lottieReady, playerRef, reduceMotion, replayOnVisible]);

  useEffect(() => {
    // Cached remounts keep their artwork on screen without a loading-state swap.
    if (animationCache.has(loadAnimationData)) {
      setData(animationCache.get(loadAnimationData));
      setLoading(false);
      setError(false);
      return;
    }

    let isCurrent = true;
    setLoading(true);
    setError(false);

    void (async () => {
      try {
        const json: LottieAnimationData = animationCache.get(loadAnimationData) ?? await loadAnimationData();
        if (!isCurrent) return;
        animationCache.set(loadAnimationData, json);
        setData(json);
        setLoading(false);
      } catch (err) {
        if (!isCurrent) return;
        debugLogger.error('App', "Failed to load Lottie source:", err);
        setError(true);
        setLoading(false);
      }
    })();

    return () => {
      isCurrent = false;
    };
  }, [loadAnimationData]);

  if (loading || (!data && !error)) {
    return <div style={{ width, height, ...style }} />;
  }

  if (error || !data) {
    return (
      <div 
        style={{ width, height, ...style }} 
        className="flex items-center justify-center p-4 text-center"
      >
        <span className="text-ui-muted-strong font-bold text-sm">Failed to load animation</span>
      </div>
    );
  }

  return (
    <div ref={hostRef} style={{ width, height, ...style }} className="flex justify-center items-center">
      {LottieComponent && <LottieComponent animationData={data} {...props} lottieRef={playerRef}
        onComplete={(event) => {
          completedRef.current = true;
          props.onComplete?.(event);
        }}
        onDOMLoaded={(event) => {
          completedRef.current = false;
          playerRef.current?.setSubframe(false);
          props.onDOMLoaded?.(event);
          syncPlaybackRef.current();
        }} style={{ width: '100%', height: '100%' }} />}
    </div>
  );
};
