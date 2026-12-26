import { SpeakerIcon, TranslationLines, CLOSING_MARK, ReadingUnder, useSyllablesBeside, WithZhuyin } from '../../../lib/widgets';
import { useAppStore } from '../../../store/useAppStore';
import { useAudioPending } from '../../../hooks/useAudioPending';
import { playSentence } from '../../../services/audio/sentenceAudio';
import type { EntryExample } from '../../../utils/vocabulary/wordEntry';

/** Where a separable verb's two halves stand (上英文課 for 上…課): the first place they stand apart. */
function splitHalvesAt(chars: readonly string[], [first, second]: readonly [string, string]): number[] {
  for (const [at, char] of chars.entries()) {
    if (char !== first) continue;
    const end = chars.findIndex((item, index) => index > at + 1 && index <= at + 7 && item === second);
    if (end !== -1) return [at, end];
  }
  return [];
}

/** One example sentence under a meaning: Chinese with its recording, pinyin (unless hidden), English, any credit. */
export function SenseExample({ example, speakerId, splitHalves }: {
  example: EntryExample;
  speakerId: string;
  /** A separable verb's halves to pick out in the Chinese. */
  splitHalves?: readonly [string, string];
}) {
  const characterPreference = useAppStore((state) => state.characterPreference);
  const hideExamplePinyin = useAppStore((state) => state.hideExamplePinyin);
  const speaker = useAudioPending();
  const syllables = useSyllablesBeside(example.chinese, example.pinyin, !hideExamplePinyin);
  const chars = Array.from(example.chinese);
  const halves = splitHalves ? splitHalvesAt(chars, splitHalves) : [];
  return (
    <div className="col-start-2 flex min-w-0 flex-col gap-0.5">
      <div className="flex min-w-0 items-start gap-1">
        <span className="font-chinese text-lg font-bold leading-snug text-ui-ink-strong sm:text-xl">
          {syllables || halves.length > 0 ? (
            <span className={syllables ? 'zy-text' : undefined}>
              {chars.map((char, index) => (
                <WithZhuyin key={index} syllable={syllables?.[index]?.text} beforeMark={CLOSING_MARK.test(chars[index + 1] ?? '')}>
                  {halves.includes(index) ? <span className="text-brand-primary-text">{char}</span> : char}
                </WithZhuyin>
              ))}
            </span>
          ) : example.chinese}
        </span>
        <button
          type="button"
          aria-label={`Play the example sentence ${example.chinese}`}
          onClick={() => { speaker.claim(speakerId); void playSentence(example.chinese, example.audio, characterPreference).catch(() => {}); }}
          className="-my-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-compact text-ui-muted transition-colors hover:bg-ui-hover hover:text-brand-primary focus-ring"
        >
          <SpeakerIcon status={speaker.status(speakerId)} size={16} />
        </button>
      </div>
      <ReadingUnder text={example.chinese} pinyin={example.pinyin} show={!hideExamplePinyin} className="text-sm font-bold leading-snug text-ui-muted-strong" />
      <span className="ui-translation text-sm leading-snug sm:text-base">
        <TranslationLines text={example.english} />
      </span>
      {example.credit && <TatoebaCredit credit={example.credit} />}
    </div>
  );
}

/** Attribution a Tatoeba sentence needs (CC BY): a quiet link to the sentence and its authors. */
function TatoebaCredit({ credit }: { credit: string }) {
  const ids = [...credit.matchAll(/#(\d+)/g)].map((match) => match[1]);
  const authors = [...credit.matchAll(/\(([^)]+)\)/g)].map((match) => match[1]).join(', ');
  const sentenceId = ids[ids.length - 1];
  if (!sentenceId) return null;
  return (
    <a
      href={`https://tatoeba.org/en/sentences/show/${sentenceId}`}
      target="_blank"
      rel="noreferrer"
      title={authors ? `Sentence by ${authors} on Tatoeba (CC BY 2.0 FR)` : 'Sentence from Tatoeba (CC BY 2.0 FR)'}
      className="w-fit rounded-xs text-xs font-bold text-ui-muted hover:underline focus-ring-inline"
    >
      Tatoeba{authors ? ` · ${authors}` : ''}
    </a>
  );
}
