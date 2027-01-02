import { memo, type Ref } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ContextualChineseText } from '../../../lib/widgets';
import type { GrammarWordToken, PracticeLine, PracticeSentence, SlotBuildItem } from '../../../types/models';
import { practiceSlots } from '../../../utils/grammar/grammarPracticeCheck';
import { cn } from '../../../utils/cn';
import { LEADING_CLOSING, textIn, type PracticeScript } from '../practiceTypes';
import { BookBlank, type BookBlankState } from './BookBlank';
import { ExerciseFrame, ExerciseResult, LINE_SIZE, SHAKE } from './ExerciseFrame';
import { NoteText } from './NoteText';
import { PracticeScene } from './PracticeScene';
import { PracticeTileButton } from './PracticeTileButton';
import { VoiceMessage } from './VoiceMessage';

export interface ExerciseItemState {
  /** Slot id → tile index. */
  placed: Record<string, number>;
  status: 'idle' | 'checking' | 'wrong' | 'correct' | 'revealed';
  tries: number;
  /** Slots shown wrong after a check. */
  wrong: string[];
  note?: string;
  sentence?: PracticeSentence;
}

interface ExerciseItemProps {
  ref?: Ref<HTMLLIElement>;
  item: SlotBuildItem;
  /** Position on the page, from 0; shown as number + 1. */
  index: number;
  state: ExerciseItemState;
  active: boolean;
  script: PracticeScript;
  showPinyin: boolean;
  contextTokens: GrammarWordToken[];
  onOpenWord: (word: string) => void;
  onActivate: (index: number) => void;
  onPlace: (index: number, tile: number) => void;
  onTakeBack: (index: number, slotId: string) => void;
  /** Tell the owner something is wrong with this item; shown once the item is done. */
  onReport?: (index: number) => void;
}

/**
 * One numbered fill-the-blank item: its lines with blanks, the book picture beside it, and (while active) its words. A
 * listening item has a recording to play instead of printed text around the line.
 * Memoised: answering one item re-renders only that item.
 */
