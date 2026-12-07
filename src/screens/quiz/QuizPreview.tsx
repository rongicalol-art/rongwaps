import { landQuizLaunch } from './quizShuffle';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Flashcard } from '../../data/flashcards';
import { SAMPLE_BOOKS } from '../../data/books';
import { FeedbackBottomBar, SessionComplete, StreakMoment } from '../../features/practice';
import { ChallengeResult } from '../../features/social';
import type { ChallengeLink } from '../../../shared/challenge';
import { buildMeasureWordChoices, buildWordTiles, createQuizRng, parseMeasureWord } from '../../utils/vocabulary/quizDirector';
import { cn } from '../../utils/cn';
import { MeasureWordFollowUp } from './formats/MeasureWordFollowUp';
import { PairMatch } from './formats/PairMatch';
import { PickOne, type PickChoice, type PickPrompt } from './formats/PickOne';
import { PinyinType } from './formats/PinyinType';
import { WordBuild } from './formats/WordBuild';
import { CardsDone, ReviewDealIntro, CARD_SURFACE_CLASS } from '../flashcard';
import { QuizShell } from './QuizShell';
import { useReviewTone } from '../../hooks/useReviewTone';
import { ActionButton, AudioPreparation, ResumeDialog, ScreenHeader, WorkspaceWindow } from '../../lib/widgets';
import { RESUME_ICON, resumeCopy, resumeDetail, resumeProgress, type ResumeState } from '../../utils/srs/resumeState';

/**
 * DEV-only gallery (debug window, Ctrl+Shift+0): Cards done and the quiz picker, every quiz question type, the feedback bar and Session complete,
 * rendered with fake words. Nothing here touches the store, SRS or sync, so screens can be checked freely.
 */

const word = (id: string, front: string, pinyin: string, back: string, simple?: string): Flashcard => ({ id: `preview-${id}`, bookId: 1, lessonId: 1, front, pinyin, back, simple });
const WORDS = [
  word('1', '老師', 'lǎoshī', 'teacher'),
  word('2', '學生', 'xuéshēng', 'student'),
  word('3', '漂亮', 'piàoliang', 'pretty; beautiful', 'pretty'),
  word('4', '朋友', 'péngyǒu', 'friend'),
  word('5', '書', 'shū', 'book (M: 本běn)'),
  word('6', '中國', 'Zhōngguó', 'China'),
  word('7', '台灣', 'Táiwān', 'Taiwan'),
  word('8', '大家', 'dàjiā', 'everyone'),
];
const [TEACHER, STUDENT, PRETTY, FRIEND, BOOK, CHINA, TAIWAN, EVERYONE] = WORDS;
const SESSION_WORDS = ['新', '同學', '她', '誰', '叫', '漂亮', '英國', '中國', '台灣', '什麼', '名字', '姓', '老師', '你好', '我', '你', '他', '是', '很'];

