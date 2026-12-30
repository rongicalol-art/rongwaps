import { debugLogger } from '../../utils/debug/debugLogger';
import { interruptions } from './interruptions';

export interface PlayRangeOptions {
  rate?: number;
  onTime?: (time: number) => void;
  onUnavailable?: () => void;
  onComplete?: () => void;
  /** Set false when the range source is a large track that should stream only. */
  cacheOnComplete?: boolean;
}

/** A clip already on the device starts at once or not at all. */
const LOCAL_WAIT_MS = 2500;
/** A clip still downloading: on a weak signal 2.5 s gave up on most words, and threw away what had arrived. */
const DOWNLOAD_WAIT_MS = 8000;
const waitFor = (src: string) => (/^(?:blob|data):/.test(src) ? LOCAL_WAIT_MS : DOWNLOAD_WAIT_MS);

function recordingError(audio: HTMLAudioElement): DOMException {
  const code = audio.error?.code;
  return new DOMException(audio.error?.message || 'Recording could not be decoded',
    code === 1 ? 'AbortError' : code === 2 ? 'NetworkError' : 'EncodingError');
}

/** Decode the current cached clip during visible preparation, before the learner taps Play. */
export function prepareAudioElement(audio: HTMLAudioElement, src: string, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'));
  if (audio.src === src && audio.readyState >= 2 && !audio.error) return Promise.resolve();
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(deadline);
      audio.removeEventListener('canplay', ready);
      audio.removeEventListener('error', fail);
      signal?.removeEventListener('abort', abort);
      if (error) reject(error); else resolve();
    };
    const ready = () => { if (audio.src === src && audio.readyState >= 2 && !audio.error) finish(); };
    const fail = () => finish(recordingError(audio));
    const abort = () => finish(new DOMException('Aborted', 'AbortError'));
    const deadline = setTimeout(() => finish(new Error('Recording preparation timed out')), 2000);
    audio.addEventListener('canplay', ready);
    audio.addEventListener('error', fail);
    signal?.addEventListener('abort', abort, { once: true });
    try {
      audio.preload = 'auto';
      if (audio.src !== src || audio.error) { audio.src = src; audio.load?.(); }
      ready();
    } catch { fail(); }
    if (signal?.aborted) abort();
  });
}

interface AudioProgressWatch {
  markStarted: () => void;
  stop: () => void;
}

/** Give audio a bounded chance to start, then release the caller to fallback audio. */
function watchAudioProgress(
  audio: HTMLAudioElement,
  onTimeout: () => void,
  startTimeoutMs: number,
  stallTimeoutMs: number,
): AudioProgressWatch {
  let started = false;
  let waiting = false;
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let stalledAt = 0;

  const clearTimer = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  function markPlaying() {
    if (stopped) return;
    waiting = false;
    started = true;
    clearTimer();
  }
  function markStarted() {
    if (stopped) return;
    started = true;
    clearTimer();
    if (waiting) watchStall();
  }
  function markWaiting() {
    if (stopped) return;
    waiting = true;
    if (!started || timer !== null) return;
    watchStall();
  }
  /**
   * `stalled` only says the download paused: Safari fires it while buffered sound plays on, and `playing` doesn't
   * follow then. So the clip is given up only when it hasn't moved since.
   */
  function watchStall() {
    stalledAt = audio.currentTime;
    timer = setTimeout(() => {
      if (audio.currentTime === stalledAt) { timeout(); return; }
      timer = null;
      waiting = false;
    }, stallTimeoutMs);
  }
  function detach() {
    if (typeof audio.removeEventListener !== 'function') return;
    audio.removeEventListener('playing', markPlaying);
    audio.removeEventListener('waiting', markWaiting);
    audio.removeEventListener('stalled', markWaiting);
  }
  function stop() {
    stopped = true;
    clearTimer();
    detach();
  }
  function timeout() {
    if (stopped) return;
    stop();
    onTimeout();
  }

  if (typeof audio.addEventListener === 'function') {
    audio.addEventListener('playing', markPlaying);
    audio.addEventListener('waiting', markWaiting);
    audio.addEventListener('stalled', markWaiting);
  }
  timer = setTimeout(timeout, startTimeoutMs);
  return { markStarted, stop };
}

/** The phone stopped the sound itself (a call, unplugged headphones): the clip neither finished nor failed to load. */
export const interruptedError = () => new DOMException('Playback was interrupted', 'AbortError');

/** Calls back once when something other than the app pauses a clip. Stop watching before the app pauses it. */
function watchInterruption(audio: HTMLAudioElement, onInterrupted: () => void): () => void {
  let atEnd: ReturnType<typeof setTimeout> | undefined;
  const paused = () => {
    clearTimeout(atEnd);
    // Playing again: the event belongs to the clip before this one. A clip that reached its end pauses too.
    if (!audio.paused || audio.ended) return;
    // A browser can pause a hair before `ended`: give that a moment to come.
    if (audio.currentTime >= audio.duration - 0.1) { atEnd = setTimeout(interrupted, 500); return; }
    interrupted();
  };
  const interrupted = () => {
    if (!audio.paused || audio.ended) return;
    stop();
    // Some phones start the sound again after the call; by then no button would show it.
    try { audio.load?.(); } catch (err) { debugLogger.warn('Audio', 'Could not reset an interrupted clip', err); }
    interruptions.notify();
    onInterrupted();
  };
  const stop = () => { clearTimeout(atEnd); audio.removeEventListener?.('pause', paused); };
  audio.addEventListener?.('pause', paused);
  return stop;
}

