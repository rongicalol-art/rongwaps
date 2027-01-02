import { lazy, Suspense, useEffect, useState } from 'react';
import { HeaderSocialProvider, LoadingScreen, ReadingStyleProvider, preloadPlayfulNavIcons } from '../lib/widgets';
import { AppWorkspace } from './components/AppWorkspace';
import { AppOverlays } from './components/AppOverlays';
import { LegalUpdateNotice } from './components/LegalUpdateNotice';
import { StudyYourWayLauncher } from './components/StudyYourWayLauncher';
import { UpdatePopupLauncher } from './components/UpdatePopupLauncher';
import { LocalSaveNotice } from './components/LocalSaveNotice';
import { PwaUpdatePrompt } from './components/PwaUpdatePrompt';
import { SurveyLauncher } from './components/SurveyLauncher';
import { ResumeLaunch } from '../features/practice';
import { isStudyYourWaySeen } from './studyYourWay';
import { isUpdatePopupDue } from './updatePopup';
import { useIsPlainLearn } from './hooks/useIsPlainLearn';
import { useAppShell } from './hooks/useAppShell';
import { useAppStore } from '../store/useAppStore';
import { LazyLandingPage } from '../screens/landing/LazyLandingPage';
import { dismissPrerender } from '../utils/browser/prerender';
import { registerShellServices } from './registerShellServices';

registerShellServices();

/** Study together loads in its own chunk after first idle; nothing social is in the boot bundle. */
const SocialRoot = lazy(() => import('../features/social/SocialRoot'));
/** The study-together button every header carries (`HeaderSocial`): provided once here, never per screen. */
const HeaderSocialButton = lazy(() => import('../features/social').then((m) => ({ default: m.GlobalPresenceButton })));
const headerSocial = <Suspense fallback={null}><HeaderSocialButton /></Suspense>;
/** Long enough for the first screen's own files to arrive on a slow phone (measured: about 3 s after sign-in is confirmed). */
const BREAKDOWN_WARM_DELAY_MS = 6000;

