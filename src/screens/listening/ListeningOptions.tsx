import { PracticeChoiceButton, type PracticeChoiceState } from '../../features/practice';
import type { Flashcard } from '../../data/flashcards';
import { SAMPLE_BOOKS } from '../../data/books';
import { getCardChoiceTarget } from '../../utils/vocabulary/meaningChoices';
import { useChineseLang } from '../../hooks/useChineseLang';
import type { ListeningChoiceType } from '../../store/useAppStore';
import { useChoiceText } from '../../lib/widgets';

type CourseBook = (typeof SAMPLE_BOOKS)[number];

interface ListeningOptionsProps {
  options: string[];
  selectedOption: string | null;
  onSelect: (opt: string) => void;
  isChecked: boolean;
  currentCard: Flashcard;
  activeBook: CourseBook;
  choiceType?: ListeningChoiceType;
}

export function ListeningOptions({
  options,
  selectedOption,
  onSelect,
  isChecked,
  currentCard,
  activeBook,
  choiceType = 'meaning',
}: ListeningOptionsProps) {
  const chineseLang = useChineseLang();
  const choiceText = useChoiceText(choiceType);
  const correctTarget = getCardChoiceTarget(currentCard, choiceType);

  return (
    <div className="flex flex-col gap-3 w-full">
      {options.map((opt, i) => {
        const isSelected = selectedOption === opt;
        const isCorrectOption = opt === correctTarget;

        let state: PracticeChoiceState = 'idle';
        if (isSelected && !isChecked) {
          state = 'selected';
        } else if (isChecked && isCorrectOption) {
          state = 'correct';
        } else if (isChecked && isSelected && !isCorrectOption) {
          state = 'wrong';
        } else if (isChecked) {
          state = 'muted';
        }

        return (
          <PracticeChoiceButton
            key={i}
            index={i}
            state={state}
            aria-pressed={isSelected}
            disabled={isChecked}
            onClick={() => onSelect(opt)}
            selectedClassName={`${activeBook.bg} ${activeBook.accentBorder} ${activeBook.accent}`}
            selectedEdgeColor={activeBook.accentHex}
          >
            <span lang={choiceType === 'hanzi' ? chineseLang : undefined} className={choiceType === 'hanzi' ? 'font-chinese text-2xl font-bold sm:text-3xl' : ''}>
              {choiceText(opt)}
            </span>
          </PracticeChoiceButton>
        );
      })}
    </div>
  );
}
