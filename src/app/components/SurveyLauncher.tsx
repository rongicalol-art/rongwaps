import { AnimatePresence } from 'motion/react';
import { useLocation } from 'react-router';
import { useAppStore } from '../../store/useAppStore';
import { preloadedModule } from '../../utils/browser/preloadAssets';
import { useLearnerSurvey } from '../hooks/useLearnerSurvey';

const surveyScreen = preloadedModule(() => import('../../screens/survey'));
/** The survey opens complete: its code, pictures and the bird are in memory first. */
const prepareSurvey = () => surveyScreen.load().then((module) => module.preloadSurvey());

/** Asks the learner survey over the Learn screen when the app is opened. `isBusy`: something else is open. */
export function SurveyLauncher({ isBusy }: { isBusy: boolean }) {
  const { pathname } = useLocation();
  const isLessonWindowOpen = useAppStore((state) => state.isLessonWindowOpen);
  const isSocialOpen = useAppStore((state) => state.socialPanel !== null);
  // A folder invite or a classmate's challenge brought them here: that comes first.
  const isLinkOpen = /^\/(join|c)\//.test(pathname);
  const survey = useLearnerSurvey(!isBusy && !isLessonWindowOpen && !isSocialOpen && !isLinkOpen, prepareSurvey);
  const SurveyWindow = surveyScreen.get()?.SurveyWindow;
  return (
    <AnimatePresence>
      {survey.isOpen && survey.draft && SurveyWindow && (
        <SurveyWindow
          key="survey"
          draft={survey.draft}
          onChange={survey.onChange}
          onLater={survey.canWait ? survey.onLater : undefined}
          onFinish={survey.onFinish}
          onClose={survey.onClose}
        />
      )}
    </AnimatePresence>
  );
}
