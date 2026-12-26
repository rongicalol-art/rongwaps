import { ContextualChineseText, ReadingUnder, useSyllablesBeside } from '../../../lib/widgets';
import type { GrammarLessonText, GrammarWordToken } from '../../../types/models';
import { splitDialogueText } from '../utils/grammarDialogueLayout';

export function getGrammarText(
  text: GrammarLessonText,
  characterPreference: 'traditional' | 'simplified',
) {
  return characterPreference === 'simplified' && text.simplified
    ? text.simplified
    : text.traditional;
}

interface GrammarTextProps {
  text: GrammarLessonText;
  characterPreference: 'traditional' | 'simplified';
  showPinyin: boolean;
  showTranslation: boolean;
  contextTokens: GrammarWordToken[];
  onOpenWord: (word: string) => void;
}

/** One line of Chinese with its reading: pinyin under it, zhuyin beside the characters. */
function ChineseLine({ text, pinyin, characterPreference, showPinyin, contextTokens, onOpenWord }: {
  text: string;
  pinyin?: string;
} & Pick<GrammarTextProps, 'characterPreference' | 'showPinyin' | 'contextTokens' | 'onOpenWord'>) {
  return (
    <>
      <p className="font-chinese text-xl font-black leading-relaxed text-ui-ink-strong sm:text-2xl">
        <ContextualChineseText
          text={text}
          syllables={useSyllablesBeside(text, pinyin, showPinyin)}
          tokens={contextTokens}
          characterPreference={characterPreference}
          onOpenWord={onOpenWord}
        />
      </p>
      <ReadingUnder as="p" text={text} pinyin={pinyin} show={showPinyin} className="mt-1 text-[13px] font-bold leading-relaxed text-brand-primary-text sm:text-sm" />
    </>
  );
}

export function GrammarText({
  text,
  characterPreference,
  showPinyin,
  showTranslation,
  contextTokens,
  onOpenWord,
}: GrammarTextProps) {
  const dialogue = splitDialogueText(text, characterPreference);

  if (dialogue) {
    return (
      <div className="flex flex-col gap-4">
        {dialogue.turns.map((turn, i) => (
          <div key={i} className="min-w-0">
            <ChineseLine text={turn.raw} pinyin={turn.pinyin} {...{ characterPreference, showPinyin, contextTokens, onOpenWord }} />
            {showTranslation && turn.english && (
              <p className="ui-translation mt-1 text-[15px] sm:text-base">
                {turn.english}
              </p>
            )}
          </div>
        ))}
      </div>
    );
  }

  return (
    <div>
      <ChineseLine text={getGrammarText(text, characterPreference)} pinyin={text.pinyin} {...{ characterPreference, showPinyin, contextTokens, onOpenWord }} />
      {showTranslation && text.english && (
        <p className="ui-translation mt-1.5 text-[15px] sm:text-base">{text.english}</p>
      )}
    </div>
  );
}

