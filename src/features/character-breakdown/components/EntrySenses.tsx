import { useEffect, useState, type ReactNode } from 'react';
import { LevelTag, Reading, useReadingText, useReadingsInText } from '../../../lib/widgets';
import { useAppStore } from '../../../store/useAppStore';
import { formatPosLabel } from '../../../utils/vocabulary/posLabels';
import { isBoundForm, senseText, type EntryReading, type EntrySense, type WordEntry } from '../../../utils/vocabulary/wordEntry';
import { GoesWith, MoreGrammar, SenseGrammar, SenseSplit } from './EntryUsage';
import { SenseExample } from './SenseExample';
import { ShowMoreButton } from './v3/ShowMoreButton';

/** Dictionary senses shown before "Show all"; course senses always show. */
const DICTIONARY_SENSES_SHOWN = 5;

function SenseItem({ sense, number, simple, speakerId, onOpenWord }: {
  sense: EntrySense;
  number: number;
  simple: boolean;
  speakerId: string;
  onOpenWord: (word: string) => void;
}) {
  const text = useReadingsInText()(senseText(sense, simple));
  return (
    <li className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-2.5 gap-y-1.5">
      <span aria-hidden className="mt-0.5 flex h-6 w-6 items-center justify-center rounded-xs border-2 border-ui-border text-xs font-black text-ui-muted-strong">
        {number}
      </span>
      <div className="flex min-h-6 min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        {sense.ref ? (
          <button
            type="button"
            onClick={() => onOpenWord(sense.ref!.word)}
            className="rounded-xs text-left text-base font-extrabold leading-snug text-brand-primary-text hover:underline focus-ring-inline sm:text-lg"
          >
            {text}
          </button>
        ) : (
          <span className="text-base font-extrabold leading-snug text-ui-ink-strong sm:text-lg">{text}</span>
        )}
        {isBoundForm(sense) && <span className="text-sm font-bold text-ui-muted">only in words</span>}
        {sense.course && <LevelTag bookId={sense.course.bookId} lessonId={sense.course.lessonId} />}
      </div>
      {sense.example && <SenseExample example={sense.example} speakerId={speakerId} />}
      {sense.split && <SenseSplit split={sense.split} speakerId={speakerId} />}
      {sense.grammar && <SenseGrammar links={sense.grammar} />}
    </li>
  );
}

function ReadingSenses({ word, reading, lead, onSelectReading, onOpenWord }: {
  word: string;
  reading: EntryReading;
  lead: boolean;
  onSelectReading: (key: string) => void;
  onOpenWord: (word: string) => void;
}) {
  const simple = useAppStore((state) => state.simpleDefinitions);
  const readingText = useReadingText();
  const [expanded, setExpanded] = useState(false);
  useEffect(() => setExpanded(false), [word, reading.key]);
  const taught = reading.cards.length > 0;
  let number = 0;

  return (
    <div className={`flex min-w-0 flex-col gap-4 ${lead ? '' : 'border-t-2 border-ui-divider pt-5'}`}>
      {!lead && (
        <button
          type="button"
          onClick={() => onSelectReading(reading.key)}
          aria-label={`Show ${word} read ${readingText(reading.pinyin)} first`}
          className="-ml-1 flex w-fit items-center gap-2 rounded-compact px-1 py-0.5 transition-colors hover:bg-ui-hover focus-ring"
        >
          <span className="font-chinese text-2xl leading-none text-ui-ink-strong">{word}</span>
          <span className="text-xl font-black leading-none text-brand-primary-text"><Reading pinyin={reading.pinyin} /></span>
          {reading.cards[0] && <LevelTag bookId={reading.cards[0].bookId} lessonId={reading.cards[0].lessonId} />}
        </button>
      )}
      {reading.groups.map((group, groupIndex) => {
        const label = formatPosLabel(group.pos) ?? (taught ? 'Other meanings' : null);
        const capped = group.pos === null && !expanded && group.senses.length > DICTIONARY_SENSES_SHOWN + 1;
        const senses = capped ? group.senses.slice(0, DICTIONARY_SENSES_SHOWN) : group.senses;
        return (
          <div key={`${group.pos ?? 'dictionary'}-${groupIndex}`} className="flex min-w-0 flex-col gap-3">
            {label && <h3 className="text-xs font-black uppercase tracking-widest text-ui-muted-strong">{label}</h3>}
            <ol className="flex min-w-0 flex-col gap-3">
              {senses.map((sense, senseIndex) => {
                number += 1;
                return (
                  <SenseItem
                    key={`${sense.text}-${senseIndex}`}
                    sense={sense}
                    number={number}
                    simple={simple}
                    speakerId={`${reading.key}-${groupIndex}-${senseIndex}`}
                    onOpenWord={onOpenWord}
                  />
                );
              })}
            </ol>
            {capped && (
              <ShowMoreButton label={`Show all ${group.senses.length}`} onClick={() => setExpanded(true)} />
            )}
            {group.goesWith && <GoesWith partners={group.goesWith} onOpenWord={onOpenWord} />}
          </div>
        );
      })}
      {reading.measureWords.length > 0 && (
        <NoteLine label="Measure word">
          {reading.measureWords.map((measure) => (
            <span key={measure.char} className="inline-flex items-baseline gap-1">
              <span className="font-chinese text-base text-ui-ink">{measure.char}</span>
              {measure.pinyin && <span><Reading pinyin={measure.pinyin} /></span>}
            </span>
          ))}
        </NoteLine>
      )}
      {reading.otherReading && (
        <NoteLine label={reading.otherReading.region}>
          <span className="text-base font-extrabold text-ui-ink"><Reading pinyin={reading.otherReading.pinyin} both /></span>
        </NoteLine>
      )}
    </div>
  );
}

