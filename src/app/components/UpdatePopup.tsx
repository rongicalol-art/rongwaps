import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ActionButton, AppIcon, Dialog } from '../../lib/widgets';
import { lessonThumbnail } from '../../data/lessonThumbnails';
import { preloadImages } from '../../utils/browser/preloadAssets';
import { cn } from '../../utils/cn';

const LESSONS = [1, 2, 3];
const PICTURES = LESSONS.map((id) => lessonThumbnail(1, id));
export const preloadUpdatePopup = () => preloadImages(PICTURES);

/** The gesture, beat by beat: hold Lesson 1, tap Select, tap the other two, look at the three, and again. */
const BEATS = [
  { ms: 1000, x: 190, y: 150, finger: 'away', menu: false, picked: 0 },
  { ms: 450, x: 148, y: 30, finger: 'near', menu: false, picked: 0 },
  { ms: 800, x: 148, y: 30, finger: 'down', menu: false, picked: 0 },
  { ms: 650, x: 148, y: 30, finger: 'near', menu: true, picked: 0 },
  { ms: 550, x: 214, y: 74, finger: 'near', menu: true, picked: 0 },
  { ms: 220, x: 214, y: 74, finger: 'down', menu: true, picked: 0 },
  { ms: 600, x: 160, y: 98, finger: 'near', menu: false, picked: 1 },
  { ms: 220, x: 160, y: 98, finger: 'down', menu: false, picked: 2 },
  { ms: 550, x: 160, y: 166, finger: 'near', menu: false, picked: 2 },
  { ms: 220, x: 160, y: 166, finger: 'down', menu: false, picked: 3 },
  { ms: 2200, x: 190, y: 190, finger: 'away', menu: false, picked: 3 },
] as const;
const FINGER = { away: { opacity: 0, scale: 1.25 }, near: { opacity: 1, scale: 1.1 }, down: { opacity: 1, scale: 0.85 } };

/** Three lesson tiles and a fingertip that picks them, the way it works on the Learn screen behind. */
function PickingScene() {
  const reduceMotion = useReducedMotion();
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (reduceMotion) return;
    const timer = setTimeout(() => setIndex((now) => (now + 1) % BEATS.length), BEATS[index].ms);
    return () => clearTimeout(timer);
  }, [index, reduceMotion]);
  const beat = reduceMotion ? BEATS[BEATS.length - 1] : BEATS[index];
  const held = beat.finger === 'down' ? LESSONS[Math.floor(beat.y / 68)] : null;

  return (
    <div aria-hidden className="flex shrink-0 justify-center bg-brand-primary-soft py-6 [@media(max-height:620px)]:py-4">
      <div className="relative flex w-64 flex-col gap-2">
        {LESSONS.map((id, place) => {
          const isPicked = beat.picked >= id;
          return (
            <motion.div
              key={id}
              animate={{ scale: held === id && !beat.menu ? 0.96 : 1 }}
              transition={{ type: 'spring', stiffness: 500, damping: 28 }}
              className={cn(
                'flex h-15 items-center gap-3 rounded-control border-2 border-b-[length:var(--depth-lg)] px-2.5 transition-colors duration-200',
                isPicked ? 'border-brand-primary bg-brand-primary-soft' : 'border-ui-border bg-ui-surface',
              )}
            >
              <img src={PICTURES[place]} alt="" className={cn('size-10 shrink-0 rounded-compact object-cover transition-[filter,opacity] duration-200', !isPicked && 'opacity-60 [filter:var(--art-rest)]')} />
              <span className={cn('text-base font-black transition-colors duration-200', isPicked ? 'text-ui-ink-strong' : 'text-ui-muted-strong')}>{`Lesson ${id}`}</span>
            </motion.div>
          );
        })}
        <motion.div
          initial={false}
          animate={beat.menu ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.9 }}
          transition={{ duration: 0.14, ease: 'easeOut' }}
          className="popover-surface absolute left-28 top-10 flex !rounded-control h-12 origin-top-left items-center gap-2.5 px-4 text-base font-extrabold text-ui-ink-strong"
        >
          <AppIcon name="choices" size={20} />
          <span className="whitespace-nowrap">Select</span>
        </motion.div>
        <motion.span
          initial={false}
          animate={{ x: beat.x, y: beat.y, ...FINGER[beat.finger] }}
          transition={{ type: 'spring', stiffness: 260, damping: 28 }}
          className="absolute -left-5 -top-5 size-10 rounded-full border-2 border-ui-surface bg-ui-ink-strong/35"
        />
      </div>
    </div>
  );
}

/** Tells every learner, once, about the update: several lessons can be studied together, and how to pick them. */
export function UpdatePopup({ open, onClose }: { open: boolean; onClose: () => void }) {
  const reduceMotion = useReducedMotion();
  const bodyRef = useRef<HTMLDivElement>(null);
  const [hasMouse] = useState(() => window.matchMedia('(hover: hover) and (pointer: fine)').matches);
  return (
    <Dialog.Root open={open} onClose={onClose}>
      {/* Shown once, moments after the app opens: a tap meant for the screen under it must not close it unread. */}
      <Dialog.Backdrop closeOnClick={false} className="cursor-default" />
      <motion.div
        initial={reduceMotion ? false : { opacity: 0, y: 36, scale: 0.94 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.97 }}
        transition={{ type: 'spring', stiffness: 380, damping: 30 }}
        className="relative flex w-full max-w-md"
      >
        <Dialog.Content initialFocusRef={bodyRef} className="overflow-hidden p-0 sm:p-0">
          <div ref={bodyRef} tabIndex={-1} className="flex min-h-0 flex-1 flex-col overflow-y-auto outline-none">
            <PickingScene />
            <div className="flex flex-col gap-3 px-5 pb-5 pt-5 sm:px-6 sm:pb-6">
              <Dialog.Title className="whitespace-normal text-balance text-center text-2xl leading-tight">Study several lessons together</Dialog.Title>
              <Dialog.Description className="text-balance text-center text-base leading-snug">
                {hasMouse ? 'Right-click a lesson and choose Select. Then click the others you want.' : 'Hold a lesson and tap Select. Then tap the others you want.'}
              </Dialog.Description>
              <div className="pt-2"><ActionButton size="lg" fullWidth onClick={onClose}>Got it</ActionButton></div>
            </div>
          </div>
        </Dialog.Content>
      </motion.div>
    </Dialog.Root>
  );
}
