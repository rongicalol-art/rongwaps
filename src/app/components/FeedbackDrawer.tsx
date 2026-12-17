import { useId, useRef, useState, type FormEvent } from 'react';
import { ActionButton, Drawer } from '../../lib/widgets';
import { useFeedbackSend } from './useFeedbackSend';

/**
 * The feedback form. With `context` it is a report about one thing (an exercise item): the context
 * is sent with the message, and the comment is optional.
 */
export function FeedbackDrawer({ isOpen, onClose, context }: { isOpen: boolean; onClose: () => void; context?: string }) {
  const fieldId = useId();
  const [message, setMessage] = useState('');
  const { send, sending, error, setError } = useFeedbackSend();
  const fieldRef = useRef<HTMLTextAreaElement>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const comment = message.trim();
    if (!comment && !context) { setError('Write a message first.'); return; }
    const text = context ? `${context}\n\n${comment || '(no comment)'}`.slice(0, 2000) : comment;
    if (await send(text)) {
      setMessage('');
      onClose();
    } else fieldRef.current?.focus(); // Send was swapped for "Sending…": keep focus in the drawer.
  }

  return (
    <Drawer isOpen={isOpen} onClose={onClose} title={context ? 'Report this item' : 'Feedback'}
      tone="canvas" size="full" mdPlacement="side" heightClassName="max-h-[88dvh] md:max-h-full">
      <form onSubmit={submit} className="flex flex-col gap-5 pb-8 text-left" aria-busy={sending}>
        {context && <p className="whitespace-pre-line font-chinese text-base font-semibold text-ui-muted-strong">{context}</p>}
        <label htmlFor={fieldId} className="text-lg font-extrabold text-ui-ink-strong">{context ? 'What looks wrong?' : 'What’s on your mind?'}</label>
        <textarea ref={fieldRef} id={fieldId} value={message} onChange={event => { setMessage(event.target.value); setError(null); }}
          placeholder={context ? 'For example: my answer should be right too. (You can leave this empty.)' : 'Something broken? An idea? Tell me.'}
          maxLength={context ? 1500 : 2000} required={!context} readOnly={sending} rows={context ? 4 : 6}
          aria-describedby={error ? `${fieldId}-error` : undefined}
          className="w-full resize-y rounded-control border-2 border-ui-border bg-ui-surface p-4 text-base font-semibold text-ui-ink placeholder:text-ui-muted focus-ring" />
        {error && <p id={`${fieldId}-error`} role="alert" className="text-sm font-bold text-feedback-danger-text">{error}</p>}
        {sending
          ? <p role="status" className="py-3 text-center text-sm font-bold text-ui-muted-strong">Sending…</p>
          : <ActionButton type="submit" fullWidth frontClassName="normal-case tracking-normal">Send</ActionButton>}
      </form>
    </Drawer>
  );
}
