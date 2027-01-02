import { memo, useMemo, useRef, useState, type Ref } from 'react';
import { motion } from 'motion/react';
import type { FixItem, SentenceEntry } from '../../../types/models';
import { useNumberKeySelection } from '../../../hooks/useNumberKeySelection';
import { useWordFlip } from '../../../hooks/useWordFlip';
import { changedKey, correctionOf, sentenceUnits, waysToFix, wordGaps, type SentenceUnit, type WordGap } from '../../../utils/grammar/correctedSentence';
import { matchRepair } from '../../../utils/grammar/grammarPracticeCheck';
import { say } from '../../../utils/interfaceText';
import { cn } from '../../../utils/cn';
import { PracticeChoiceButton, type PracticeChoiceState } from '../../practice';
import { textIn, type PracticeScript } from '../practiceTypes';
import { ExerciseFrame, ExerciseResult } from './ExerciseFrame';
import { NoteText } from './NoteText';
import { useChineseLang } from '../../../hooks/useChineseLang';

interface FixExerciseItemProps {
  ref?: Ref<HTMLLIElement>;
  item: FixItem;
  /** Position on the page, from 0; shown as number + 1. */
  index: number;
  active: boolean;
  script: PracticeScript;
  showPinyin: boolean;
  shortcutsDisabled: boolean;
  onActivate: (index: number) => void;
  /** The sentence is right. */
  onDone: (index: number) => void;
  onReport?: (index: number) => void;
}

const TASK = {
  move: 'Tap the word in the wrong place.',
  swap: 'Tap the wrong word.',
  out: 'Tap the word that doesn’t belong.',
  in: 'Tap the wrong word.',
} as const;

function WordTile({ text, state, onClick, label }: { text: string; state: PracticeChoiceState; onClick?: () => void; label: string }) {
  const zh = useChineseLang();
  return (
    <PracticeChoiceButton compact disabled={!onClick} state={state} onClick={onClick} aria-label={label} className="w-auto" faceClassName="px-2 py-2.5">
      <span lang={zh} className={cn('min-w-5 font-chinese text-lg font-semibold leading-none sm:text-xl', state === 'correct' ? 'text-feedback-success-text' : 'text-ui-ink-strong')}>{text}</span>
    </PracticeChoiceButton>
  );
}

/**
 * Fix the mistake: the sentence is made of word tiles. Tap the word that is wrong: a fine word shakes, the right one
 * lifts. A misplaced word then goes into one of the gaps that open; a wrong word is swapped for one of the tiles
 * under the sentence; a word that does not belong leaves. The words travel, so the correction can be watched.
 */
