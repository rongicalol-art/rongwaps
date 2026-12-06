import { useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { sendFeedback } from '../../services/feedbackService';
import { useAppStore } from '../../store/useAppStore';

/**
 * Sends one feedback message from a form. A retry of the same text on the same screen keeps its id, so a
 * timed-out send that did arrive is not saved twice. Resolves true once sent (the thanks toast is shown).
 */
export function useFeedbackSend(thanks = 'Thanks, sent!') {
  const location = useLocation();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef<{ id: string; message: string; path: string } | null>(null);
  const busy = useRef(false);

  async function send(text: string): Promise<boolean> {
    if (busy.current) return false;
    if (pending.current?.message !== text || pending.current.path !== location.pathname) {
      pending.current = { id: crypto.randomUUID(), message: text, path: location.pathname };
    }
    busy.current = true;
    setSending(true);
    setError(null);
    try {
      await sendFeedback(pending.current);
      pending.current = null;
      useAppStore.getState().showFeedbackToast(thanks, 'neutral', 2500);
      return true;
    } catch (cause) {
      setError(cause instanceof Error && cause.name === 'Error'
        ? cause.message : 'Could not send. Your message is still here—please try again.');
      return false;
    } finally {
      busy.current = false;
      setSending(false);
    }
  }

  return { send, sending, error, setError };
}
