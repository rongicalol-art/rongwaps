import { useEffect, useId, useRef, useState } from 'react';
import { PracticeChoiceButton } from '../../features/practice';
import { ActionButton } from '../../lib/widgets';
import { cn } from '../../utils/cn';
import { SURVEY_NOTE_MAX, type SurveyQuestion } from '../../../shared/learnerSurvey';
import { surveyIcon } from './surveyArt';

interface SurveyQuestionViewProps {
  question: SurveyQuestion;
  picked: readonly string[];
  note: string;
  answered: boolean;
  onPick: (optionId: string) => void;
  onNote: (text: string) => void;
  onContinue: () => void;
}

/** A question the learner taps once moves on by itself; one with several answers, or one picked ahead, has Continue. */
export const surveyNeedsContinue = (question: SurveyQuestion) => Boolean(question.max || question.known);

function Choice({ icon, label, tile, quiet, wide, ...button }: { icon: string; label: string; tile?: boolean; quiet?: boolean; wide?: boolean; selected: boolean; onClick: () => void; 'aria-pressed'?: boolean; 'aria-expanded'?: boolean }) {
  const { selected, ...rest } = button;
  return (
    <PracticeChoiceButton
      {...rest}
      compact={tile}
      state={selected ? 'selected' : 'idle'}
      idleClassName={quiet ? 'bg-ui-canvas text-ui-muted-strong' : undefined}
      className={cn('h-full', wide && 'col-span-2')}
    >
      <span className={cn('flex items-center', tile
        ? wide ? 'min-h-5 justify-center gap-3 text-base font-extrabold' : 'min-h-12 flex-col justify-center gap-1 text-balance text-[15px] font-extrabold tall:min-h-17 tall:gap-1.5 tall:text-base'
        : 'min-h-6 gap-4 text-[17px] font-extrabold tall:text-lg')}>
        <img src={surveyIcon(icon)} alt="" draggable={false} className={cn('shrink-0 transition-[filter] duration-200 motion-reduce:transition-none', tile ? 'size-8 tall:size-9.5' : '-my-1.5 size-9.5', quiet && !selected && 'opacity-60 grayscale')} />
        {label}
      </span>
    </PracticeChoiceButton>
  );
}

export function SurveyQuestionView({ question, picked, note, answered, onPick, onNote, onContinue }: SurveyQuestionViewProps) {
  const titleId = useId();
  const title = useRef<HTMLHeadingElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const [writing, setWriting] = useState(Boolean(note));
  // Screen readers and the keyboard start at the new question.
  useEffect(() => { title.current?.focus({ preventScroll: true }); }, []);
  const count = question.options.length + (question.write ? 1 : 0);
  // Typed words count as an answer, so the box closes only when it is empty.
  const toggleWriting = () => {
    if (writing && !note.trim()) { setWriting(false); return; }
    setWriting(true);
    requestAnimationFrame(() => { field.current?.focus({ preventScroll: true }); field.current?.scrollIntoView({ block: 'nearest' }); });
  };
  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-6 pb-4 pt-1 tall:pb-7">
        <div className="mx-auto my-auto w-full max-w-148">
          <h1 id={titleId} ref={title} tabIndex={-1} className="text-balance text-center text-[22px] font-black leading-tight text-ui-ink-strong outline-none tall:text-[25px]">{question.text}</h1>
          {question.hint && <p className="mt-1.5 text-balance text-center text-base font-bold text-ui-muted-strong">{question.hint}</p>}
          <div role="group" aria-labelledby={titleId} className={cn('mt-3.5 grid gap-2 tall:mt-6.5 tall:gap-2.5', question.tiles && 'grid-cols-2')}>
            {question.options.map((option, index) => (
              <Choice
                key={option.id}
                icon={option.icon}
                label={option.label}
                quiet={option.quiet}
                tile={question.tiles}
                wide={question.tiles && count % 2 === 1 && index === count - 1}
                selected={picked.includes(option.id)}
                aria-pressed={picked.includes(option.id)}
                onClick={() => onPick(option.id)}
              />
            ))}
            {question.write && <Choice icon="notepad" label="Write my own" tile={question.tiles} wide={question.tiles && count % 2 === 1} selected={writing} aria-expanded={writing} onClick={toggleWriting} />}
          </div>
          {writing && (
            <textarea
              ref={field}
              rows={3}
              maxLength={SURVEY_NOTE_MAX}
              value={note}
              onChange={(event) => onNote(event.target.value)}
              aria-label={question.text}
              placeholder="A few words is enough"
              className="mt-3 block w-full resize-none rounded-control border-2 border-ui-border bg-ui-surface p-4 text-[17px] font-bold leading-normal text-ui-ink outline-none placeholder:text-ui-muted-strong focus:border-brand-primary"
            />
          )}
        </div>
      </div>
      {surveyNeedsContinue(question) && (
        <div className={cn('mx-auto w-full max-w-117 shrink-0 px-6 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2 tall:pb-[max(1.5rem,env(safe-area-inset-bottom))]', !answered && 'invisible')}>
          <ActionButton size="lg" fullWidth onClick={onContinue}>Continue</ActionButton>
        </div>
      )}
    </>
  );
}
