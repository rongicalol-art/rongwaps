import { useEffect, useState } from 'react';
import { preloadedModule } from '../../utils/browser/preloadAssets';
import { markStudyYourWaySeen } from '../studyYourWay';

const popup = preloadedModule(() => import('./StudyYourWay'));
/** The Learn screen shows first; then the pop-up arrives complete, zhuyin symbols included. */
const OPEN_AFTER_MS = 900;

/** Opens the pop-up over the plain Learn screen (`isHome`), never over something the learner is doing. */
export function StudyYourWayLauncher({ isHome, onAnswered }: { isHome: boolean; onAnswered: () => void }) {
  const [isLoaded, setIsLoaded] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  useEffect(() => {
    let live = true;
    const timer = window.setTimeout(() => {
      void Promise.all([popup.load(), ...["'RW-Zhuyin'", "'RW-Zhuyin-Kai'"].map((face) => document.fonts?.load(`700 20px ${face}`, 'ㄆ').catch(() => []))])
        .then(() => { if (live) setIsLoaded(true); }, () => { /* Offline: it is offered the next time the app opens. */ });
    }, OPEN_AFTER_MS);
    return () => { live = false; window.clearTimeout(timer); };
  }, []);
  useEffect(() => { if (isLoaded && isHome) setIsOpen(true); }, [isLoaded, isHome]);

  const Popup = popup.get()?.StudyYourWay;
  if (!Popup || !isLoaded) return null;
  return <Popup open={isOpen} onClose={() => { markStudyYourWaySeen(); setIsOpen(false); onAnswered(); }} />;
}
