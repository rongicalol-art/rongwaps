import data from './learnerSurvey.json';

/**
 * The learner survey: its questions (learnerSurvey.json, also read by the owner's report) and the rules for answering
 * them. Answers are stored by question and option id, so wording can change but an id in use keeps its meaning.
 * A new survey gets a new id, and a row in private.surveys (a migration) before the app asks it.
 */
export interface SurveyOption {
  id: string;
  label: string;
  /** File name in src/assets/icons/survey or, when it isn't there, icons/flat. */
  icon: string;
  /** Can't be combined with the others ("Nothing …"). */
  alone?: boolean;
  /** Drawn gray: the answer for people the question doesn't fit. Never for an answer that grades the app or its price. */
  quiet?: boolean;
}

export interface SurveyQuestion {
  id: string;
  text: string;
  hint?: string;
  options: SurveyOption[];
  /** How many answers may be picked; without it, one. */
  max?: number;
  /** Two columns of square choices. */
  tiles?: boolean;
  /** The app picks this one ahead (a fact it knows). Opinions are never picked ahead. */
  known?: boolean;
  /** Offers "Write my own". */
  write?: boolean;
  /** Asked only when the learner wrote something. */
  needsWords?: boolean;
}

export const SURVEY_ID: string = data.id;
export const SURVEY_QUESTIONS: readonly SurveyQuestion[] = data.questions;
export const SURVEY_NOTE_MAX = 1000;

/** What a learner has answered so far, kept on the device so closing the app midway loses nothing. */
export interface SurveyDraft {
  /** The question on screen. */
  at: string;
  answers: Record<string, string[]>;
  /** Text typed under "Write my own", by question. */
  notes: Record<string, string>;
}

export interface SurveyPayload {
  answers: Record<string, string[]>;
  notes: Record<string, string>;
  /** Whether the notes may be shown to the makers of the book; null without notes. */
  mayQuote: boolean | null;
}

export const newSurveyDraft = (bookId: number): SurveyDraft =>
  ({ at: SURVEY_QUESTIONS[0].id, answers: { book: [`book-${Math.min(4, Math.max(1, Math.round(bookId) || 1))}`] }, notes: {} });

const written = (draft: SurveyDraft, id: string) => (draft.notes[id] ?? '').trim();

/** The questions this learner gets: the last one only when they wrote something. */
export function surveySteps(draft: SurveyDraft): SurveyQuestion[] {
  const wrote = SURVEY_QUESTIONS.some((question) => question.write && written(draft, question.id));
  return SURVEY_QUESTIONS.filter((question) => !question.needsWords || wrote);
}

export const surveyAnswered = (draft: SurveyDraft, question: SurveyQuestion): boolean =>
  Boolean(draft.answers[question.id]?.length || (question.write && written(draft, question.id)));

/** The picks after a tap: one answer replaces the last; in a multiple choice "Nothing …" and the rest clear each other. */
export function pickSurveyOption(question: SurveyQuestion, picked: readonly string[], id: string): string[] {
  if (!question.max) return [id];
  if (picked.includes(id)) return picked.filter((other) => other !== id);
  const alone = new Set(question.options.filter((option) => option.alone).map((option) => option.id));
  if (alone.has(id)) return [id];
  const rest = picked.filter((other) => !alone.has(other));
  return rest.length < question.max ? [...rest, id] : rest;
}

/** What is sent. The permission question travels as `mayQuote`, not as an answer. */
export function surveyPayload(draft: SurveyDraft): SurveyPayload {
  const steps = surveySteps(draft);
  const notes = Object.fromEntries(steps.filter((q) => q.write && written(draft, q.id)).map((q) => [q.id, written(draft, q.id).slice(0, SURVEY_NOTE_MAX)]));
  return {
    answers: Object.fromEntries(steps.filter((q) => !q.needsWords && draft.answers[q.id]?.length).map((q) => [q.id, draft.answers[q.id]])),
    notes,
    mayQuote: Object.keys(notes).length ? draft.answers.quote?.[0] === 'yes' : null,
  };
}

/** A saved draft, or null when it isn't one or belongs to questions that have changed since. */
export function readSurveyDraft(saved: unknown): SurveyDraft | null {
  if (!saved || typeof saved !== 'object') return null;
  const { at, answers, notes } = saved as Partial<Record<keyof SurveyDraft, unknown>>;
  const question = (id: unknown) => SURVEY_QUESTIONS.find((candidate) => candidate.id === id);
  if (!question(at) || !answers || typeof answers !== 'object' || !notes || typeof notes !== 'object') return null;
  const fits = Object.entries(answers).every(([id, picked]) => Array.isArray(picked)
    && picked.every((option) => question(id)?.options.some((candidate) => candidate.id === option)));
  if (!fits || !Object.values(notes).every((note) => typeof note === 'string')) return null;
  return saved as SurveyDraft;
}
