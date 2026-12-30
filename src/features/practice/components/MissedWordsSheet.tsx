import type { Flashcard } from '../../../data/flashcards';
import { useAudioPending } from '../../../hooks/useAudioPending';
import { useChineseLang } from '../../../hooks/useChineseLang';
import { ActionButton, Drawer, SpeakerIcon, Reading, useReadingsInText } from '../../../lib/widgets';
import { audioService } from '../../../services/audioService';
import { useAppStore } from '../../../store/useAppStore';
import { cn } from '../../../utils/cn';
import { getCardMeaning } from '../../../utils/vocabulary/meaningChoices';

interface MissedWordsSheetProps {
  open: boolean;
  title: string;
  cards: readonly Flashcard[];
  onClose: () => void;
  onReview: () => void;
  zIndexClassName?: string;
}

/** The end screen's missed words: tap one to hear it, or review them all. A bottom sheet on phones, a side panel above. */
export function MissedWordsSheet({ open, title, cards, onClose, onReview, zIndexClassName }: MissedWordsSheetProps) {
  const simpleDefinitions = useAppStore((state) => state.simpleDefinitions);
  const rate = useAppStore((state) => state.pronunciationRate);
  const speaker = useAudioPending();
  const chineseLang = useChineseLang();
  const readingsInText = useReadingsInText();
  const leave = (next: () => void) => {
    audioService.stop();
    next();
  };
  return (
    <Drawer
      isOpen={open}
      onClose={() => leave(onClose)}
      title={title}
      closeLabel="Close the word list"
      mdPlacement="side"
      phoneSheet
      heightClassName="max-h-[85dvh]"
      zIndexClassName={zIndexClassName}
      contentClassName="flex flex-col px-0 !pb-0"
    >
      <ul className="flex-1 px-4 pt-1">
        {cards.map((card) => (
          <li key={card.id}>
            <button
              type="button"
              onClick={() => { speaker.claim(card.id); void audioService.playCard(card, rate).catch(() => undefined); }}
              className="flex min-h-15 w-full items-center gap-3 rounded-compact px-2 py-2 text-left transition-colors hover:bg-ui-hover focus-ring-inline"
            >
              <span lang={chineseLang} className={cn('w-28 shrink-0 font-chinese leading-tight text-ui-ink-strong', Array.from(card.front).length > 4 ? 'text-lg' : 'text-2xl')}>{card.front}</span>
              <span className="min-w-0 flex-1">
                {card.pinyin && <span className="block text-sm font-bold leading-tight text-ui-muted-strong"><Reading pinyin={card.pinyin} /></span>}
                <span translate="no" className="block text-sm font-bold leading-snug text-ui-ink">{readingsInText(getCardMeaning(card, simpleDefinitions))}</span>
              </span>
              <SpeakerIcon status={speaker.status(card.id)} size={20} className="shrink-0 text-brand-primary" />
            </button>
          </li>
        ))}
      </ul>
      <div className="sticky bottom-0 bg-ui-surface px-6 pb-sheet-safe pt-3">
        <ActionButton size="lg" fullWidth onClick={() => leave(onReview)}>
          Review {cards.length} {cards.length === 1 ? 'word' : 'words'}
        </ActionButton>
      </div>
    </Drawer>
  );
}
