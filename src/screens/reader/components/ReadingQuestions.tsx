import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useInView, useReducedMotion } from 'motion/react';
import { ActionButton, SmartSentence, ReadingUnder, ReadText } from '../../../lib/widgets';
import { PracticeChoiceButton } from '../../../features/practice';
import { useChineseLang } from '../../../hooks/useChineseLang';
import { useNumberKeySelection } from '../../../hooks/useNumberKeySelection';
import { playSentence } from '../../../services/audio/sentenceAudio';
import { useAppStore } from '../../../store/useAppStore';
import type { ReadChinese, ReadingQuestion, ReadingRecord } from '../../../types/models';
import { cn } from '../../../utils/cn';
import { getCharacterForSpeaker } from '../../../utils/lesson/speakerCharacters';
import { isNarratorSpeaker } from '../../../utils/lesson/readingKind';
import { alignSentenceSyllables } from '../../../utils/pinyin/pinyinTones';
import { shuffleItems } from '../../../utils/srs/sessionOrder';
import { ReaderSpeakerAvatar } from './ReaderSpeakerAvatar';

interface ReadingQuestionsProps {
  reading: ReadingRecord;
  questions: readonly ReadingQuestion[];
  characterPreference: 'traditional' | 'simplified';
  showPinyin: boolean;
  /** Recording has played through: the page glides on to the questions. */
  hasFinished: boolean;
}

const reveal = { initial: { opacity: 0, scale: 0.96 }, animate: { opacity: 1, scale: 1 }, transition: { duration: 0.32, ease: [0.16, 1, 0.3, 1] as const } };

/**
 * What the reading said: a few of the book's own questions, one at a time, right after the last line. A wrong answer
 * shakes and stays marked; the right one plays the sentence that says so, with the telling words marked in it.
 */
export function ReadingQuestions({ reading, questions, characterPreference, showPinyin, hasFinished }: ReadingQuestionsProps) {
  const reduceMotion = useReducedMotion();
  const lang = useChineseLang();
  const rate = useAppStore((state) => state.pronunciationRate);
  const setDictionaryWord = useAppStore((state) => state.setDictionaryWord);
  const rootRef = useRef<HTMLElement>(null);
  const proofRef = useRef<HTMLDivElement>(null);
  const inView = useInView(rootRef, { amount: 0.5 });
  const [at, setAt] = useState(0);
  const [missed, setMissed] = useState<number[]>([]);
  const [done, setDone] = useState(false);
  const question = questions[at];
  const options = useMemo(() => shuffleItems([...question.options.keys()]), [question]);
  const textOf = (text: { traditional: string; simplified?: string }) => (characterPreference === 'simplified' && text.simplified ? text.simplified : text.traditional);
  const syllablesOf = (text: ReadChinese) => (showPinyin ? alignSentenceSyllables(textOf(text), text.pinyin) : null);

  useEffect(() => {
    if (hasFinished) rootRef.current?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  }, [hasFinished, reduceMotion]);
  useEffect(() => {
    if (done) proofRef.current?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'nearest' });
  }, [done, reduceMotion]);

  const choose = (option: number) => {
    if (done || missed.includes(option)) return;
    if (option !== question.answer) { setMissed([...missed, option]); return; }
    setDone(true);
    void playSentence(textOf(question.proof), question.proof.audio, characterPreference, rate);
  };
  const next = () => {
    setAt(at + 1);
    setMissed([]);
    setDone(false);
    window.requestAnimationFrame(() => rootRef.current?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' }));
  };
  useNumberKeySelection({ items: options, onSelect: choose, disabled: done || !inView });

  const speaker = reading.paragraphs[question.proof.line]?.speaker ?? '';
  const told = !isNarratorSpeaker(speaker);
  return (
    <section ref={rootRef} aria-label="Questions" className="mt-12 scroll-mt-24 border-t-2 border-ui-divider pt-8">
      <div className="mx-auto flex max-w-xl flex-col gap-4">
        <div className="flex items-baseline justify-between px-1">
          <h2 className="font-sans text-lg font-black text-ui-ink-strong">Questions</h2>
          <span className="font-sans text-sm font-extrabold text-ui-muted-strong">{at + 1} / {questions.length}</span>
        </div>
        <motion.div key={at} initial={at && !reduceMotion ? { opacity: 0 } : false} animate={{ opacity: 1 }} transition={{ duration: 0.18 }} className="flex flex-col gap-4">
          <p className={cn('text-center font-chinese text-[26px] font-bold text-ui-ink-strong', showPinyin ? 'leading-[2]' : 'leading-[1.45]')}>
            <SmartSentence text={textOf(question)} characterPreference={characterPreference} syllables={syllablesOf(question)} onWordClick={setDictionaryWord} />
          </p>
          <div role="group" aria-label="Answers" className="flex flex-col gap-2.5">
            {options.map((option, index) => (
              <PracticeChoiceButton
                key={option}
                index={index}
                disabled={done || missed.includes(option)}
                state={done ? (option === question.answer ? 'correct' : 'muted') : missed.includes(option) ? 'wrong' : 'idle'}
                onClick={() => choose(option)}
              >
                <span lang={lang} className="block font-chinese text-xl font-semibold leading-snug text-ui-ink-strong"><ReadText text={textOf(question.options[option])} pinyin={question.options[option].pinyin} show={showPinyin} /></span>
                <ReadingUnder text={textOf(question.options[option])} pinyin={question.options[option].pinyin} show={showPinyin} className="mt-0.5 block text-sm font-extrabold text-ui-muted-strong" />
              </PracticeChoiceButton>
            ))}
          </div>
          {done && (
            <motion.div ref={proofRef} {...(reduceMotion ? {} : reveal)} className="flex scroll-mb-8 flex-col gap-2">
              <div className="flex items-start gap-2.5">
                {told && <ReaderSpeakerAvatar speaker={speaker} character={getCharacterForSpeaker(speaker)} initial={speaker[0] ?? ''} dotColor="bg-ui-muted-strong" />}
                <div className="min-w-0 rounded-2xl border-2 border-b-4 border-ui-divider border-b-ui-border bg-ui-surface px-3.5 py-2">
                  <p className={cn('font-chinese text-xl font-semibold text-ui-ink-strong', showPinyin ? 'leading-[2.1]' : 'leading-[1.6]')}>
                    <SmartSentence
                      text={textOf(question.proof)}
                      characterPreference={characterPreference}
                      syllables={syllablesOf(question.proof)}
                      highlightTerms={[textOf(question.proof.clue)]}
                      highlightClassName={() => 'bg-feedback-success-surface text-feedback-success-text'}
                      onWordClick={setDictionaryWord}
                    />
                  </p>
                </div>
              </div>
              {at + 1 < questions.length && <ActionButton variant="quiet" size="md" className="self-center" onClick={next}>Next question</ActionButton>}
            </motion.div>
          )}
        </motion.div>
      </div>
    </section>
  );
}