export default function AppShell() {
  useEffect(() => {
    const run = () => {
      void import('../services/performanceMetrics').then((m) => m.startVitalsMonitoring());
    };
    if (window.requestIdleCallback) {
      const id = window.requestIdleCallback(run);
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(run, 200);
    return () => window.clearTimeout(id);
  }, []);

  const { isLoading, isSignedOut, nav, reader, grammar, activity, settings, overlays } = useAppShell();

  const readingStyle = useAppStore((state) => state.readingStyle);

  const ready = !isLoading && !isSignedOut;
  useEffect(() => { if (ready) dismissPrerender(); }, [ready]);
  const [socialReady, setSocialReady] = useState(false);
  // Language and reading come first: another language starts the app again, with the other notices in it.
  const [isChoiceDue, setIsChoiceDue] = useState(() => !isStudyYourWaySeen());
  const [isUpdateDue, setIsUpdateDue] = useState(isUpdatePopupDue);
  const isPlainLearn = useIsPlainLearn(nav.activeTab !== 'path' || Boolean(activity.activeActivity) || overlays.isOverlayActive || settings.isOpen || Boolean(activity.resumeLaunch.pending));
  useEffect(() => {
    if (!ready) return;
    const run = () => {
      setSocialReady(true);
      void preloadPlayfulNavIcons();
    };
    // Breakdown data (~240 kB) is only needed when a character is tapped. Fetched at the first idle moment, it
    // shared a slow phone's connection with the home screen's own word list and held the lesson button back.
    let cancelled = false;
    const warm = window.setTimeout(() => void import('./warmBreakdownData').then((m) => { if (!cancelled) m.warmBreakdownData(); }), BREAKDOWN_WARM_DELAY_MS);
    const stop = () => { cancelled = true; window.clearTimeout(warm); };
    if (window.requestIdleCallback) {
      const id = window.requestIdleCallback(run, { timeout: 4000 });
      return () => { window.cancelIdleCallback(id); stop(); };
    }
    const id = window.setTimeout(run, 1500);
    return () => { window.clearTimeout(id); stop(); };
  }, [ready]);

  if (isLoading) {
    return <LoadingScreen message="Loading Ron's Mandarin…" fullScreen tone="canvas" />;
  }

  // Accounts are required: signed out, the only thing on screen is the landing page with sign-in.
  if (isSignedOut) {
    return (
      <Suspense fallback={<LoadingScreen message="Loading Ron's Mandarin…" fullScreen tone="canvas" />}>
        <LazyLandingPage />
      </Suspense>
    );
  }

  return (
    <ReadingStyleProvider value={readingStyle}>
    <HeaderSocialProvider value={headerSocial}>
      <AppWorkspace
        shell={{
          activeTab: nav.activeTab,
          activeActivity: overlays.isOverlayActive ? null : activity.activeActivity,
          activeBook: activity.activeBook,
          isNavOpen: nav.isNavOpen,
          isCollapsed: nav.isCollapsed,
          isDesktopOrTablet: nav.isDesktopOrTablet,
          onToggleCollapse: nav.toggleCollapse,
          setIsNavOpen: nav.setResponsiveNavOpen,
          isOverlayActive: overlays.isOverlayActive,
          showSidebarCollapse: nav.showSidebarCollapse,
          onSettingsClick: settings.onOpen,
          onTabChange: nav.handleTabChange,
        }}
        activityModals={{
          activeActivity: activity.activeActivity,
          setActiveActivity: activity.onSetActiveActivity,
          activeBookId: activity.activeBook.id,
          selectedLessons: activity.selectedLessons,
          isLibraryMode: nav.activeTab === 'library',
          isShellOverlayOpen: overlays.isOverlayActive,
          onOpenGrammarPart: grammar.onOpenPart,
          onOpenLessonReadings: activity.onOpenLessonReadings,
        }}
        routes={{
          activeTab: nav.activeTab,
          activeBookId: nav.activeBookId,
          setActiveBookId: nav.setActiveBookId,
          startPartPractice: activity.onStartPartPractice,
          startPathPractice: activity.onStartPathPractice,
          setActiveTab: nav.handleTabChange,
          setActiveActivity: activity.onSetActiveActivity,
          onOpenGrammarPart: grammar.onOpenPart,
          onOpenReadingPart: activity.onOpenReadingPart,
          onToggleNav: nav.handleNavToggle,
        }}
      />

      <AppOverlays
        isGrammarOpen={grammar.isOpen}
        grammarPart={grammar.part ?? null}
        grammarLoadError={grammar.loadError}
        onRetryGrammar={grammar.onRetry}
        grammarPageId={grammar.pageId ?? undefined}
        onCloseGrammar={grammar.onClose}
        onProceedToReading={grammar.onProceedToReading}
        isReaderOpen={reader.isOpen}
        readerLoadError={reader.loadError}
        onRetryReader={reader.onRetry}
        readings={reader.readings}
        readingSessionIndices={reader.sessionIndices}
        onSelectReading={reader.onSelectReading}
        readingIndex={reader.index}
        onReaderNext={reader.onNext}
        onReaderPrevious={reader.onPrevious}
        onCloseReader={reader.onClose}
        onOpenGrammarPart={grammar.onOpenPart}
        isSettingsOpen={settings.isOpen}
        onCloseSettings={settings.onClose}
        onResetProgress={settings.onResetProgress}
      />

      {activity.resumeLaunch.pending && (
        <ResumeLaunch
          pending={activity.resumeLaunch.pending}
          onContinue={activity.resumeLaunch.onContinue}
          onStartOver={activity.resumeLaunch.onStartOver}
          onClose={activity.resumeLaunch.onClose}
        />
      )}

      {socialReady && (
        <Suspense fallback={null}>
          <SocialRoot setActiveActivity={activity.onSetActiveActivity} startRaceQuiz={activity.onStartRaceQuiz} />
        </Suspense>
      )}

      {isChoiceDue && <StudyYourWayLauncher isHome={isPlainLearn} onAnswered={() => setIsChoiceDue(false)} />}
      {isUpdateDue && <UpdatePopupLauncher isHome={isPlainLearn} onSeen={() => setIsUpdateDue(false)} />}
      <SurveyLauncher isHome={isPlainLearn && !isChoiceDue && !isUpdateDue} />
      <PwaUpdatePrompt />
      {!((isChoiceDue || isUpdateDue) && isPlainLearn) && <LegalUpdateNotice />}
      <LocalSaveNotice />
    </HeaderSocialProvider>
    </ReadingStyleProvider>
  );
}
