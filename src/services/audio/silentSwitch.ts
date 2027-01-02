import { isIosDevice } from '../../utils/browser/pwaInstall';

/**
 * iPhone and iPad play Web Audio as "ambient" sound: the side switch (or Action button) set to silent mutes it,
 * while a recording played by an <audio> element stays audible. Short word clips use Web Audio, so a learner with
 * a silenced phone heard a word on the first tap (streamed) and nothing on the next ones (decoded).
 * Declaring "playback" makes both sound the same: https://bugs.webkit.org/show_bug.cgi?id=237322
 */
type AudioSessionHost = Navigator & { audioSession?: { type: string } };

const session = () => (typeof navigator === 'undefined' ? undefined : (navigator as AudioSessionHost).audioSession);

/** iOS before the audio session API: only an <audio> element is heard with the phone on silent. */
export const webAudioFollowsSilentSwitch = (): boolean => !session() && isIosDevice();

/**
 * Held only from a clip until Web Audio rests, never on a plain tap: "playback" pauses other apps' music, as an
 * <audio> recording already does.
 */
export function soundThroughSilentSwitch(on: boolean): void {
  const current = session();
  const type = on ? 'playback' : 'auto';
  try { if (current && current.type !== type) current.type = type; }
  catch { /* The clip still plays when the phone isn't on silent. */ }
}
