import { AnimatePresence } from 'motion/react';
import { preloadedModule } from '../../utils/browser/preloadAssets';
import { useLearnerSurvey } from '../hooks/useLearnerSurvey';
import { wasStudyYourWayJustSeen } from '../studyYourWay';
import { wasUpdatePopupJustSeen } from '../updatePopup';

const surveyScreen = preloadedModule(() => import('../../screens/survey'));
/** The survey opens complete: its code, pictures and the bird are in memory first. */
const prepareSurvey = () => surveyScreen.load().then((module) => module.preloadSurvey());

/** Asks the learner survey over the plain Learn screen (`isHome`) when the app is opened, but not right after another pop-up. */
export function SurveyLauncher({ isHome }: { isHome: boolean }) {
  const survey = useLearnerSurvey(isHome && !wasStudyYourWayJustSeen() && !wasUpdatePopupJustSeen(), prepareSurvey);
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