type PreviewKey = 'challenge-won' | 'challenge-lost' | 'challenge-tied' | 'streak-rest' | 'streak-remind' | 'streak-remind-sunday' | 'audio-loading' | 'audio-error' | 'quiz-review' | 'review-deal' | 'cards-done' | 'pick-meaning' | 'listen' | 'pick-hanzi' | 'type-pinyin' | 'pair-match' | 'sound-match' | 'word-build' | 'measure' | 'match-miss' | 'end-perfect' | 'end-hard' | 'end-missed' | 'end-missed-one' | 'end-missed-many' | 'streak-1' | 'streak-6' | 'streak-100' | 'resume-cards' | 'resume-review' | 'resume-quiz';
const PREVIEWS: Array<{ key: PreviewKey; label: string }> = [
  { key: 'audio-loading', label: 'Audio: downloading' },
  { key: 'audio-error', label: 'Audio: failed → retry' },
  { key: 'quiz-review', label: 'Quiz → review quiz' },
  { key: 'review-deal', label: 'Review → card' },
  { key: 'cards-done', label: 'Cards done → pick a quiz' },
  { key: 'pick-meaning', label: 'Pick the meaning' },
  { key: 'listen', label: 'Listen' },
  { key: 'pick-hanzi', label: 'Pick the character' },
  { key: 'type-pinyin', label: 'Type pinyin' },
  { key: 'pair-match', label: 'Pair match' },
  { key: 'sound-match', label: 'Sound match' },
  { key: 'word-build', label: 'Build the word' },
  { key: 'measure', label: 'Measure-word bonus' },
  { key: 'match-miss', label: 'Bar: match missed' },
  { key: 'end-perfect', label: 'End: perfect' },
  { key: 'end-hard', label: 'End: perfect, hard words' },
  { key: 'end-missed', label: 'End: 5 missed' },
  { key: 'end-missed-one', label: 'End: 1 missed' },
  { key: 'end-missed-many', label: 'End: 24 missed' },
  { key: 'challenge-won', label: 'Challenge: won' },
  { key: 'challenge-lost', label: 'Challenge: lost' },
  { key: 'challenge-tied', label: 'Challenge: tie' },
  { key: 'streak-1', label: 'Streak: first day' },
  { key: 'streak-6', label: 'Streak: 5 → 6' },
  { key: 'streak-rest', label: 'Streak: after a rest day' },
  { key: 'streak-100', label: 'Streak: 99 → 100' },
  { key: 'streak-remind', label: 'Streak: reminder offer' },
  { key: 'streak-remind-sunday', label: 'Streak: reminder offer (Sunday)' },
  { key: 'resume-cards', label: 'Resume: cards' },
  { key: 'resume-review', label: 'Resume: review' },
  { key: 'resume-quiz', label: 'Resume: quiz' },
];
const END_MISSED: Partial<Record<PreviewKey, Flashcard[]>> = {
  'end-hard': WORDS.slice(0, 3),
  'end-missed': WORDS.slice(0, 5),
  'end-missed-one': WORDS.slice(0, 1),
  'end-missed-many': Array.from({ length: 24 }, (_, i) => ({ ...WORDS[i % WORDS.length], id: `preview-many-${i}`, ...(i === 2 ? { front: '有（一）點（兒）', pinyin: 'yǒuyìdiǎnr', back: 'a little; somewhat; a bit too (for something you don’t like)' } : {}) })),
};
const PICK: Partial<Record<PreviewKey, { card: Flashcard; options: Flashcard[]; prompt: PickPrompt; choice: PickChoice }>> = {
  'pick-meaning': { card: PRETTY, options: [FRIEND, PRETTY, TEACHER], prompt: 'hanzi', choice: 'meaning' },
  listen: { card: STUDENT, options: [STUDENT, CHINA, FRIEND], prompt: 'audio', choice: 'meaning' },
  'pick-hanzi': { card: CHINA, options: [TAIWAN, CHINA, BOOK], prompt: 'meaning', choice: 'hanzi' },
};

