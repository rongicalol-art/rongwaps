import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { audioService } from '../../services/audioService';
import { playbackWaiting } from '../../services/audio/playbackWaiting';
import { getPronunciationAudioIndex } from '../../services/pronunciationAudio';
import { wordOf } from './data/card';
import type { Clip } from './data/types';

/** Recordings of the pronunciation pack that say another sound than their name (measured, see the content test). */
export const WRONG_RECORDINGS: ReadonlySet<string> = new Set(['e1', 'e2', 'e3', 'e4', 'lu1', 'lu2', 'lu3', 'lu4', 'nu2', 'nu3', 'nu4', 'luan2', 'luan3']);

const BETWEEN_CLIPS_MS = 350;

/** The file of a clip: a course word, a syllable of the pronunciation pack, or a file named outright. */
export async function clipFile(clip: Clip): Promise<string | undefined> {
  if (typeof clip !== 'string') return clip.file;
  const word = wordOf(clip);
  if (word) return word.audio;
  if (clip.endsWith('.mp3')) return clip;
  return WRONG_RECORDINGS.has(clip) ? undefined : (await getPronunciationAudioIndex()).get(clip);
}

interface PlayOptions {
  rate?: number;
  /** The rest between two recordings. */
  gapMs?: number;
  /** The recording at `index` is heard from now on: what moves with the sound starts here, however slow the network was. */
  onStart?: (index: number) => void;
  onEnd?: () => void;
}

/** Plays recordings one after the other. A new call, or leaving the screen, ends the one before. */
export function useClips() {
  const [token] = useState(() => Symbol('start-here'));
  const run = useRef(0);
  const state = useSyncExternalStore(playbackWaiting.subscribe, playbackWaiting.snapshot, playbackWaiting.snapshot);

  const stop = useCallback(() => {
    run.current += 1;
    audioService.pause();
  }, []);

  const play = useCallback((clips: readonly Clip[], { rate = 1, gapMs = BETWEEN_CLIPS_MS, onStart, onEnd }: PlayOptions = {}) => {
    stop();
    const mine = run.current;
    const isMine = () => run.current === mine;
    void (async () => {
      for (const [index, clip] of clips.entries()) {
        const file = await clipFile(clip).catch(() => undefined);
        if (!isMine()) return;
        if (!file) continue;
        if (index > 0) await new Promise((resolve) => { setTimeout(resolve, gapMs); });
        if (!isMine()) return;
        let started = false;
        const unsubscribe = playbackWaiting.subscribe(() => {
          const now = playbackWaiting.snapshot();
          if (started || now.phase !== 'playing' || now.owner?.token !== token || !isMine()) return;
          started = true;
          onStart?.(index);
        });
        playbackWaiting.claimNext({ token, key: '' });
        await (typeof clip === 'string'
          ? audioService.play(file, rate, undefined, 'zh-TW', 0, { fallback: 'none' })
          : audioService.playRange(file, clip.start, clip.end, { rate, cacheOnComplete: false }));
        unsubscribe();
        if (!isMine()) return;
      }
      onEnd?.();
    })();
  }, [stop, token]);

  useEffect(() => stop, [stop]);

  const status = state.owner?.token === token && (state.phase === 'loading' || state.phase === 'playing') ? state.phase : null;
  return useMemo(() => ({ play, stop, status }), [play, status, stop]);
}

/** Has a lesson's short recordings ready before they are needed. */
export function usePreloadedClips(clips: readonly Clip[]): void {
  useEffect(() => {
    const controller = new AbortController();
    void Promise.all(clips.filter((clip) => typeof clip === 'string').map(clipFile))
      .then((files) => (controller.signal.aborted ? undefined : audioService.preload([...new Set(files)], controller.signal)))
      .catch(() => { /* Each clip still loads when it is played. */ });
    return () => controller.abort();
  }, [clips]);
}