/** A quiet labelled line under a reading's meanings: its measure words, its reading in the other standard. */
function NoteLine({ label, children }: { label: string; children: ReactNode }) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm font-bold text-ui-muted-strong">
      <span className="text-xs font-black uppercase tracking-widest">{label}</span>
      {children}
    </p>
  );
}

/**
 * Every meaning of a word, Pleco style: the lead reading's senses, numbered
 * and grouped by the book's part of speech (the lesson that teaches a sense
 * marked on it, with its example), then each other reading. Readings that only
 * point elsewhere ("used in 嗎啡") share one quiet line at the end.
 */
export function EntrySenses({ entry, leadKey, onSelectReading, onOpenWord }: {
  entry: WordEntry;
  leadKey?: string;
  onSelectReading: (key: string) => void;
  onOpenWord: (word: string) => void;
}) {
  const readingsInText = useReadingsInText();
  const lead = entry.readings.find((reading) => reading.key === leadKey) ?? entry.readings[0];
  if (!lead) return null;
  const others = entry.readings.filter((reading) => reading !== lead && !reading.reference);
  const pointers = entry.readings.filter((reading) => reading !== lead && reading.reference);
  const inlineGrammar = entry.readings.some((reading) => reading.groups.some((group) => group.senses.some((sense) => sense.grammar?.length)));

  return (
    <section aria-label={`Meanings of ${entry.word}`} className="flex min-w-0 flex-col gap-5">
      <ReadingSenses word={entry.word} reading={lead} lead onSelectReading={onSelectReading} onOpenWord={onOpenWord} />
      {others.map((reading) => (
        <ReadingSenses key={reading.key} word={entry.word} reading={reading} lead={false} onSelectReading={onSelectReading} onOpenWord={onOpenWord} />
      ))}
      {entry.grammar.length > 0 && <MoreGrammar word={entry.word} links={entry.grammar} afterInline={inlineGrammar} />}
      {pointers.length > 0 && (
        <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-t-2 border-ui-divider pt-4 text-sm font-bold text-ui-muted-strong">
          {pointers.map((reading) => {
            const sense = reading.groups[0]?.senses[0];
            return (
              <span key={reading.key} className="inline-flex flex-wrap items-baseline gap-1.5">
                <span className="font-black text-brand-primary-text"><Reading pinyin={reading.pinyin} /></span>
                {sense?.ref ? (
                  <button type="button" onClick={() => onOpenWord(sense.ref!.word)} className="rounded-xs hover:underline focus-ring-inline">{readingsInText(senseText(sense))}</button>
                ) : (
                  <span>{sense && readingsInText(senseText(sense))}</span>
                )}
              </span>
            );
          })}
        </p>
      )}
    </section>
  );
}