function playbackTimeoutError(): Error {
  const error = new Error('Audio did not start in time');
  error.name = 'TimeoutError';
  return error;
}

/**
 * Runs `start` once the current frame is painted. iOS Safari loads and starts a clip synchronously, so starting it
 * inside a tap held the tap's visual response until the audio began. Hidden pages (no frames) start at once.
 */
export function afterPaint(start: () => void): void {
  if (typeof requestAnimationFrame !== 'function' || typeof document === 'undefined' || document.visibilityState !== 'visible') {
    start();
    return;
  }
  requestAnimationFrame(() => { setTimeout(start, 0); });
}

export function silenceAudio(audio: HTMLAudioElement): void {
  audio.onended = null;
  audio.onerror = null;
  audio.ontimeupdate = null;
  try {
    if (!audio.paused) audio.pause();
  } catch (err) {
    debugLogger.warn('Audio', 'Audio pause failed', err);
  }
}

export function playHtmlAudio(
  audio: HTMLAudioElement,
  src: string,
  playbackRate: number,
  onEnd: () => void,
  onError: (err?: unknown) => void,
  startTime = 0,
): () => void {
  let settled = false;
  let progressWatch: AudioProgressWatch | null = null;
  let metadataSeek: (() => void) | null = null;
  let stopInterruptionWatch: (() => void) | null = null;
  const cleanup = () => {
    if (settled) return;
    settled = true;
    progressWatch?.stop();
    stopInterruptionWatch?.();
    if (metadataSeek) audio.removeEventListener?.('loadedmetadata', metadataSeek);
    metadataSeek = null;
    audio.onended = null;
    audio.onerror = null;
  };
  const fail = (error?: unknown) => {
    if (settled) return;
    cleanup();
    onError(error);
  };

  try {
    // Preserve pitch across all browsers for natural Mandarin tone contour
    audio.preservesPitch = true;
    (audio as unknown as { mozPreservesPitch?: boolean }).mozPreservesPitch = true;
    (audio as unknown as { webkitPreservesPitch?: boolean }).webkitPreservesPitch = true;

    if (audio.src !== src && !audio.src.endsWith(src)) {
      audio.src = src;
    }
    const rate = Number.isFinite(playbackRate) && playbackRate > 0 ? playbackRate : 1;
    audio.defaultPlaybackRate = rate;
    audio.playbackRate = rate;
    startTime = Number.isFinite(startTime) ? Math.max(0, startTime) : 0;
    if (audio.readyState < 1 && startTime > 0) {
      metadataSeek = () => {
        metadataSeek = null;
        try { audio.currentTime = startTime; } catch (error) { fail(error); }
      };
      audio.addEventListener?.('loadedmetadata', metadataSeek, { once: true });
    }
    if (startTime > 0 && Math.abs(audio.currentTime - startTime) > 0.05) {
      try {
        audio.currentTime = startTime;
      } catch (err) {
        // Graceful degradation: seek before metadata loaded is tolerated
        debugLogger.warn('Audio', 'HTMLAudioElement seek to startTime failed', err);
      }
    } else if (startTime === 0 && Math.abs(audio.currentTime) > 0.05) {
      try {
        audio.currentTime = 0;
      } catch (err) {
        // Graceful degradation: seek to origin before metadata loaded is tolerated
        debugLogger.warn('Audio', 'HTMLAudioElement reset to 0 failed', err);
      }
    }
    audio.onended = () => {
      if (settled) return;
      cleanup();
      onEnd();
    };
    audio.onerror = () => fail(recordingError(audio));
    // Replacing src queues abort/emptied for the previous resource. Those
    // events are not failures of this play; actual cancellation rejects play().

    progressWatch = watchAudioProgress(audio, () => fail(playbackTimeoutError()), waitFor(src), waitFor(src));
    stopInterruptionWatch = watchInterruption(audio, () => fail(interruptedError()));

    const playPromise = audio.play();
    playPromise?.then(() => progressWatch?.markStarted()).catch((err: unknown) => {
      fail(err);
    });
  } catch (error) {
    fail(error);
  }

  return cleanup;
}