const PreviewStage: React.FC<{ previewKey: PreviewKey }> = ({ previewKey }) => {
  const book = SAMPLE_BOOKS[0];
  const [status, setStatus] = useState<'idle' | 'correct' | 'wrong'>(previewKey === 'match-miss' ? 'wrong' : 'idle');
  const [buildReady, setBuildReady] = useState(false);
  const buildCheck = useRef<(() => void) | null>(null);
  const answer = (correct: boolean) => setStatus(correct ? 'correct' : 'wrong');
  const noop = () => {};
  const isChecked = status !== 'idle';

  if (previewKey === 'audio-loading' || previewKey === 'audio-error') return <AudioPreparationPreview failed={previewKey === 'audio-error'} />;

  if (previewKey === 'quiz-review') return <QuizReviewPreview />;

  if (previewKey === 'review-deal') return <ReviewDealPreview />;

  if (previewKey === 'cards-done') return <CardsDonePreview />;

  if (previewKey.startsWith('resume-')) {
    const state: ResumeState = previewKey === 'resume-review'
      ? { kind: 'review', mode: 'flashcards', position: 2, left: 5, keys: [] }
      : { kind: previewKey === 'resume-quiz' ? 'quiz' : 'cards', mode: previewKey === 'resume-quiz' ? 'quiz' : 'flashcards', position: 12, keys: [] };
    const copy = resumeCopy(state);
    return <ResumeDialog title={copy.title} detail={resumeDetail(state, 19)} continueLabel={copy.continueLabel} startOverLabel={state.mode === 'quiz' ? 'Restart quiz' : 'Study again'} icon={RESUME_ICON[state.kind]} tone={state.kind === 'review' ? 'review' : undefined} progress={resumeProgress(state, 19)} onContinue={noop} onStartOver={noop} onClose={noop} zIndexClassName="z-devtools" />;
  }

  if (previewKey === 'streak-remind' || previewKey === 'streak-remind-sunday') {
    const sunday = previewKey === 'streak-remind-sunday';
    // Turning on answers after a moment, as the permission question would.
    const reminder = { timeLabel: '8:00 pm', turnOn: () => new Promise<'on'>((resolve) => { window.setTimeout(() => resolve('on'), 700); }), decline: noop };
    return <StreakMoment streak={sunday ? 7 : 4} week={sunday ? [true, true, true, true, true, true, false] : [true, true, true, false, false, false, false]} todayIndex={sunday ? 6 : 3} onContinue={noop} reminder={reminder} />;
  }
  if (previewKey === 'streak-rest') {
    return <StreakMoment streak={12} week={[true, true, false, true, false, false, false]} rests={[false, false, true, false, false, false, false]} todayIndex={3} onContinue={noop} />;
  }
  if (previewKey.startsWith('streak-')) {
    const streak = Number(previewKey.slice(7));
    return <StreakMoment streak={streak} week={[0, 1, 2, 3, 4].map((day) => streak > 4 - day)} todayIndex={4} onContinue={noop} />;
  }

  if (previewKey.startsWith('end-')) {
    const perfect = previewKey === 'end-perfect' || previewKey === 'end-hard';
    const missedCards = END_MISSED[previewKey] ?? [];
    return (
      <SessionComplete
        words={SESSION_WORDS}
        pct={perfect ? 100 : 95}
        pctLabel="Quiz"
        seconds={perfect ? 108 : 952}
        onContinue={noop}
        onReviewMissed={missedCards.length > 0 ? noop : undefined}
        missedCards={missedCards}
        hardOnly={perfect}
        listZIndexClassName="z-devtools"
        nextStep={perfect
          ? { icon: 'reading', title: 'Practice sentences', line: 'Hear and read the lesson’s sentences', onSelect: noop }
          : { icon: 'tonesPractice', title: 'Practice tones', line: 'Hear a word, draw its tones', onSelect: noop }}
        onChallenge={noop}
      />
    );
  }

  if (previewKey.startsWith('challenge-')) {
    const link: ChallengeLink = {
      code: 'MXSAMPLE', name: 'Mia', color: 'honey', selection: { book: 1, lessons: { 5: [1, 2, 3] }, types: [] },
      correct: 17, total: 20, run: Array.from({ length: 20 }, (_, i) => (i + 1) * 9600), mine: false, friends: false,
    };
    const me = previewKey === 'challenge-won' ? { correct: 19, total: 20, ms: 168_000 }
      : previewKey === 'challenge-lost' ? { correct: 14, total: 20, ms: 150_000 } : { correct: 17, total: 20, ms: 192_000 };
    return <ChallengeResult link={link} me={me} onContinue={noop} onTryAgain={noop} onReviewMissed={me.correct < 20 ? noop : undefined} missedCount={20 - me.correct} />;
  }

  const single = PICK[previewKey];
  const card = single?.card ?? (previewKey === 'type-pinyin' ? FRIEND : previewKey === 'word-build' ? EVERYONE : BOOK);
  let body: React.ReactNode = null;
  if (single) {
    body = (
      <PickOne
        card={single.card} options={single.options} prompt={single.prompt} choice={single.choice}
        isChecked={isChecked} onAnswer={answer} onOpenBreakdown={noop} breakdownOpen={false} activeBook={book} handoff={null}
      />
    );
  } else if (previewKey === 'type-pinyin') {
    body = (
      <PinyinType
        card={FRIEND} status={status} onAnswer={answer}
        onOpenBreakdown={noop} breakdownOpen={false} onReadyChange={setBuildReady} checkRef={buildCheck}
      />
    );
  } else if (previewKey === 'pair-match' || previewKey === 'sound-match' || previewKey === 'match-miss') {
    const cards = [TEACHER, STUDENT, PRETTY, FRIEND, CHINA];
    let left = cards.length;
    body = (
      <PairMatch
        variant={previewKey === 'sound-match' ? 'sound' : 'hanzi'}
        cards={cards} meanings={[FRIEND, CHINA, TEACHER, PRETTY, STUDENT]} activeBook={book}
        onPair={() => { left -= 1; if (left === 0) setStatus('correct'); }} onMismatch={noop}
      />
    );
  } else if (previewKey === 'word-build') {
    body = (
      <WordBuild
        card={EVERYONE} tiles={buildWordTiles(EVERYONE, WORDS, createQuizRng('preview')) ?? ['大', '家']}
        isChecked={isChecked} breakdownOpen={false} activeBook={book} onAnswer={answer}
        onReadyChange={setBuildReady} checkRef={buildCheck}
      />
    );
  } else if (previewKey === 'measure') {
    const measure = parseMeasureWord(BOOK.back)!;
    body = (
      <MeasureWordFollowUp
        noun={BOOK.front} answer={measure} activeBook={book} onDone={noop}
        choices={buildMeasureWordChoices(measure, WORDS.map((w) => w.back), createQuizRng('preview'))}
      />
    );
  }

  const needsCheck = previewKey === 'word-build' || previewKey === 'type-pinyin';
  const isMatch = previewKey === 'pair-match' || previewKey === 'sound-match' || previewKey === 'match-miss';
  return (
    <div className="absolute inset-0 overflow-y-auto">
      <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-5 px-4 pb-[260px] pt-10 md:max-w-[640px] lg:pb-[150px]">
        {body}
      </div>
      <FeedbackBottomBar
        status={status}
        correctAnswer={isMatch ? `${PRETTY.front} ${PRETTY.back}  ·  ${FRIEND.front} ${FRIEND.back}` : ''}
        word={isMatch ? undefined : { hanzi: card.front, pinyin: card.pinyin, meaning: card.back, simple: card.simple }}
        onContinue={() => setStatus('idle')}
        onCheck={needsCheck && !isChecked ? () => buildCheck.current?.() : undefined}
        showCheck={needsCheck}
        isCheckDisabled={needsCheck ? !buildReady : status === 'idle'}
        showContinueOnWrong
        onBreakdown={isMatch ? undefined : noop}
        activeBook={book}
      />
    </div>
  );
};

