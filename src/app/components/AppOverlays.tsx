import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { AppSettingsDrawer as AppSettingsDrawerType } from './AppSettingsDrawer';
import { GrammarWindow } from './GrammarWindow';
import { ReaderWindow } from './ReaderWindow';
import { DebugToolsOverlay } from './DebugToolsOverlay';
import { DictionaryDetailOverlay } from '../../features/dictionary';
import { useAppStore } from '../../store/useAppStore';

const AppSettingsDrawer = lazy(() => import('./AppSettingsDrawer').then((m) => ({ default: m.AppSettingsDrawer })));
const WordReportDrawer = lazy(() => import('./WordReportDrawer').then((m) => ({ default: m.WordReportDrawer })));
const SaveWordModal = lazy(() => import('../../features/library').then((m) => ({ default: m.SaveWordModal })));

type GrammarWindowProps = React.ComponentProps<typeof GrammarWindow>;
type ReaderWindowProps = React.ComponentProps<typeof ReaderWindow>;
type AppSettingsDrawerProps = React.ComponentProps<typeof AppSettingsDrawerType>;

interface AppOverlaysProps {
  isGrammarOpen: GrammarWindowProps['isOpen'];
  grammarPart: GrammarWindowProps['part'];
  grammarLoadError: boolean;
  onRetryGrammar: () => void;
  grammarPageId: GrammarWindowProps['initialPageId'];
  onCloseGrammar: GrammarWindowProps['onClose'];
  onProceedToReading: GrammarWindowProps['onProceedToReading'];

  isReaderOpen: ReaderWindowProps['isOpen'];
  readerLoadError: boolean;
  onRetryReader: () => void;
  readings: ReaderWindowProps['readings'];
  readingSessionIndices: ReaderWindowProps['sessionIndices'];
  onSelectReading: ReaderWindowProps['onSelectReading'];
  readingIndex: ReaderWindowProps['index'];
  onReaderNext: ReaderWindowProps['onNext'];
  onReaderPrevious: ReaderWindowProps['onPrevious'];
  onCloseReader: ReaderWindowProps['onClose'];
  onOpenGrammarPart: ReaderWindowProps['onOpenGrammarPart'];

  isSettingsOpen: AppSettingsDrawerProps['isOpen'];
  onCloseSettings: AppSettingsDrawerProps['onClose'];
  onResetProgress: AppSettingsDrawerProps['onResetProgress'];
}

/**
 * Every window and overlay that lives outside the workspace shell: grammar
 * and reader study windows, dictionary/save-word overlays, settings, and
 * dev tools.
 */
export function AppOverlays({
  isGrammarOpen,
  grammarPart,
  grammarLoadError,
  onRetryGrammar,
  grammarPageId,
  onCloseGrammar,
  onProceedToReading,
  isReaderOpen,
  readerLoadError,
  onRetryReader,
  readings,
  readingSessionIndices,
  onSelectReading,
  readingIndex,
  onReaderNext,
  onReaderPrevious,
  onCloseReader,
  onOpenGrammarPart,
  isSettingsOpen,
  onCloseSettings,
  onResetProgress,
}: AppOverlaysProps) {
  const saveWordTarget = useAppStore((state) => state.saveWordTarget);
  const reportWordTarget = useAppStore((state) => state.reportWordTarget);
  const [reportOpened, setReportOpened] = useState(false);
  const [settingsOpened, setSettingsOpened] = useState(false);
  const [saveOpened, setSaveOpened] = useState(false);
  // Finishing a grammar lesson opens the reader while grammar fades out; the
  // reader appears at once beneath it so the hub never shows between the two.
  const grammarCovering = isGrammarOpen || Boolean(grammarPart);
  const grammarWasCovering = useRef(false);
  const readerOpensUnderGrammar = grammarWasCovering.current;
  useEffect(() => { grammarWasCovering.current = grammarCovering; }, [grammarCovering]);
  if (isSettingsOpen && !settingsOpened) setSettingsOpened(true);
  if (saveWordTarget && !saveOpened) setSaveOpened(true);
  if (reportWordTarget && !reportOpened) setReportOpened(true);
  return (
    <>
      {/* Reader and Grammar share the `z-window` rung; Grammar renders after
          the Reader so a grammar part opened from a reading sits on top. */}
      <ReaderWindow
        animateIn={!readerOpensUnderGrammar}
        isOpen={isReaderOpen}
        loadError={readerLoadError}
        onRetry={onRetryReader}
        readings={readings}
        sessionIndices={readingSessionIndices}
        onSelectReading={onSelectReading}
        index={readingIndex}
        onNext={onReaderNext}
        onPrevious={onReaderPrevious}
        onClose={onCloseReader}
        onOpenGrammarPart={onOpenGrammarPart}
      />

      <GrammarWindow
        isOpen={isGrammarOpen}
        part={grammarPart}
        loadError={grammarLoadError}
        onRetry={onRetryGrammar}
        initialPageId={grammarPageId}
        onClose={onCloseGrammar}
        onProceedToReading={onProceedToReading}
      />

      <DictionaryDetailOverlay onOpenGrammarPart={onOpenGrammarPart} />
      {/* Drawer and modal slide in over the screen; a full-window loader here would flash on first open. */}
      <Suspense fallback={null}>
      {saveOpened && <SaveWordModal />}
      {reportOpened && <WordReportDrawer />}
      {settingsOpened && <AppSettingsDrawer
        isOpen={isSettingsOpen}
        onClose={onCloseSettings}
        onResetProgress={onResetProgress}
      />}
      </Suspense>

      <DebugToolsOverlay />
    </>
  );
}
