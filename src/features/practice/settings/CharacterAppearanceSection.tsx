import type { ReactNode } from 'react';
import { ZhuyinColumn } from '../../../lib/widgets';
import type { CharacterFont } from '../../../store/useAppStore';
import { cn } from '../../../utils/cn';
import type { ReadingStyle } from '../../../utils/pinyin/zhuyin';

interface TileOption<T extends string> { value: T; label: string; preview: ReactNode }

/** A choice you can see: two tactile tiles, each previewing 學 its own way. */
function PreviewTiles<T extends string>({ label: groupLabel, value: current, options, onChange }: {
  label: string;
  value: T;
  options: ReadonlyArray<TileOption<T>>;
  onChange: (value: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={groupLabel} className="grid grid-cols-2 gap-3 px-2">
      {options.map(({ value, label, preview }) => {
        const isSelected = current === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={isSelected}
            onClick={() => onChange(value)}
            className={cn(
              'flex flex-col items-center gap-0.5 rounded-control border-2 border-b-[length:var(--depth-md)] px-2.5 pb-3 pt-3.5 outline-none transition-colors focus-ring',
              isSelected
                ? 'border-brand-primary border-b-brand-primary-edge bg-brand-primary-soft'
                : 'border-ui-border bg-ui-surface hover:bg-ui-hover',
            )}
          >
            {preview}
            <span className={cn('text-sm font-bold', isSelected ? 'text-brand-primary-text' : 'text-ui-muted-strong')}>{label}</span>
          </button>
        );
      })}
    </div>
  );
}

export interface CharacterAppearanceSectionProps {
  characterFont: CharacterFont;
  onCharacterFontChange: (font: CharacterFont) => void;
}

const FONT_OPTIONS: ReadonlyArray<TileOption<CharacterFont>> = [
  { value: 'huninn', label: 'Rounded 圓體', preview: <span className="font-chinese-huninn text-[58px] font-normal leading-[1.15] text-ui-ink-strong">學</span> },
  { value: 'kai', label: 'Kai 楷體', preview: <span className="font-kaiti-tc text-[58px] font-normal leading-[1.15] text-ui-ink-strong">學</span> },
];

/** Character font picker. */
export function CharacterAppearanceSection({ characterFont, onCharacterFontChange }: CharacterAppearanceSectionProps) {
  return <PreviewTiles label="Character font" value={characterFont} options={FONT_OPTIONS} onChange={onCharacterFontChange} />;
}

const READING_PREVIEW = 'flex h-[66px] flex-col items-center justify-center text-ui-ink-strong';
const READING_OPTIONS: ReadonlyArray<TileOption<ReadingStyle>> = [
  {
    value: 'pinyin',
    label: 'Pinyin',
    preview: (
      <span className={READING_PREVIEW}>
        <span className="text-[15px] font-extrabold leading-none text-ui-ink">xué</span>
        <span className="font-chinese text-[46px] font-normal leading-[1.1]">學</span>
      </span>
    ),
  },
  {
    value: 'zhuyin',
    label: 'Zhuyin 注音',
    preview: (
      <span className={READING_PREVIEW}>
        <span className="font-chinese text-[46px] font-normal leading-[1.1]"><span className="zy">學<ZhuyinColumn syllable="xué" /></span></span>
      </span>
    ),
  },
];

/** Pinyin or zhuyin, for every reading in the app. */
export function ReadingStyleSection({ readingStyle, onReadingStyleChange }: {
  readingStyle: ReadingStyle;
  onReadingStyleChange: (style: ReadingStyle) => void;
}) {
  return <PreviewTiles label="Pronunciation" value={readingStyle} options={READING_OPTIONS} onChange={onReadingStyleChange} />;
}
