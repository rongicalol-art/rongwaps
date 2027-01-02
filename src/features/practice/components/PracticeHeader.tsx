import { useEffect, useRef, useState } from 'react';
import {
  AppIcon,
  DropdownMenu,
  DropdownMenuItem,
  IconActionButton,
  ScreenHeader,
  type ScreenHeaderProps,
} from '../../../lib/widgets';
import type { PracticeSettingsScreenProps } from './PracticeSettingsScreen';
import { PracticeSettingsScreen } from './PracticeSettingsScreen';
import type { PracticeHeaderActions } from '../../../types/models';
import { useAppStore } from '../../../store/useAppStore';
import { SAMPLE_BOOKS } from '../../../data/books';
import { ChallengeGhost, PracticeFaces, RaceBar, RaceTeamScore, useChallengeRide, useRaceFill, useTeamRacing } from '../../social';

interface PracticeHeaderProps
  extends Omit<ScreenHeaderProps, 'rightAction' | 'variant' | 'tone'>,
    Omit<PracticeHeaderActions, 'onLightbulbClick'> {
  settings: Omit<PracticeSettingsScreenProps, 'isOpen' | 'onClose' | 'className'>;
  /** Flow (auto-advance) is only available in flashcards sessions. */
  showFlow?: boolean;
  activeBookId?: number;
  /** Close / menu icons in the muted neutral instead of the book accent. */
  quietControls?: boolean;
}