export function playRangeOnAudioElement(
  audio: HTMLAudioElement,
  src: string,
  startSec: number,
  endSec: number,
  options: PlayRangeOptions | undefined,
  onFinish: (ended?: boolean) => void,
  onRafHandle: (handle: number | null) => void,
): () => void {
  const start = Math.max(0, startSec);
  const end = Math.max(start + 0.05, endSec);
  const rate = options?.rate && Number.isFinite(options.rate) && options.rate > 0 ? options.rate : 1;
  const onTime = options?.onTime;

  let settled = false;
  let rafHandle: number | null = null;
  let progressWatch: AudioProgressWatch | null = null;
  let loadedMetadataListener: (() => void) | null = null;
  let stopInterruptionWatch: (() => void) | null = null;

  const cleanup = (ended = false) => {
    if (settled) return;
    settled = true;
    progressWatch?.stop();
    stopInterruptionWatch?.();
    if (loadedMetadataListener) {
      audio.removeEventListener?.('loadedmetadata', loadedMetadataListener);
      loadedMetadataListener = null;
    }
    audio.ontimeupdate = null;
    audio.onended = null;
    audio.onerror = null;
    if (rafHandle !== null) {
      try {
        if (typeof cancelAnimationFrame !== 'undefined') {
          cancelAnimationFrame(rafHandle);
        }
      } catch (err) {
        // Graceful degradation: RAF handle already cancelled or window unavailable
        debugLogger.warn('Audio', 'cancelAnimationFrame failed during audio cleanup', err);
      }
      rafHandle = null;
      onRafHandle(null);
    }
    onFinish(ended);
  };
  const fail = () => {
    if (settled) return;
    options?.onUnavailable?.();
    try { audio.pause(); } catch { /* playback is already unavailable */ }
    cleanup();
  };
  if (!Number.isFinite(startSec) || !Number.isFinite(endSec) || endSec <= start) {
    fail();
    return cleanup;
  }

  let lastReportedTime = -1;
  let lastReportedTimestamp = -Infinity;

  const reportTime = (time: number) => {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    // Keep exact range-end checks on every frame, but publish React time at most
    // ten times per second. A seek is reported immediately.
    if (Math.abs(time - lastReportedTime) >= 0.5 || (time !== lastReportedTime && now - lastReportedTimestamp >= 100)) {
      lastReportedTime = time;
      lastReportedTimestamp = now;
      onTime?.(time);
    }
  };

  try {
    // Only assign src if changing, to avoid dumping decoded audio buffer
    if (audio.src !== src && !audio.src.endsWith(src)) {
      audio.src = src;
    }
    if (typeof audio.addEventListener === 'function' && audio.readyState < 1) {
      loadedMetadataListener = () => {
        loadedMetadataListener = null;
        try {
          audio.currentTime = start;
        } catch (err) {
          // Graceful degradation: loadedmetadata seek failed
          debugLogger.warn('Audio', 'loadedmetadata currentTime assignment failed', err);
        }
      };
      audio.addEventListener('loadedmetadata', loadedMetadataListener, { once: true });
    }

    audio.preservesPitch = true;
    (audio as unknown as { mozPreservesPitch?: boolean }).mozPreservesPitch = true;
    (audio as unknown as { webkitPreservesPitch?: boolean }).webkitPreservesPitch = true;
    audio.defaultPlaybackRate = rate;
    audio.playbackRate = rate;

    if (Math.abs(audio.currentTime - start) > 0.04) {
      try {
        audio.currentTime = start;
      } catch (err) {
        // Graceful degradation: immediate seek failed, handled by loadedmetadata listener
        debugLogger.warn('Audio', 'Immediate currentTime assignment failed', err);
      }
    }

    audio.onerror = fail;
    audio.onended = () => cleanup(true);

    // Long official book tracks may have a slow first byte over CDN/mobile networks.
    progressWatch = watchAudioProgress(audio, () => {
      try {
        audio.pause();
        audio.src = '';
        audio.load?.();
      } catch (err) {
        debugLogger.warn('Audio', 'Could not cancel stalled range audio', err);
      }
      fail();
    }, 10_000, 10_000);
    // Stopped where it was, like a pause: the recording itself is fine.
    stopInterruptionWatch = watchInterruption(audio, () => cleanup());

    const raf = typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function'
      ? window.requestAnimationFrame.bind(window)
      : null;

    audio.ontimeupdate = () => {
      if (audio.seeking) return;
      if (!raf) reportTime(audio.currentTime);
      if (audio.currentTime >= end) {
        try {
          audio.pause();
        } catch (err) {
          // Graceful degradation: pause after range end
          debugLogger.warn('Audio', 'Pause at range end failed', err);
        }
        cleanup(true);
      }
    };

    const playPromise = audio.play();
    playPromise?.catch((err) => {
      if (err) fail();
    });

    playPromise?.then(() => {
      if (!settled) {
        progressWatch?.markStarted();
        if (raf) {
          const tick = () => {
            if (settled) return;
            rafHandle = null;
            onRafHandle(null);

            if (audio.seeking) {
              rafHandle = raf(tick);
              onRafHandle(rafHandle);
              return;
            }

            const time = audio.currentTime;
            reportTime(time);
            if (time >= end) {
              try {
                audio.pause();
              } catch (err) {
                // Graceful degradation: pause in RAF loop after range end
                debugLogger.warn('Audio', 'Pause at range end in RAF loop failed', err);
              }
              cleanup(true);
              return;
            }
            rafHandle = raf(tick);
            onRafHandle(rafHandle);
          };
          rafHandle = raf(tick);
          onRafHandle(rafHandle);
        }
      }
    }).catch(() => {});
  } catch {
    fail();
  }

  return cleanup;
}
