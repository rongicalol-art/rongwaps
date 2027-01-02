import type { LessonChoice, SyncCheckpoint } from '../../store/slices/syncSlice';
import type { LessonPartSelectionMap } from '../../types/models';
import { getSelectedLessonIds, lessonsToPartSelection } from '../lesson/lessonPartSelection';

/**
 * Owner of "which lessons is this account studying" across devices.
 *
 * The account stores the book and lesson numbers, never the parts, so its copy is applied only when another device
 * really chose something else since this one last knew it (`base`). Otherwise every start of the app would put this
 * device back on Part 1. A choice that arrives while a practice is open waits until it closes, and this device keeps
 * saving that newer choice meanwhile instead of its own older one.
 */

interface LocalChoice {
  activeBookId: number;
  selectedLessonParts: LessonPartSelectionMap;
}

export interface LessonChoicePull {
  isAccountSwitch: boolean;
  /** `'unknown'`: this device synced the account before its choice was remembered, so its own stands. Undefined: new to the account. */
  base?: LessonChoice | 'unknown';
  isPractising?: boolean;
}

type KnownChoice = Pick<SyncCheckpoint, 'lessonChoice' | 'waitingLessonChoice'>;

/** The lesson choice in a settings object (or an untrusted stored one); undefined when it holds none. */
export function lessonChoiceOf(value: unknown): LessonChoice | undefined {
  const { activeBookId, selectedLessons } = (value ?? {}) as Record<string, unknown>;
  return typeof activeBookId === 'number' && Array.isArray(selectedLessons) && selectedLessons.every((id) => typeof id === 'number')
    ? { activeBookId, selectedLessons }
    : undefined;
}

const choiceHere = (local: LocalChoice): LessonChoice => ({
  activeBookId: local.activeBookId,
  selectedLessons: getSelectedLessonIds(local.selectedLessonParts, local.activeBookId),
});
const isSame = (a: LessonChoice, b: LessonChoice) => a.activeBookId === b.activeBookId
  && [...a.selectedLessons].sort((x, y) => x - y).join() === [...b.selectedLessons].sort((x, y) => x - y).join();

/** The choice from the account waits only when this device hasn't chosen anything itself since. */
function mustWait(theirs: LessonChoice, local: LocalChoice, { isAccountSwitch, base, isPractising }: LessonChoicePull): boolean {
  const mine = choiceHere(local);
  return !isAccountSwitch && Boolean(isPractising) && base !== 'unknown' && !isSame(theirs, mine) && (!base || isSame(base, mine));
}

/** Another device's lessons on this one: other books keep theirs, and a lesson studied here too keeps its parts. */
function applyChoice(choice: LessonChoice, local: LocalChoice): Partial<LocalChoice> {
  const { activeBookId, selectedLessons } = choice;
  const chosen = lessonsToPartSelection(activeBookId, selectedLessons);
  const kept = Object.entries(local.selectedLessonParts).filter(([key]) => !key.startsWith(`${activeBookId}:`) || key in chosen);
  return {
    ...(activeBookId !== local.activeBookId ? { activeBookId } : {}),
    selectedLessonParts: { ...chosen, ...Object.fromEntries(kept) },
  };
}

/** What a pull changes in the lessons studied here. */
export function pullLessonChoice(metadata: Record<string, unknown>, local: LocalChoice, pull: LessonChoicePull): Partial<LocalChoice> {
  if (pull.isAccountSwitch) {
    // Another account's parts must not show: only its own lessons, or a fresh account's Book 1 with none.
    const activeBookId = typeof metadata.activeBookId === 'number' ? metadata.activeBookId : 1;
    const selectedLessons = lessonChoiceOf({ ...metadata, activeBookId })?.selectedLessons ?? [];
    const otherBooks = Object.fromEntries(Object.entries(local.selectedLessonParts).filter(([key]) => !key.startsWith(`${activeBookId}:`)));
    return applyChoice({ activeBookId, selectedLessons }, { ...local, selectedLessonParts: otherBooks });
  }
  if (pull.isPractising || pull.base === 'unknown') return {};
  const theirs = lessonChoiceOf({ activeBookId: local.activeBookId, ...metadata });
  if (theirs) return pull.base && isSame(pull.base, theirs) ? {} : applyChoice(theirs, local);
  // An old profile can name a book without its lessons.
  return typeof metadata.activeBookId === 'number' && metadata.activeBookId !== local.activeBookId ? { activeBookId: metadata.activeBookId } : {};
}

/** What the sync checkpoint remembers of the choice after that pull; nothing when the account holds none. */
export function knownAfterPull(metadata: Record<string, unknown>, local: LocalChoice, pull: LessonChoicePull): KnownChoice {
  const theirs = lessonChoiceOf(metadata);
  if (!theirs) return {};
  return mustWait(theirs, local, pull)
    ? { lessonChoice: choiceHere(local), waitingLessonChoice: theirs }
    : { lessonChoice: theirs, waitingLessonChoice: undefined };
}

/** The choice to save: another device's while it waits here, unless the learner chose again on this device. */
export function lessonChoiceToSave(local: LocalChoice, known: KnownChoice | null): LessonChoice {
  const mine = choiceHere(local);
  const base = lessonChoiceOf(known?.lessonChoice);
  return (base && isSame(base, mine) && lessonChoiceOf(known?.waitingLessonChoice)) || mine;
}

/** What the checkpoint remembers once `saved` is on the server. */
export function knownAfterSave(saved: LessonChoice, known: KnownChoice): KnownChoice {
  const waiting = lessonChoiceOf(known.waitingLessonChoice);
  return waiting && isSame(waiting, saved) ? {} : { lessonChoice: saved, waitingLessonChoice: undefined };
}

/** The practice closed: a waiting choice is applied now, or dropped when the learner chose again here. Null when none waits. */
export function releaseWaitingChoice(local: LocalChoice, known: KnownChoice | null): { patch: Partial<LocalChoice>; known: KnownChoice } | null {
  const waiting = lessonChoiceOf(known?.waitingLessonChoice);
  if (!waiting) return null;
  return isSame(lessonChoiceToSave(local, known), waiting)
    ? { patch: applyChoice(waiting, local), known: { lessonChoice: waiting, waitingLessonChoice: undefined } }
    : { patch: {}, known: { waitingLessonChoice: undefined } };
}