/** Simulated slow downloads and recovery. No quiz session, SRS or network writes. */
function AudioPreparationPreview({ failed }: { failed: boolean }) {
  const [ready, setReady] = useState(3);
  const [error, setError] = useState(failed);
  const [open, setOpen] = useState(true);
  const [running, setRunning] = useState(false);
  useEffect(() => {
    if (!running || error || ready >= 8) return;
    const timer = window.setTimeout(() => setReady((value) => value + 1), 700);
    return () => window.clearTimeout(timer);
  }, [running, error, ready]);
  const close = () => setOpen(false);
  if (!open) return null;
  return createPortal(
    <WorkspaceWindow tone="practice" className="workspace-window" style={{ zIndex: 'var(--z-index-devtools)', paddingLeft: 0 }} animateIn={false} role="dialog" aria-modal="true" aria-label="Audio preparation preview">
      <div className="absolute inset-x-0 top-0 z-40"><ScreenHeader variant="window" tone="practice" onClose={close} /></div>
      <div className="flex flex-1 flex-col pt-18">
        {ready < 8 ? <AudioPreparation progress={{ ready, failed: error ? 1 : 0, total: 8 }} error={error}
          onRetry={() => { setError(false); setReady(3); setRunning(true); }} onBack={close} /> : (
          <div className="flex flex-1 flex-col items-center justify-center gap-6 px-6">
            <h2 className="text-2xl font-black text-ui-ink-strong">Audio ready</h2>
            <ActionButton onClick={close}>Back to previews</ActionButton>
          </div>
        )}
        {!error && ready < 8 && <div className="flex justify-center gap-3 pb-sheet-safe">
          <ActionButton size="sm" variant="secondary" onClick={() => setRunning(true)}>Finish download</ActionButton>
          <ActionButton size="sm" variant="secondary" onClick={() => setError(true)}>Fail download</ActionButton>
        </div>}
      </div>
    </WorkspaceWindow>, document.body,
  );
}

