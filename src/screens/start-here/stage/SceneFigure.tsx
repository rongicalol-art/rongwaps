import { useChineseLang } from '../../../hooks/useChineseLang';
import { cn } from '../../../utils/cn';
import type { FullCard } from '../data/card';
import { letters } from './WordFigure';

const PICTURES = {
  hello: new URL('../../../assets/images/readings/b1l01-r02-names-and-countries-v6.webp', import.meta.url).href,
  classmate: new URL('../../../assets/images/readings/b1l01-r01-new-classmate-v8.webp', import.meta.url).href,
};

/** A picture of Lesson 1 and what is said in it. A second line joins the first, like the talk it is. */
export function SceneFigure({ picture = 'hello', cards, on, onPlay }: { picture?: keyof typeof PICTURES; cards: readonly FullCard[]; on: number; onPlay: (index: number) => void }) {
  const chineseLang = useChineseLang();
  const isTalk = cards.length > 1;
  return (
    <div className="flex h-full w-full flex-col">
      <img src={PICTURES[picture]} alt="" className="aspect-video w-full shrink-0 border-b-2 border-ui-border" />
      <div className={cn('sh-fit flex min-h-0 flex-1 flex-col justify-center gap-[4cqh] px-5', isTalk ? 'items-start' : 'items-center')}>
        {cards.map((card, index) => (
          <button key={index} type="button" onClick={() => onPlay(index)} disabled={index > on}
            className={cn('flex flex-col rounded-compact transition-opacity duration-300 focus-ring', isTalk ? 'items-start text-left' : 'items-center text-center', index > on ? 'opacity-0' : index < on && 'opacity-55')}>
            <span translate="no" className={cn('font-extrabold leading-tight text-ui-ink-strong', isTalk ? 'sh-talk-reading' : 'sh-reading')}>{card.pinyin}</span>
            <span lang={chineseLang} className={cn('font-chinese font-bold leading-tight text-ui-ink-strong', isTalk ? 'sh-talk' : 'sh-hanzi')} style={letters(card.hanzi)}>{card.hanzi}</span>
            <span className={cn('font-bold text-ui-muted-strong', isTalk ? 'sh-talk-reading' : 'sh-meaning')}>{card.meaning}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