export const FixExerciseItem = memo(function FixExerciseItem({ ref, item, index, active, script, showPinyin, shortcutsDisabled, onActivate, onDone, onReport }: FixExerciseItemProps) {
  const zh = useChineseLang();
  const kind = correctionOf(item);
  const rootRef = useRef<HTMLDivElement>(null);
  const ways = useMemo(() => waysToFix(item), [item]);
  /** The repair the learner is making. */
  const [way, setWay] = useState(ways[0]);
  const [step, setStep] = useState<'find' | 'place' | 'done'>('find');
  const [message, setMessage] = useState('');
  const misses = useRef(0);
  const capture = useWordFlip(rootRef, step);
  const done = step === 'done';
  const answering = active && !done;
  const units = sentenceUnits(way, done ? 'right' : 'wrong');
  const gaps = step === 'place' && kind === 'move' ? wordGaps(way) : [];

  const go = (next: typeof step) => { capture(next === 'done'); setStep(next); };
  const finish = () => {
    go('done');
    setMessage('');
    onDone(index);
  };
  const shake = (key: string) => {
    rootRef.current?.querySelector<HTMLElement>(`[data-shake="${key}"]`)
      ?.animate([{ transform: 'none' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'none' }], { duration: 320, easing: 'ease-out' });
  };
  const tapWord = (unit: SentenceUnit) => {
    if (done) return;
    if (step === 'place') {
      if (unit.changed) { go('find'); setMessage(''); return; }
      shake(unit.key);
      setMessage(say(kind === 'move' ? 'Now tap a gap.' : 'Now pick a word below.'));
      return;
    }
    const repair = ways.find(({ wrongAt }) => wrongAt === unit.at);
    if (repair) {
      if (kind === 'out') { finish(); return; }
      setWay(repair);
      go('place');
      setMessage(say(kind === 'move' ? 'Yes, that one. Where should it go?' : 'Yes, that one. What should it be?'));
      return;
    }
    // The first miss leaves room to look again; from the second on, the rule helps.
    misses.current += 1;
    shake(unit.key);
    setMessage(`${textIn(unit.word, script)} ${say('is fine there.')} ${misses.current > 1 ? item.hint : say('Try another word.')}`);
  };
  const tapGap = (gap: WordGap) => {
    if (gap.to === way.rightAt) { finish(); return; }
    shake(changedKey(way, 'wrong'));
    setMessage(`${say('Not there.')} ${item.hint}`);
  };
  const tapTile = (tile: SentenceEntry) => {
    if (item.rightAt !== undefined && tile.traditional === item.right[item.rightAt].traditional) { finish(); return; }
    shake(tile.traditional);
    setMessage(matchRepair(item.repairs, { order: [tile.traditional] })?.note ?? item.hint);
  };

  const tiles = step === 'place' && kind === 'swap' ? item.tiles ?? [] : [];
  const keys = { disabled: !answering || shortcutsDisabled };
  useNumberKeySelection({ items: step === 'find' ? units : [], onSelect: tapWord, ...keys });
  useNumberKeySelection({ items: gaps, onSelect: tapGap, ...keys });
  useNumberKeySelection({ items: tiles, onSelect: tapTile, ...keys });

  const gapButton = (unit: SentenceUnit, side: WordGap['side']) => {
    const at = gaps.findIndex((gap) => gap.unit === unit.key && gap.side === side);
    return at >= 0 && (
      <motion.button
        type="button"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, transition: { duration: 0.2, delay: 0.1 } }}
        onClick={() => tapGap(gaps[at])}
        aria-label={`Put it ${side} ${textIn(unit.word, script)}`}
        // The dashed slot is slim; the tap area reaches over the edges of its neighbours.
        className="relative mx-px h-11 w-4 shrink-0 rounded-xs border-2 border-dashed border-brand-primary bg-brand-primary-soft outline-none before:absolute before:-inset-x-3 before:-inset-y-2 before:z-10 focus-ring"
      />
    );
  };
  const mark = (entry: { key: string; text: SentenceEntry }) => (
    <span key={entry.key} data-word={entry.key} lang={zh} className="self-center font-chinese text-xl font-semibold text-ui-ink-strong">{textIn(entry.text, script)}</span>
  );

  return (
    <ExerciseFrame ref={ref} index={index} answering={answering} finished={done} correct={done} onActivate={onActivate} task={item.prompt ?? say(TASK[kind])}>
      {/* A misplaced word shows by itself; which word is wrong depends on what the sentence should say. */}
      {kind !== 'move' && <p className="col-[2/4] row-start-2 text-base font-bold leading-snug text-ui-muted-strong sm:text-lg">“{item.result.english}”</p>}
      <div ref={rootRef} className="relative col-[2/4] row-start-3 min-w-0">
        <div role="group" aria-label="The sentence" className="flex flex-wrap items-center gap-x-1 gap-y-3 pt-4">
          {units.map((unit) => {
            const lifted = unit.changed && step === 'place';
            const text = textIn(unit.word, script);
            return (
              // A gap and a mark stay with their word, so no row starts or ends with one alone.
              <span key={unit.key} className="inline-flex items-center gap-x-1">
                {gapButton(unit, 'before')}
                {unit.before.map(mark)}
                <span
                  data-word={unit.key}
                  data-changed={unit.changed ? '' : undefined}
                  className={cn('inline-block transition-transform duration-200 ease-out motion-reduce:transition-none', lifted && '-translate-y-2.5 -rotate-3')}
                >
                  <span data-shake={unit.key} className="inline-block">
                    <WordTile
                      text={text}
                      label={lifted ? `Put ${text} back` : `Fix ${text}`}
                      state={done ? 'correct' : lifted ? 'selected' : 'idle'}
                      onClick={done ? undefined : () => tapWord(unit)}
                    />
                  </span>
                </span>
                {gapButton(unit, 'after')}
                {unit.after.map(mark)}
              </span>
            );
          })}
        </div>

        {tiles.length > 0 && (
          <div role="group" aria-label="Word choices" className="mt-5 flex flex-wrap gap-2.5 sm:gap-3">
            {tiles.map((tile) => (
              <span
                key={tile.traditional}
                data-word={tile.traditional === item.right[item.rightAt ?? 0].traditional ? changedKey(item, 'right') : undefined}
                className="inline-block"
              >
                <span data-shake={tile.traditional} className="inline-block">
                  <WordTile text={textIn(tile, script)} label={`Use ${textIn(tile, script)}`} state="idle" onClick={() => tapTile(tile)} />
                </span>
              </span>
            ))}
          </div>
        )}

        <div aria-live="polite" className="mt-3 text-base leading-snug sm:text-lg">
          {done
            ? <p className="font-extrabold text-ui-ink"><b className="font-black text-feedback-success-text">{say('Right.')}</b> <NoteText>{item.successNote}</NoteText></p>
            : message && <p className="font-extrabold text-ui-muted-strong"><NoteText>{message}</NoteText></p>}
        </div>
        {done && <ExerciseResult sentence={item.result} script={script} showPinyin={showPinyin} showEnglish={kind === 'move'} onReport={onReport && (() => onReport(index))} />}
      </div>
    </ExerciseFrame>
  );
});