/** A fake card landing: exercises the real review choreography without SRS or sync. */
/** Runs the real shell's missed-pass lifecycle without grading, audio or SRS writes. */
const QuizReviewPreview: React.FC = () => {
  const [phase, setPhase] = useState<'answer' | 'complete' | 'review'>('answer');
  const [open, setOpen] = useState(true);
  const beginReview = useCallback(() => setPhase('review'), []);
  const noop = () => {};
  const review = phase === 'review';
  const card = review ? PRETTY : EVERYONE;
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[2000] flex flex-col bg-ui-practice-canvas">
      <div className="absolute inset-x-0 top-0 z-40"><ScreenHeader progress={review ? 50 : 100} currentIndex={review ? 0 : 7} totalCount={review ? 2 : 8} variant="window" tone="practice" onClose={() => setOpen(false)} /></div>
      <QuizShell activeBookId={1} onEnd={noop} mode="quiz-choices" title={review ? 'Select the character' : 'Select the meaning'} wide
        status={review ? 'idle' : 'wrong'} correctAnswer={card.back} isCheckDisabled={false} landsReviewGhost
        session={{ activeCards: review ? [TEACHER, PRETTY] : WORDS, currentIndex: review ? 0 : 7, currentCard: card,
          completed: phase === 'complete', handleCheck: () => setPhase('complete'), resumedReview: false,
          resetAll: () => setPhase('answer'), reviewUnlearned: beginReview, practiceCards: noop,
          missedCards: [TEACHER, PRETTY], unlearnedCount: 2, learnedCount: review ? 0 : 6, isShuffled: false, toggleShuffle: noop }}>
        {({ reviewHandoff }) => <PickOne card={card} options={[FRIEND, card, CHINA]} prompt={review ? 'meaning' : 'hanzi'} choice={review ? 'hanzi' : 'meaning'}
          isChecked={!review} onAnswer={noop} onOpenBreakdown={noop} breakdownOpen={false} activeBook={SAMPLE_BOOKS[0]} handoff={reviewHandoff} />}
      </QuizShell>
    </div>, document.body,
  );
};

const ReviewDealPreview: React.FC = () => {
  const stageRef = useRef<HTMLDivElement>(null);
  const [staged, setStaged] = useState(false);
  const [honey, setHoney] = useState(false);
  const [landed, setLanded] = useState(false);
  const [done, setDone] = useState(false);
  const [dealing, setDealing] = useState(false);
  const [open, setOpen] = useState(true);
  useReviewTone(honey && open);
  useEffect(() => setStaged(true), []);
  if (!open) return null;
  return createPortal(
    <div ref={stageRef} className="fixed inset-0 z-[10000] bg-ui-practice-canvas">
      <ScreenHeader progress={dealing ? 20 : 100} currentIndex={0} totalCount={5} variant="window" tone="practice" onClose={() => setOpen(false)} className="z-40" />
      <div data-fc-cardarea className="absolute inset-x-4 bottom-28 top-24" style={{ opacity: landed ? 1 : 0 }}>
        <div data-fc-card={TEACHER.id} className="absolute inset-0">
          <div data-fc-surface className={cn(CARD_SURFACE_CLASS, 'absolute inset-0 flex items-center justify-center')}>
            <div data-fc-word className="font-chinese flex text-7xl text-ui-ink"><span>老</span><span>師</span></div>
          </div>
        </div>
      </div>
      <div className="rw-answer-bar absolute inset-x-0 bottom-0 flex justify-center gap-6 py-8 text-ui-ink" style={{ opacity: landed ? 1 : 0 }}>Again · Got it</div>
      {staged && !done && <div className="absolute inset-x-0 bottom-0 top-20"><ReviewDealIntro cards={[TEACHER, PRETTY]} passCards={WORDS} pass={1} stageRef={stageRef}
        onHighlight={() => setHoney(true)} onDealStart={() => setDealing(true)} onLanded={() => setLanded(true)} onDone={() => setDone(true)} /></div>}
    </div>,
    document.body,
  );
};

