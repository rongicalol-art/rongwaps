import { useId, useRef, useState, type FormEvent } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ActionButton, Drawer, Reading, useReadingsInText, useReadingStyle } from '../../lib/widgets';
import { PracticeChoiceButton } from '../../features/practice';
import { useChineseLang } from '../../hooks/useChineseLang';
import { useNumberKeySelection } from '../../hooks/useNumberKeySelection';
import { useAppStore } from '../../store/useAppStore';
import type { WordReportTarget } from '../../store/slices/uiSlice';
import { useFeedbackSend } from './useFeedbackSend';
import { SOMETHING_ELSE, wordReportMessage, wordReportReasons } from './wordReport';

/** "Report this word" from a flashcard or a quiz answer: pick a reason like a quiz choice, add a note if you like, Send. */
export function WordReportDrawer() {
  const target = useAppStore((state) => state.reportWordTarget);
  const setTarget = useAppStore((state) => state.setReportWordTarget);
  // The last word stays on screen while the drawer slides out; each opening starts a fresh form.
  const [shown, setShown] = useState<{ target: WordReportTarget; opening: number } | null>(target && { target, opening: 0 });
  if (target && target !== shown?.target) setShown({ target, opening: (shown?.opening ?? 0) + 1 });
  const close = () => setTarget(null);
  return (
    <Drawer isOpen={Boolean(target)} onClose={close} title="Report this word"
      tone="canvas" size="full" mdPlacement="side" phoneSheet heightClassName="max-h-[88dvh] md:max-h-full">
      {shown && <WordReportForm key={shown.opening} target={shown.target} active={Boolean(target)}
        // A send that finishes after the learner opened another word's report leaves that one open.
        onSent={() => { if (useAppStore.getState().reportWordTarget === shown.target) close(); }} />}
    </Drawer>
  );
}

function WordReportForm({ target, active, onSent }: { target: WordReportTarget; active: boolean; onSent: () => void }) {
  const fieldId = useId();
  const chineseLang = useChineseLang();
  const readingsInText = useReadingsInText();
  const zhuyin = useReadingStyle() === 'zhuyin';
  const reduceMotion = useReducedMotion();
  const reasons = wordReportReasons(target);
  const [reason, setReason] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const { send, sending, error, setError } = useFeedbackSend('Thanks! I’ll check this word.');
  const noteNeeded = reason === SOMETHING_ELSE;
  const noteRef = useRef<HTMLTextAreaElement>(null);

  useNumberKeySelection({ items: reasons, onSelect: (picked) => { setReason(picked); setError(null); }, disabled: !active || sending });

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!reason) return;
    if (noteNeeded && !note.trim()) { setError('Tell me what looks wrong.'); noteRef.current?.focus(); return; }
    if (await send(wordReportMessage(target, reason, note))) onSent();
    // Send was swapped for "Sending…": put focus back in the drawer so Esc and Tab still work.
    else noteRef.current?.focus();
  }

  const { card } = target;
  return (
    <form onSubmit={submit} className="flex flex-col pb-8 text-left" aria-busy={sending}>
      <div className="flex items-baseline gap-3 pb-5">
        <span lang={chineseLang} className="font-chinese text-3xl font-bold leading-none text-ui-ink-strong">{card.front}</span>
        <span className="min-w-0 text-base font-bold leading-snug text-ui-muted-strong">
          {card.pinyin && <span className="text-lg font-extrabold text-ui-ink-strong"><Reading pinyin={card.pinyin} /></span>}
          {card.pinyin && ' · '}<span translate="no">{readingsInText(card.back)}</span>
        </span>
      </div>
      <fieldset className="flex flex-col gap-2" disabled={sending}>
        <legend className="mb-3 text-lg font-extrabold text-ui-ink-strong">What’s wrong with this word?</legend>
        {reasons.map((label, index) => (
          <PracticeChoiceButton key={label} index={index} state={reason === label ? 'selected' : 'idle'}
            aria-pressed={reason === label} onClick={() => { setReason(label); setError(null); }}>
            <span className="text-[17px] font-extrabold">{zhuyin && label === 'Wrong pinyin or tone' ? 'Wrong zhuyin or tone' : label}</span>
          </PracticeChoiceButton>
        ))}
      </fieldset>
      {reason && (
        // Picking a reason unfolds the note and Send under the choices.
        <motion.div
          initial={reduceMotion ? false : { height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          // The app's EASE_OUT settle (flashcardMotion.ts).
          transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
          className="-mx-1 overflow-hidden px-1"
        >
          <label htmlFor={fieldId} className="sr-only">{noteNeeded ? 'What looks wrong?' : 'Anything to add? (optional)'}</label>
          <textarea ref={noteRef} id={fieldId} value={note} onChange={(event) => { setNote(event.target.value); setError(null); }}
            placeholder={noteNeeded ? 'What looks wrong?' : 'Anything to add? (optional)'}
            maxLength={1500} rows={3} readOnly={sending} aria-required={noteNeeded}
            aria-describedby={error ? `${fieldId}-error` : undefined}
            className="mt-4 w-full resize-y rounded-control border-2 border-ui-border bg-ui-surface p-4 text-base font-semibold text-ui-ink placeholder:text-ui-muted focus-ring" />
          {error && <p id={`${fieldId}-error`} role="alert" className="mt-3 text-sm font-bold text-feedback-danger-text">{error}</p>}
          <div className="mt-4">
            {sending
              ? <p role="status" className="py-3 text-center text-sm font-bold text-ui-muted-strong">Sending…</p>
              : <ActionButton type="submit" fullWidth frontClassName="normal-case tracking-normal">Send</ActionButton>}
          </div>
        </motion.div>
      )}
    </form>
  );
}
