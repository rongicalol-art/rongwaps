import { debugLogger } from '../../utils/debug/debugLogger';
import { useEffect, useState } from 'react';
import { AppIcon, ConfirmationDialog, Drawer, SettingsDropdownPicker, useReadingStyle, WithZhuyin } from '../../lib/widgets';
import { isIosDevice, isStandaloneDisplay } from '../../utils/browser/pwaInstall';
import { useAppStore } from '../../store/useAppStore';
import { cn } from '../../utils/cn';
import {
  CharacterAppearanceSection,
  ReadingStyleSection,
  SPEED_OPTIONS,
  SettingsPageSection,
  SettingsToggleRow,
  normalizePronunciationRate,
} from '../../features/practice';
import { HelpLanguageSetting } from './HelpLanguageSetting';
import { SettingsAccountSection } from './SettingsAccountSection';
import { StudyReminderSettings } from './StudyReminderSettings';
import { BlockedPeople, StudyTogetherSettings } from '../../features/social';
import { setToneOrigin } from '../../hooks/useReviewTone';

const SAMPLE = [['謝', 'xiè'], ['謝', 'xie'], ['老', 'lǎo'], ['師', 'shī']] as const;

/** 謝謝老師！ in the chosen font, with the chosen reading. */
function SampleSentence() {
  const zhuyin = useReadingStyle() === 'zhuyin';
  return (
    <>
      {SAMPLE.map(([char, syllable], index) => (zhuyin
        ? <WithZhuyin key={index} syllable={syllable} beforeMark={index === SAMPLE.length - 1}>{char}</WithZhuyin>
        : <ruby key={index} className="mx-0.5">{char}<rt className="pb-0.5 font-sans text-[11px] font-bold leading-none text-ui-muted-strong">{syllable}</rt></ruby>))}
      ！
    </>
  );
}

export interface AppSettingsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onResetProgress: () => void | Promise<void>;
}

export function AppSettingsDrawer({ isOpen, onClose, onResetProgress }: AppSettingsDrawerProps) {
  const characterFont = useAppStore((state) => state.characterFont);
  const appearance = useAppStore((state) => state.appearance);
  const showPinyin = useAppStore((state) => state.showPinyin);
  const readingStyle = useAppStore((state) => state.readingStyle);
  const toneColors = useAppStore((state) => state.toneColors);
  const autoPlayAudio = useAppStore((state) => state.autoPlayAudio);
  const pronunciationRate = useAppStore((state) => state.pronunciationRate);
  const updatePreferences = useAppStore((state) => state.updatePreferences);
  const [isConfirmResetOpen, setIsConfirmResetOpen] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isIos, setIsIos] = useState(false);

  useEffect(() => {
    setIsStandalone(isStandaloneDisplay());
    setIsIos(isIosDevice());
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) return;
    setIsConfirmResetOpen(false);
    setResetError(null);
  }, [isOpen]);

  const handleResetProgress = async () => {
    setIsResetting(true);
    setResetError(null);
    try {
      await onResetProgress();
      setIsConfirmResetOpen(false);
      onClose();
    } catch (error) {
      debugLogger.error('Supabase', 'Learning progress reset failed:', error);
      setResetError('Your progress was not reset. Check your connection and try again.');
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <>
      <Drawer
        isOpen={isOpen}
        onClose={onClose}
        title="Settings"
        tone="canvas"
        size="full"
        mdPlacement="side"
        heightClassName="max-h-[88dvh] md:max-h-full"
      >
            <div className="flex flex-col gap-8 pb-8 text-left">
              <SettingsPageSection title="Appearance">
                <SettingsToggleRow
                  checked={appearance === 'dark'}
                  onClick={(event) => {
                    setToneOrigin(event.clientX || window.innerWidth / 2, event.clientY || window.innerHeight / 2);
                    updatePreferences({ appearance: appearance === 'dark' ? 'light' : 'dark' });
                  }}
                  label="Dark mode"
                  className="border-b-0"
                />
              </SettingsPageSection>

              <SettingsPageSection title="Language">
                <HelpLanguageSetting />
              </SettingsPageSection>

              <StudyReminderSettings />

              <SettingsPageSection title="Characters">
                <CharacterAppearanceSection
                  characterFont={characterFont}
                  onCharacterFontChange={(font) => updatePreferences({ characterFont: font })}
                />
              </SettingsPageSection>

              <SettingsPageSection title="Pronunciation">
                <ReadingStyleSection
                  readingStyle={readingStyle}
                  onReadingStyleChange={(style) => updatePreferences({ readingStyle: style })}
                />
                <p className={cn('mt-3 text-center font-chinese text-2xl text-ui-ink-strong', readingStyle === 'pinyin' && 'leading-[1.9]')}>
                  <SampleSentence />
                </p>
              </SettingsPageSection>

              <SettingsPageSection title="While studying">
                <SettingsToggleRow checked={showPinyin} onClick={() => updatePreferences({ showPinyin: !showPinyin })} label={readingStyle === 'zhuyin' ? 'Zhuyin' : 'Pinyin'} className="border-b-0" />
                <SettingsToggleRow checked={toneColors} onClick={() => updatePreferences({ toneColors: !toneColors })} label="Tone colors" className="border-b-0" />
                <SettingsToggleRow checked={autoPlayAudio} onClick={() => updatePreferences({ autoPlayAudio: !autoPlayAudio })} label="Play audio automatically" className="border-b-0" />
                <div className="px-2 pt-2">
                  <SettingsDropdownPicker
                    label="Speech speed"
                    ariaLabel="Speech speed"
                    value={String(normalizePronunciationRate(pronunciationRate))}
                    options={SPEED_OPTIONS.map(({ value, label }) => ({ value: String(value), label }))}
                    onChange={(value) => updatePreferences({ pronunciationRate: Number(value) })}
                  />
                </div>
              </SettingsPageSection>

              <SettingsPageSection title="Study together">
                <StudyTogetherSettings />
                <BlockedPeople />
              </SettingsPageSection>

              {!isStandalone && (
                <SettingsPageSection title="App">
                  <details className="group px-2">
                    <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-sm py-4 transition-colors hover:text-brand-primary focus-ring [&::-webkit-details-marker]:hidden">
                      <span className="min-w-0">
                        <span className="block text-sm font-black text-ui-ink-strong">Add to Home Screen</span>
                        <span className="mt-0.5 block text-xs font-bold text-ui-muted-strong">Full screen, no browser bar</span>
                      </span>
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ui-hover text-ui-muted-strong transition-transform group-open:rotate-180">
                        <AppIcon name="expand" size={17} />
                      </span>
                    </summary>
                    <p className="border-t-2 border-ui-divider py-3 text-sm font-bold text-ui-ink">
                      {isIos ? 'Tap Share in Safari, then choose Add to Home Screen.' : 'Open your browser menu and choose Install app.'}
                    </p>
                  </details>
                </SettingsPageSection>
              )}

              <SettingsAccountSection onNavigate={onClose} onResetProgress={() => setIsConfirmResetOpen(true)} />
            </div>
      </Drawer>

      {isConfirmResetOpen && (
        <ConfirmationDialog
          title="Reset all learning progress?"
          description="This permanently deletes vocabulary reviews, SRS intervals, lesson progress, and daily history. Your saved words and custom cards stay intact."
          confirmLabel="Reset everything"
          onConfirm={handleResetProgress}
          onCancel={() => {
            setResetError(null);
            setIsConfirmResetOpen(false);
          }}
          isConfirming={isResetting}
          errorMessage={resetError}
        />
      )}
    </>
  );
}
