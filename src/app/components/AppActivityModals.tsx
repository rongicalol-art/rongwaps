import React, { lazy, Suspense } from 'react';
import { LoadingScreen, WorkspaceWindow } from '../../lib/widgets';
import { prepareExtraReview } from '../../hooks/useDailyReview';
import { stashQuizTypes } from '../../utils/srs/resumeState';

const ActivityModals = lazy(() => import('../../screens/activities/ActivityModals').then((m) => ({ default: m.ActivityModals })));

type ActivityModalsProps = Omit<React.ComponentProps<typeof ActivityModals>, 'onReviewMore' | 'animateIn'>;

function LessonFallback({ onShown }: { onShown: () => void }) {
  React.useEffect(onShown, [onShown]);
  return <WorkspaceWindow tone="practice"><LoadingScreen message="Loading lesson…" tone="practice" /></WorkspaceWindow>;
}

/** Lazy practice-modal shell. */
export function AppActivityModals(props: ActivityModalsProps) {
  const [opened, setOpened] = React.useState(false);
  const sawFallback = React.useRef(false);
  if (props.activeActivity && !opened) setOpened(true);
  // "Review 10 more" starts the session over in the window that is already open: a new key, and no second open motion.
  const [round, setRound] = React.useState(0);
  const [continued, setContinued] = React.useState(false);
  if (continued && !props.activeActivity) setContinued(false);
  if (!opened) return null;
  return (
    <Suspense fallback={<LessonFallback onShown={() => { sawFallback.current = true; }} />}>
      <ActivityModals
        key={round}
        {...props}
        animateIn={!sawFallback.current && !continued}
        onReviewMore={(types) => {
          if (!prepareExtraReview()) return false;
          stashQuizTypes(types);
          setContinued(true);
          setRound((value) => value + 1);
          props.setActiveActivity('quiz');
          return true;
        }}
      />
    </Suspense>
  );
}