export const ExerciseItem = memo(function ExerciseItem({
  ref, item, index, state, active, script, showPinyin, contextTokens, onOpenWord, onActivate, onPlace, onTakeBack, onReport,
}: ExerciseItemProps) {
  const reduceMotion = useReducedMotion();
  const slots = practiceSlots(item);
  const finished = state.status === 'correct' || state.status === 'revealed';
  const answering = active && !finished;
  const editable = answering && state.status === 'idle';
  const nextSlot = editable ? slots.find((slot) => state.placed[slot.id] === undefined)?.id : undefined;
  const dialogue = item.lines.some((line) => line.speaker);
  // The speaker column fits the longest label and its colon: A and B, or a role the book prints (先生, 大學生).
  const speakerEms = Math.max(2, ...item.lines.map((line) => (line.speaker ? [...textIn(line.speaker, script)].length + 1 : 0)));
  const used = new Set(Object.values(state.placed));
  const bank = item.tiles.map((_, tile) => tile).filter((tile) => !used.has(tile));
  const textOf = (tile: number) => textIn(item.tiles[tile], script);

  // The picture comes first on phone (as in the book) and sits beside the lines on wider screens.
  // A row of people always goes above. Columns are explicit ranges: `cn` drops a start when a span follows it.
  const scene = item.scene;
  const above = scene?.type === 'cast' || scene?.type === 'change';
  const layout = item.listen
    ? { badge: 'row-start-1', body: 'col-[2/4] row-start-3', bank: 'col-[2/4] row-start-4' }
    : !scene
    ? { badge: 'row-start-1', body: 'col-[2/4] row-start-1', bank: 'col-[2/4] row-start-2' }
    : above
      ? { badge: 'row-start-2', scene: 'col-[2/4] row-start-1 mb-4 max-w-md', body: 'col-[2/4] row-start-2', bank: 'col-[2/4] row-start-3' }
      : {
        badge: 'row-start-2 sm:row-start-1',
        scene: 'col-[2/4] row-start-1 mb-4 w-full max-w-80 sm:col-[3/4] sm:row-span-2 sm:mb-0 sm:w-60',
        body: 'col-[2/4] row-start-2 sm:col-[2/3] sm:row-start-1',
        bank: 'col-[2/4] row-start-3 sm:col-[2/3] sm:row-start-2',
      };

  const blankState = (slotId: string): BookBlankState => {
    if (state.placed[slotId] === undefined) return slotId === nextSlot ? 'next' : 'empty';
    if (state.status === 'correct') return 'correct';
    if (state.status === 'revealed') return 'revealed';
    if (state.status === 'wrong' && state.wrong.includes(slotId)) return 'wrong';
    return 'filled';
  };

  // A closing mark never wraps alone: it stays with the blank before it.
  const renderLine = (line: PracticeLine) => line.segments.map((segment, at) => {
    if (segment.type === 'text') {
      const full = textIn(segment, script);
      const text = line.segments[at - 1]?.type === 'slot' ? full.replace(LEADING_CLOSING, '') : full;
      return text && <ContextualChineseText key={at} wordClassName="font-chinese font-semibold" text={text} tokens={contextTokens} characterPreference={script} onOpenWord={onOpenWord} />;
    }
    const tile = state.placed[segment.id];
    // A build line: the words placed so far, then one long blank for the rest of its blanks.
    const before = line.segments[at - 1];
    if (item.free && tile === undefined && before?.type === 'slot' && state.placed[before.id] === undefined) return null;
    let end = at;
    if (item.free && tile === undefined) while (line.segments[end + 1]?.type === 'slot') end += 1;
    const next = line.segments[end + 1];
    const closing = next?.type === 'text' ? textIn(next, script).match(LEADING_CLOSING)?.[0] : undefined;
    const blank = (
      <BookBlank
        key={segment.id}
        state={blankState(segment.id)}
        quiet={!answering}
        narrow={slots.length >= 4}
        long={item.free && tile === undefined && (end > at || before?.type === 'slot') ? end - at + 1 : undefined}
        word={tile === undefined ? undefined : { text: textOf(tile), onTakeBack: editable ? () => onTakeBack(index, segment.id) : undefined }}
      />
    );
    return closing ? <span key={segment.id} className="whitespace-nowrap">{blank}{closing}</span> : blank;
  });

  return (
    <ExerciseFrame
      ref={ref}
      index={index}
      answering={answering}
      finished={finished}
      correct={state.status === 'correct'}
      onActivate={onActivate}
      numberRow={layout.badge}
      task={item.listen && item.prompt}
    >
      {item.listen && <div className="col-[2/4] row-start-2 mb-3 mt-1"><VoiceMessage clip={item.listen.clip} who={item.listen.who} /></div>}

      <motion.div animate={state.status === 'wrong' && !reduceMotion ? SHAKE : { x: 0 }} className={cn('min-w-0', layout.body)}>
        {item.lines.map((line, at) => (
          <p key={at} className={cn('flex items-baseline font-chinese font-semibold text-ui-ink-strong', LINE_SIZE, 'leading-[1.75]')}>
            {line.speaker && <span style={{ width: `${speakerEms}em` }} className="shrink-0 whitespace-nowrap font-sans text-[0.75em] font-black text-ui-muted">{textIn(line.speaker, script)}:</span>}
            <span className="min-w-0">{renderLine(line)}</span>
          </p>
        ))}
        {(state.note || state.sentence) && (
          <div style={dialogue ? { paddingLeft: `${speakerEms * 0.75}em` } : undefined} className={LINE_SIZE}>
            {state.note && (
              <p className={cn('mt-1 text-base font-extrabold leading-snug sm:text-lg', state.status === 'revealed' ? 'text-ui-ink' : 'text-feedback-danger-text')}><NoteText>{state.note}</NoteText></p>
            )}
            {state.sentence && <ExerciseResult sentence={state.sentence} script={script} showPinyin={showPinyin} onReport={onReport && finished ? () => onReport(index) : undefined} />}
          </div>
        )}
      </motion.div>

      {scene && (
        <div className={cn('self-start', layout.scene)}>
          <PracticeScene
            scene={scene}
            arrived={finished}
            renderChinese={(text) => <ContextualChineseText wordClassName="font-chinese font-semibold" text={textIn(text, script)} tokens={contextTokens} characterPreference={script} onOpenWord={onOpenWord} />}
          />
        </div>
      )}

      {answering && (
        <div
          role="group"
          aria-label="Word choices"
          className={cn('mt-4 flex flex-wrap gap-2.5 sm:mt-5 sm:gap-3', layout.bank)}
        >
          {bank.map((tile) => (
            <PracticeTileButton
              key={tile}
              tile={item.tiles[tile]}
              script={script}
              disabled={!editable}
              slim
              onClick={() => onPlace(index, tile)}
            />
          ))}
        </div>
      )}
    </ExerciseFrame>
  );
});
