import { useEffect, useRef } from 'react';
import type { MouthSoundId } from '../data/types';
import { Mouth, type MouthHandle } from '../mouth/Mouth';
import { MOUTH_SOUNDS } from '../mouth/mouthSounds';

/** The mouth, seen from the side and from the front. It gets ready with the line and moves with the recording. */
export function MouthFigure({ sound, heard, rate }: { sound: MouthSoundId; heard: number; rate: number }) {
  const mouth = useRef<MouthHandle>(null);
  useEffect(() => { mouth.current?.ready(sound); }, [sound]);
  useEffect(() => { if (heard) mouth.current?.say(sound, rate); }, [heard, rate, sound]);
  return <Mouth ref={mouth} focus={MOUTH_SOUNDS[sound].focus} className="sh-mouth" />;
}
