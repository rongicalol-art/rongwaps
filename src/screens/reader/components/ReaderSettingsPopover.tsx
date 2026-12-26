import {
  AppIcon,
  SegmentedControl,
  SettingsDropdownPicker,
  SettingsPopover,
  SwitchRow,
  useReadingStyle,
} from '../../../lib/widgets';
import type { ReaderTextSize } from '../../../types/models';
import type { CharacterFont } from '../../../store/useAppStore';

export interface ReaderSettingsPopoverProps {
  textSize: ReaderTextSize;
  onTextSizeChange: (size: ReaderTextSize) => void;
  characterFont?: CharacterFont;
  onCharacterFontChange?: (font: CharacterFont) => void;
  showPinyin: boolean;
  onTogglePinyin: () => void;
  showMeaning: boolean;
  onToggleMeaning: () => void;
  showHoverDefinitions?: boolean;
  onToggleHoverDefinitions?: () => void;
  isSlowAudio: boolean;
  onToggleSlowAudio: () => void;
  size?: 'sm' | 'md' | 'lg';
  iconSize?: number;
}

export function ReaderSettingsPopover({
  textSize,
  onTextSizeChange,
  characterFont,
  onCharacterFontChange,
  showPinyin,
  onTogglePinyin,
  showMeaning,
  onToggleMeaning,
  showHoverDefinitions = true,
  onToggleHoverDefinitions,
  isSlowAudio,
  onToggleSlowAudio,
  size = 'lg',
  iconSize = 25,
}: ReaderSettingsPopoverProps) {
  const zhuyin = useReadingStyle() === 'zhuyin';
  return (
    <SettingsPopover
      size={size}
      icon={<AppIcon name="menu" size={iconSize} />}
      label="Reading settings"
      title="Reading settings"
      panelClassName="space-y-3.5"
    >
      {/* Font Size */}
      <div className="pb-0.5">
        <SettingsDropdownPicker<ReaderTextSize>
          label="Font size"
          ariaLabel="Font size preference"
          value={textSize}
          onChange={onTextSizeChange}
          options={[
            { value: 'normal', label: 'Standard' },
            { value: 'large', label: 'Large' },
            { value: 'extra-large', label: 'Huge' },
          ]}
        />
      </div>

      {characterFont && onCharacterFontChange && (
        <>
          <div className="h-px bg-ui-divider" />
          <div className="space-y-1.5 pb-0.5">
            <span className="block px-1 text-xs font-black uppercase tracking-wider text-ui-muted-strong">
              Character font
            </span>
            <SegmentedControl<CharacterFont>
              value={characterFont}
              onChange={onCharacterFontChange}
              ariaLabel="Character font preference"
              options={[
                { value: 'huninn', label: <span>Rounded</span> },
                { value: 'kai', label: <span>Kai</span> },
              ]}
            />
          </div>
        </>
      )}

      <div className="h-px bg-ui-divider" />

      {/* Reading Aids Toggles */}
      <div role="menu" aria-label="Reading aids" className="flex flex-col gap-1.5">
        <SwitchRow label="Translation" checked={showMeaning} onToggle={onToggleMeaning} />

        <SwitchRow label={zhuyin ? 'Zhuyin' : 'Pinyin'} checked={showPinyin} onToggle={onTogglePinyin} />

        <SwitchRow label="Slow audio" checked={isSlowAudio} onToggle={onToggleSlowAudio} />

        {onToggleHoverDefinitions && (
          <SwitchRow label="Hover Definitions" checked={showHoverDefinitions} onToggle={onToggleHoverDefinitions} />
        )}
      </div>
    </SettingsPopover>
  );
}