export function PracticeHeader({
  onSettingsClick,
  onShuffleClick,
  onFlowClick,
  onRestartClick,
  onChangeQuizClick,
  isShuffled,
  flowStatus = 'idle',
  settings,
  showFlow = true,
  currentIndex,
  totalCount,
  maxWidth = 'none',
  activeBookId: propActiveBookId,
  quietControls = false,
  ...props
}: PracticeHeaderProps) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const setActivityOverlayOpen = useAppStore((state) => state.setActivityOverlayOpen);
  const storeActiveBookId = useAppStore((state) => state.activeBookId);
  const simpleDefinitions = useAppStore((state) => state.simpleDefinitions);
  const updatePracticePreferences = useAppStore((state) => state.updatePracticePreferences);
  const showFeedbackToast = useAppStore((state) => state.showFeedbackToast);
  const activeBookId = propActiveBookId ?? storeActiveBookId;
  const activeBook = SAMPLE_BOOKS.find((b) => b.id === activeBookId) || SAMPLE_BOOKS[0];

  useEffect(() => {
    if (flowStatus === 'playing') setIsMenuOpen(false);
  }, [flowStatus]);

  useEffect(() => {
    // The study-settings panel covers the practice dock; register it as its own
    // overlay source so closing it cannot clear another surface's overlay.
    setActivityOverlayOpen('practice-settings', isSettingsOpen);
    return () => setActivityOverlayOpen('practice-settings', false);
  }, [isSettingsOpen, setActivityOverlayOpen]);

  const openSettings = () => {
    setIsMenuOpen(false);
    setIsSettingsOpen(true);
    onSettingsClick?.();
  };

  const restart = () => {
    onRestartClick?.();
    useAppStore.getState().showFeedbackToast('Restarted');
  };

  const racing = useRaceFill();
  const teamRacing = useTeamRacing();
  // A challenge replays the sender's run against the clock: no shuffle or restart mid-run.
  const challenging = useChallengeRide();
  const hasSessionControls = !racing && !challenging && Boolean(onSettingsClick || onShuffleClick || onFlowClick || onRestartClick);

  const toggleSimpleDefinitions = () => {
    const next = !simpleDefinitions;
    updatePracticePreferences({ simpleDefinitions: next });
    showFeedbackToast(next ? 'Simple definitions on' : 'Full definitions on');
  };

  // Menu shortcuts: the header owns them so every practice screen gets the same keys.
  const shortcutsRef = useRef({ onShuffleClick, onFlowClick, restart, toggleSimpleDefinitions, openSettings, onRestartClick });
  shortcutsRef.current = { onShuffleClick, onFlowClick, restart, toggleSimpleDefinitions, openSettings, onRestartClick };
  useEffect(() => {
    if (!hasSessionControls) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target instanceof HTMLElement ? e.target : document.activeElement;
      if (target instanceof HTMLElement && target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="menu"], [role="dialog"]:not(#global-activity-modal)')) return;
      const actions = shortcutsRef.current;
      const key = e.key.toLowerCase();
      if (key === 's' && actions.onShuffleClick) actions.onShuffleClick();
      else if (key === 'f' && actions.onFlowClick) actions.onFlowClick();
      else if (key === 'r' && actions.onRestartClick) actions.restart();
      else if (key === 'd') actions.toggleSimpleDefinitions();
      else if (key === ',') actions.openSettings();
      else return;
      e.preventDefault();
      setIsMenuOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [hasSessionControls]);
  const iconColor = quietControls ? undefined : activeBook.accentHex;
  const iconClassName = quietControls ? 'text-ui-muted' : activeBook.accent;
  const isFlowActive = flowStatus === 'playing';
  const raceStatus = useAppStore(state => state.raceStatus);
  const flowLabel = isFlowActive ? 'Flow' : flowStatus === 'paused' ? 'Resume' : 'Flow';

  return (
    <>
      <ScreenHeader
        variant="window"
        tone="practice"
        maxWidth={maxWidth}
        {...props}
        currentIndex={currentIndex}
        totalCount={totalCount}
        closeIconColor={iconColor}
        closeIconClassName={iconClassName}
        progressOverlay={racing ? <RaceBar /> : challenging ? <ChallengeGhost answered={currentIndex ?? 0} total={totalCount ?? 0} /> : undefined}
        counter={teamRacing ? <RaceTeamScore /> : undefined}
        {...(racing ? { accentBgClassName: 'bg-transparent' } : {})}
        social={<PracticeFaces />}
        rightAction={
          <div className="flex h-11 shrink-0 items-center pointer-events-auto">
            {racing && raceStatus !== 'live' && <span role="status" className="px-2 text-sm font-bold text-ui-muted-strong">Reconnecting…</span>}
            {hasSessionControls && (
              <DropdownMenu
                label="Session controls"
                open={isMenuOpen}
                onOpenChange={setIsMenuOpen}
                align="end"
                renderTrigger={(triggerProps) => (
                  <IconActionButton
                    {...triggerProps}
                    size="lg"
                    label="Session controls"
                    title="Practice controls"
                    className={isMenuOpen ? 'bg-ui-hover' : undefined}
                    icon={(
                      <>
                        {isFlowActive && <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-feedback-success ring-2 ring-ui-surface animate-pulse" />}
                        <AppIcon
                          name="menu"
                          size={24}
                          color={iconColor}
                          className={iconClassName}
                        />
                      </>
                    )}
                  />
                )}
              >
                <DropdownMenuItem
                  icon={<AppIcon name="shuffle" size={19} />}
                  active={Boolean(isShuffled)}
                  shortcut="S"
                  onClick={() => {
                    setIsMenuOpen(false);
                    onShuffleClick?.();
                  }}
                >
                  Shuffle
                </DropdownMenuItem>
                {showFlow && (
                  <DropdownMenuItem
                    icon={<AppIcon name={isFlowActive ? "pause" : "flow"} size={19} />}
                    active={isFlowActive}
                    shortcut="F"
                    onClick={() => {
                      onFlowClick?.();
                      if (flowStatus === 'playing') setIsMenuOpen(false);
                    }}
                  >
                    {flowLabel}
                  </DropdownMenuItem>
                )}
                {onRestartClick && (
                  <DropdownMenuItem
                    icon={<AppIcon name="restart" size={19} />}
                    shortcut="R"
                    onClick={() => {
                      setIsMenuOpen(false);
                      restart();
                    }}
                  >
                    Restart
                  </DropdownMenuItem>
                )}
                {onChangeQuizClick && (
                  <DropdownMenuItem
                    icon={<AppIcon name="quiz" size={19} />}
                    onClick={() => {
                      setIsMenuOpen(false);
                      onChangeQuizClick();
                    }}
                  >
                    Change quiz
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem
                  icon={<AppIcon name="sparkles" size={19} />}
                  active={Boolean(simpleDefinitions)}
                  shortcut="D"
                  onClick={() => {
                    toggleSimpleDefinitions();
                    setIsMenuOpen(false);
                  }}
                >
                  Simple definitions
                </DropdownMenuItem>
                <DropdownMenuItem
                  icon={<AppIcon name="gear" size={19} />}
                  shortcut=","
                  onClick={openSettings}
                >
                  Study settings
                </DropdownMenuItem>
              </DropdownMenu>
            )}
          </div>
        }
      />

      <PracticeSettingsScreen isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} {...settings} />
    </>
  );
}