/** One Cards done run: it reads the stage when it mounts, so it mounts once the stage is in the DOM. */
const CardsDoneRun: React.FC<{ onStart: (types: string[]) => void }> = ({ onStart }) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const [staged, setStaged] = useState(false);
  useEffect(() => setStaged(true), []);
  return (
    <div ref={stageRef} className="absolute inset-0 pt-[72px]">
      <div className="relative h-full">
        <div data-fc-cardarea className="absolute inset-x-4 bottom-28 top-0 mx-auto max-w-3xl">
          <div data-fc-card={CHINA.id} className="absolute inset-0">
            <div data-fc-surface className={cn(CARD_SURFACE_CLASS, 'absolute inset-0 flex items-center justify-center')}>
              <div data-fc-word className="font-chinese flex text-7xl text-ui-ink"><span>中</span><span>國</span></div>
            </div>
          </div>
        </div>
        {staged && (
          <CardsDone
            cards={WORDS.slice(0, 6)}
            deck={WORDS}
            wordCount={WORDS.length}
            stageRef={stageRef}
            onTone={() => {}}
            onStart={onStart}
            onReviewAgain={() => {}}
          />
        )}
      </div>
    </div>
  );
};

/** Exercise the actual picker-to-question landing without any learning writes. */
const QuizLaunchPreview: React.FC = () => {
  const root = useRef<HTMLDivElement>(null);
  const started = useRef(false);
  useLayoutEffect(() => {
    if (!started.current && root.current) { started.current = true; landQuizLaunch(root.current); }
  }, []);
  return <div ref={root} className="absolute inset-0"><PreviewStage previewKey="pick-meaning" /></div>;
};

/** Cards done and the quiz picker, full-window so the phone and desktop layouts are real; Start shows the pick. */
const CardsDonePreview: React.FC = () => {
  const [picked, setPicked] = useState<string | null>(null);
  const [run, setRun] = useState(0);
  const [open, setOpen] = useState(true);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[10000] bg-ui-practice-canvas">
      <div className="absolute right-4 top-4 z-50 flex gap-2">
        <button type="button" onClick={() => { setPicked(null); setRun((n) => n + 1); }} className="rounded-control border-2 border-ui-border bg-ui-surface px-3 py-1.5 text-sm font-extrabold focus-ring">Replay</button>
        <button type="button" onClick={() => setOpen(false)} className="rounded-control border-2 border-ui-border bg-ui-surface px-3 py-1.5 text-sm font-extrabold focus-ring">Close</button>
      </div>
      {picked !== null ? (
        <QuizLaunchPreview />
      ) : (
        <CardsDoneRun key={run} onStart={(types) => setPicked(types.join(', '))} />
      )}
    </div>,
    document.body,
  );
};

/** The gallery: pick a screen, see it at the window's size; Replay remounts it from the start. */
export function QuizPreview() {
  const [previewKey, setPreviewKey] = useState<PreviewKey>('cards-done');
  const [run, setRun] = useState(0);
  return (
    <div className="flex w-full flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        {PREVIEWS.map((preview) => (
          <button
            key={preview.key}
            type="button"
            onClick={() => { setPreviewKey(preview.key); setRun((n) => n + 1); }}
            className={cn(
              'rounded-control border-2 px-3 py-1.5 text-sm font-extrabold focus-ring',
              preview.key === previewKey ? 'border-brand-primary bg-brand-primary-soft text-brand-primary-deep' : 'border-ui-divider bg-ui-surface text-ui-ink',
            )}
          >
            {preview.label}
          </button>
        ))}
        <button type="button" onClick={() => setRun((n) => n + 1)} className="rounded-control border-2 border-ui-border px-3 py-1.5 text-sm font-extrabold text-ui-muted-strong focus-ring">
          Replay
        </button>
      </div>
      <div className="relative h-[760px] w-full overflow-hidden rounded-feature border-2 border-ui-divider bg-ui-practice-canvas">
        <PreviewStage key={`${previewKey}-${run}`} previewKey={previewKey} />
      </div>
    </div>
  );
}
