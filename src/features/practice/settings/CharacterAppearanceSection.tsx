import { ZhuyinColumn } from '../../../lib/widgets';
import type { CharacterFont } from '../../../store/useAppStore';
import type { ReadingStyle } from '../../../utils/pinyin/zhuyin';
import { ChoiceTiles, type ChoiceTile } from './ChoiceTiles';

export interface CharacterAppearanceSectionProps {
  characterFont: CharacterFont;
  onCharacterFontChange: (font: CharacterFont) => void;
}

const FONT_OPTIONS: ReadonlyArray<ChoiceTile<CharacterFont>> = [
  { value: 'huninn', label: 'Rounded 圓體', preview: <span lang="zh-Hant" className="font-chinese-huninn text-[58px] font-normal leading-[1.15] text-ui-ink-strong">學</span> },
  { value: 'kai', label: 'Kai 楷體', preview: <span lang="zh-Hant" className="font-kaiti-tc text-[58px] font-normal leading-[1.15] text-ui-ink-strong">學</span> },
];

/** Character font picker. */
export function CharacterAppearanceSection({ characterFont, onCharacterFontChange }: CharacterAppearanceSectionProps) {
  return <ChoiceTiles className="px-2" label="Character font" value={characterFont} options={FONT_OPTIONS} onChange={onCharacterFontChange} />;
}

const READING_PREVIEW = 'flex h-[66px] flex-col items-center justify-center text-ui-ink-strong';
const READING_OPTIONS: ReadonlyArray<ChoiceTile<ReadingStyle>> = [
  {
    value: 'pinyin',
    label: 'Pinyin',
    preview: (
      <span className={READING_PREVIEW}>
        <span className="text-[15px] font-extrabold leading-none text-ui-ink">xué</span>
        <span lang="zh-Hant" className="font-chinese text-[46px] font-normal leading-[1.1]">學</span>
      </span>
    ),
  },
  {
    value: 'zhuyin',
    label: 'Zhuyin 注音',
    preview: (
      <span className={READING_PREVIEW}>
        <span lang="zh-Hant" className="font-chinese text-[46px] font-normal leading-[1.1]"><span className="zy">學<ZhuyinColumn syllable="xué" /></span></span>
      </span>
    ),
  },
];

/** Pinyin or zhuyin, for every reading in the app. */
export function ReadingStyleSection({ readingStyle, onReadingStyleChange }: {
  readingStyle: ReadingStyle;
  onReadingStyleChange: (style: ReadingStyle) => void;
}) {
  return <ChoiceTiles className="px-2" label="Pronunciation" value={readingStyle} options={READING_OPTIONS} onChange={onReadingStyleChange} />;
}
