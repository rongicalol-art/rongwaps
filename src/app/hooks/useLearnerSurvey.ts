import { useCallback, useEffect, useRef, useState } from 'react';
import { SURVEY_ID, newSurveyDraft, type SurveyDraft, type SurveyPayload } from '../../../shared/learnerSurvey';
import { isSurveyDue, submitSurvey } from '../../services/surveyService';
import { useAppStore } from '../../store/useAppStore';
import { debugLogger } from '../../utils/debug/debugLogger';
import { readSurveyRecord, surveyMayAsk, writeSurveyRecord, type SurveyRecord } from '../../utils/survey/surveyRecord';

/** Coming back to an app that stayed open counts as opening it, but the server is asked at most this often. */
const RECHECK_MS = 30 * 60 * 1000;
/** Local development never asks or sends; `?survey` shows the survey without saving anything. */
const PREVIEW = import.meta.env.DEV && window.location.search.includes('survey');

/**
 * When to show the learner survey, and what happens to the answers. It opens only over the plain Learn screen
 * (`isHome`), never over something the learner is doing. Offline or on any error it simply doesn't open, and
 * finished answers wait on the device until they arrive, so a bad connection never locks anyone out.
 */
export function useLearnerSurvey(isHome: boolean, prepare: () => Promise<unknown>) {
  const userId = useAppStore((state) => state.currentUser?.id) ?? (PREVIEW ? 'preview' : null);
  const [due, setDue] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [draft, setDraft] = useState<SurveyDraft | null>(null);
  const checkedAt = useRef(0);

  const save = useCallback((change: Partial<SurveyRecord>) => {
    if (userId && !PREVIEW) writeSurveyRecord(SURVEY_ID, userId, { ...readSurveyRecord(SURVEY_ID, userId), ...change });
  }, [userId]);

  const send = useCallback(async (payload: SurveyPayload) => {
    if (PREVIEW) return;
    try {
      await submitSurvey(SURVEY_ID, payload);
      save({ unsent: undefined });
    } catch (error) {
      debugLogger.warn('Supabase', 'Survey answers wait on this device', error);
    }
  }, [save]);

  useEffect(() => {
    if (!userId || (import.meta.env.DEV && !PREVIEW)) return;
    let live = true;
    checkedAt.current = 0;
    setDue(false);
    setIsOpen(false);
    const check = async () => {
      if (document.visibilityState !== 'visible' || navigator.onLine === false) return;
      const record = PREVIEW ? {} : readSurveyRecord(SURVEY_ID, userId);
      if (record.unsent) void send(record.unsent);
      if (!surveyMayAsk(record, Date.now()) || Date.now() - checkedAt.current < RECHECK_MS) return;
      checkedAt.current = Date.now();
      try {
        if (!PREVIEW && !await isSurveyDue(SURVEY_ID)) return;
        await prepare();
        if (!live) return;
        setDraft(readSurveyRecord(SURVEY_ID, userId).draft ?? newSurveyDraft(useAppStore.getState().activeBookId));
        setDue(true);
      } catch {
        checkedAt.current = 0; // Not asked: the next return to the app tries again.
      }
    };
    const onReturn = () => void check();
    onReturn();
    document.addEventListener('visibilitychange', onReturn);
    window.addEventListener('online', onReturn);
    return () => {
      live = false;
      document.removeEventListener('visibilitychange', onReturn);
      window.removeEventListener('online', onReturn);
    };
  }, [userId, prepare, send]);

  useEffect(() => { if (due && isHome) setIsOpen(true); }, [due, isHome]);

  const close = useCallback(() => { setDue(false); setIsOpen(false); }, []);

  return {
    isOpen,
    draft,
    canWait: isOpen && Boolean(userId) && readSurveyRecord(SURVEY_ID, userId ?? '').later === undefined,
    onChange: useCallback((next: SurveyDraft) => { setDraft(next); save({ draft: next }); }, [save]),
    onLater: useCallback(() => { save({ later: Date.now() }); close(); }, [save, close]),
    /** The last answer is in: from here on the learner is done, whatever happens to the send. */
    onFinish: useCallback((payload: SurveyPayload) => { save({ draft: null, done: true, unsent: payload }); void send(payload); }, [save, send]),
    onClose: close,
  };
}
