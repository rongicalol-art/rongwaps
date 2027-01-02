import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ActionButton, ScreenHeader, WorkspaceWindow } from '../../lib/widgets';
import { useModalFocus } from '../../hooks/useModalFocus';
import { SURVEY_QUESTIONS, pickSurveyOption, surveyAnswered, surveyPayload, surveySteps, type SurveyDraft, type SurveyPayload } from '../../../shared/learnerSurvey';
import { SurveyPicture } from './SurveyPicture';
import { SurveyQuestionView, surveyNeedsContinue } from './SurveyQuestionView';

/** A picked answer shows for this long before the next question. */
const NEXT_MS = 340;

interface SurveyWindowProps {
  draft: SurveyDraft;
  onChange: (draft: SurveyDraft) => void;
  /** "Later today", when it is still offered. */
  onLater?: () => void;
  onFinish: (payload: SurveyPayload) => void;
  onClose: () => void;
}

/**
 * The learner survey: hello, one question at a time, thank you. Every question needs an answer and there is no close
 * button (owner decision, 2026-12-22), so it covers the sidebar too; the only ways out are the end and "Later today".
 */
export function SurveyWindow({ draft, onChange, onLater, onFinish, onClose }: SurveyWindowProps) {
  const ref = useRef<HTMLDivElement>(null);
  const focus = useModalFocus({ containerRef: ref, initialFocusRef: ref, isActive: true });
  const reduceMotion = useReducedMotion();
  // Reopened midway: straight back to the question they were on.
  const [stage, setStage] = useState<'hello' | 'questions' | 'thanks'>(() => (draft.at === SURVEY_QUESTIONS[0].id ? 'hello' : 'questions'));
  const [direction, setDirection] = useState(1);
  const next = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(next.current), []);

  const steps = surveySteps(draft);
  const position = Math.max(0, steps.findIndex((question) => question.id === draft.at));
  const question = steps[position];

  const go = (from: SurveyDraft, by: 1 | -1) => {
    const list = surveySteps(from);
    const target = list[list.findIndex((candidate) => candidate.id === from.at) + by];
    setDirection(by);
    if (target) onChange({ ...from, at: target.id });
    else if (by > 0) { onFinish(surveyPayload(from)); setStage('thanks'); }
  };

  const pick = (optionId: string) => {
    if (next.current !== undefined) return; // Already moving on.
    const answers = { ...draft.answers, [question.id]: pickSurveyOption(question, draft.answers[question.id] ?? [], optionId) };
    const picked = { ...draft, answers };
    onChange(picked);
    if (!surveyNeedsContinue(question)) next.current = window.setTimeout(() => { next.current = undefined; go(picked, 1); }, NEXT_MS);
  };

  const back = () => {
    window.clearTimeout(next.current);
    next.current = undefined;
    go(draft, -1);
  };

  return (
    <WorkspaceWindow
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label="Survey"
      tabIndex={-1}
      onKeyDown={focus.onKeyDown}
      // Over the sidebar and any notice: nothing else can be opened until it is done.
      style={{ paddingLeft: 0, zIndex: 'var(--z-index-auth)' }}
    >
      {stage === 'hello' && (
        <SurveyPicture
          key="hello"
          title="Hi, I need your help"
          note="About 2 minutes. No names are saved."
          action={<>
            <ActionButton size="lg" fullWidth onClick={() => setStage('questions')}>Start</ActionButton>
            {onLater && <button type="button" onClick={onLater} className="focus-ring mx-auto mt-1.5 block min-h-11 rounded-sm px-4 text-base font-bold text-ui-muted-strong">Later today</button>}
          </>}
        >
          I’m Ron, and I make this app. Please answer my short survey, so I can make it better and show the people who made your book how you use it.
        </SurveyPicture>
      )}
      {stage === 'questions' && (
        <div className="absolute inset-0 flex flex-col overflow-hidden">
          <div className="mx-auto w-full max-w-160 shrink-0">
            <ScreenHeader variant="window" social={false} progress={Math.max(9, (position / steps.length) * 100)} onBack={position > 0 ? back : undefined} />
          </div>
          <motion.div
            key={question.id}
            initial={reduceMotion ? false : { opacity: 0, x: 28 * direction }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
            className="flex min-h-0 flex-1 flex-col"
          >
            <SurveyQuestionView
              question={question}
              picked={draft.answers[question.id] ?? []}
              note={draft.notes[question.id] ?? ''}
              answered={surveyAnswered(draft, question)}
              onPick={pick}
              onNote={(text) => onChange({ ...draft, notes: { ...draft.notes, [question.id]: text } })}
              onContinue={() => go(draft, 1)}
            />
          </motion.div>
        </div>
      )}
      {stage === 'thanks' && (
        <SurveyPicture key="thanks" title="Thank you!" action={<ActionButton size="lg" fullWidth onClick={onClose}>Start studying</ActionButton>}>
          I read every answer.
        </SurveyPicture>
      )}
    </WorkspaceWindow>
  );
}
