import { getSupabase } from './supabaseClient';
import type { SurveyPayload } from '../../shared/learnerSurvey';

/** Whether the server wants this learner asked: open, not answered yet, 3 or more study days. */
export async function isSurveyDue(survey: string): Promise<boolean> {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc('survey_due', { p_survey: survey });
  if (error) throw error;
  return data === true;
}

/** Saves a finished survey, apart from the account. Safe to repeat: the server keeps a learner's first send only. */
export async function submitSurvey(survey: string, { answers, notes, mayQuote }: SurveyPayload): Promise<void> {
  const supabase = await getSupabase();
  const { error } = await supabase.rpc('submit_survey', { p_survey: survey, p_answers: answers, p_notes: notes, p_may_quote: mayQuote });
  if (error) throw error;
}
