import { useEffect, useRef } from 'react';

/** Space or Enter presses the main button, unless another control has the keyboard. */
export function useGoOn(goOn: (() => void) | null): void {
  const latest = useRef(goOn);
  useEffect(() => { latest.current = goOn; });
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey || (event.key !== ' ' && event.key !== 'Enter')) return;
      if (event.target instanceof Element && event.target.closest('button, a, input, textarea, select')) return;
      if (!latest.current) return;
      event.preventDefault();
      latest.current();
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, []);
}
