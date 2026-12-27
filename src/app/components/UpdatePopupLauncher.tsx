import { useEffect, useState } from 'react';
import { preloadedModule } from '../../utils/browser/preloadAssets';
import { markUpdatePopupSeen } from '../updatePopup';

const popup = preloadedModule(() => import('./UpdatePopup').then(async (module) => { await module.preloadUpdatePopup(); return module; }));
/** The Learn screen shows first; then the pop-up arrives complete, pictures included. */
const OPEN_AFTER_MS = 900;

/** Opens the update's pop-up over the plain Learn screen (`isHome`), never over something the learner is doing. */
export function UpdatePopupLauncher({ isHome, onSeen }: { isHome: boolean; onSeen: () => void }) {
  const [isLoaded, setIsLoaded] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  useEffect(() => {
    let live = true;
    const timer = window.setTimeout(() => {
      void popup.load().then(() => { if (live) setIsLoaded(true); }, () => { /* Offline: it is offered the next time the app opens. */ });
    }, OPEN_AFTER_MS);
    return () => { live = false; window.clearTimeout(timer); };
  }, []);
  useEffect(() => { if (isLoaded && isHome) setIsOpen(true); }, [isLoaded, isHome]);

  const Popup = popup.get()?.UpdatePopup;
  if (!Popup || !isLoaded) return null;
  return <Popup open={isOpen} onClose={() => { markUpdatePopupSeen(); setIsOpen(false); onSeen(); }} />;
}
