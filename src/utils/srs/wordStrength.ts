import { State } from 'ts-fsrs';
import { validFsrsState, type SRSData } from './srsEngine';
import type { ReviewEvent } from './reviewEvents';

/**
 * How well the learner knows a word, from what is already stored: its FSRS state and its recent answers.
 * The Mixed quiz uses it to lean a word's question toward recognition (weak) or recall (strong).
 * - weak: new, still learning, just lapsed, or missed often
 * - growing: in review but not yet mature
 * - strong: mature (stability of 3+ weeks, Anki's "mature" line) and recently answered right outside writing
 */
export type WordStrength = 'weak' | 'growing' | 'strong';

/** Anki's mature line: a word that holds for three weeks. */
export const MATURE_STABILITY_DAYS = 21;
/** Answers looked at for the "keeps missing it" check. */
const RECENT_ANSWERS = 5;

type Answer = Pick<ReviewEvent, 'quality' | 'source'>;

/**
 * `answers` are this word's recent answers, oldest first. Writing answers are left out of the "recent" checks:
 * tracing with the outline used to record Easy, so writing alone can't vouch for a word. A miss in a quiz on a
 * word that wasn't due never reaches the scheduler, so the answers catch what `lapses` can't.
 */
export function wordStrength(srs: SRSData | undefined, answers: readonly Answer[] = []): WordStrength {
  const recent = answers.filter((answer) => answer.source !== 'writing').slice(-RECENT_ANSWERS);
  const last = recent[recent.length - 1];
  if (last && last.quality < 3) return 'weak';
  if (!srs) return 'weak';

  let reviewing: boolean;
  let stability: number;
  let lapses = 0;
  if (validFsrsState(srs.fsrs)) {
    reviewing = srs.fsrs.state === State.Review;
    stability = srs.fsrs.stability;
    lapses = srs.fsrs.lapses;
  } else {
    // Pre-FSRS record: its interval (days once out of learning) is the closest thing to stability.
    reviewing = srs.learningStep === undefined && srs.repetition > 0;
    stability = srs.interval;
  }
  if (!reviewing || lapses >= 3) return 'weak';

  const misses = recent.filter((answer) => answer.quality < 3).length;
  const mature = lapses <= 1 && stability / (1 + lapses) >= MATURE_STABILITY_DAYS;
  return mature && last && misses <= 1 ? 'strong' : 'growing';
}

/** Each word's strength for a set of ids, reading the answer log once. */
export function wordStrengths(
  ids: Iterable<string>,
  srsData: Readonly<Record<string, SRSData>>,
  events: readonly Pick<ReviewEvent, 'cardId' | 'quality' | 'source'>[],
): Record<string, WordStrength> {
  const answers = new Map<string, Answer[]>();
  for (const id of ids) answers.set(id, []);
  for (const event of events) answers.get(event.cardId)?.push(event);
  const out: Record<string, WordStrength> = {};
  for (const [id, list] of answers) out[id] = wordStrength(srsData[id], list);
  return out;
}

/** What a quiz round keeps of its words' strengths (null: the round plans without strength). */
export interface SavedRoundStrength {
  strength?: Record<string, WordStrength> | null;
  /** Whose progress the strengths came from (null: signed out). */
  owner?: string | null;
}

const STRENGTHS: ReadonlySet<unknown> = new Set<WordStrength>(['weak', 'growing', 'strong']);

/**
 * A round's strengths: a word's is read once, then kept, so answers during the round never re-plan it on a reload.
 * `next` is what to save when it changed. Another learner's saved strengths and unknown values are dropped. When
 * progress isn't on the device yet (`ready` false), the round is marked to plan without strength for its whole life.
 */
export function roundStrengths(
  saved: SavedRoundStrength,
  ids: readonly string[],
  learner: {
    owner: string | null;
    ready: boolean;
    srsData: Readonly<Record<string, SRSData>>;
    events: readonly Pick<ReviewEvent, 'cardId' | 'quality' | 'source'>[];
  },
): { strength: Record<string, WordStrength> | undefined; next?: Required<SavedRoundStrength> } {
  const own = saved.owner === learner.owner ? saved.strength : undefined;
  if (own === null) return { strength: undefined };
  const kept: Record<string, WordStrength> = {};
  for (const [id, value] of Object.entries(own ?? {})) if (STRENGTHS.has(value)) kept[id] = value;
  const missing = ids.filter((id) => !kept[id]);
  if (own && !missing.length) return { strength: kept };
  const strength = learner.ready ? { ...kept, ...wordStrengths(missing, learner.srsData, learner.events) } : null;
  return { strength: strength ?? undefined, next: { owner: learner.owner, strength } };
}
