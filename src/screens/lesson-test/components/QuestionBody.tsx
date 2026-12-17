import { useCallback, useEffect, useMemo } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import type { LessonTestItem, LessonTestQuestion, LessonTestSounds, TestText } from '../../../types/lessonTest';
import { useAppStore } from '../../../store/useAppStore';
import type { PlannedItem } from '../../../utils/lesson/lessonTestPlan';
import { cn } from '../../../utils/cn';
import { useTestAudio } from '../hooks/useTestAudio';
import { listeningSteps } from '../testAudioSequence';
import { testPicture } from '../testPictures';
import { testScript } from '../testScript';
import { ChineseText } from './ChineseText';
import { ChoiceList, type Script } from './ChoiceList';
import { GroupQuestions } from './GroupQuestions';
import { GapSentence } from './GapSentence';
import { ParagraphBlanks } from './ParagraphBlanks';
import { PictureChoices } from './PictureChoices';
import { PosterPicture } from './PosterPicture';
import { ReadingText } from './ReadingText';
import { ScriptSheet } from './ScriptSheet';
import { TestSpeaker } from './TestSpeaker';

/** The instruction above each question, by kind (TOCFL prints one per part; ours stays short). */
function titleFor(item: LessonTestItem, question: LessonTestQuestion): string {
  switch (item.kind) {
    case 'hear-pick-picture': return 'Listen and pick the picture';
    case 'picture-hear': return question.prompt ? 'Listen, then answer' : 'Which sentence matches the picture?';
    case 'dialogue': return 'Listen, then answer';
    case 'read-pick-picture': return 'Pick the picture';
    case 'realia': return question.prompt ? 'Read and answer' : 'Which sentence is true?';
    case 'scene-gap': return 'Fill in the blank';
    case 'paragraph-bank':
    case 'cloze': return 'Fill in the blanks';
    case 'reading': return 'Read and answer';
  }
}

const text = (value: Pick<TestText, 'traditional' | 'simplified'> | undefined, script: Script) => (value ? value[script] ?? value.traditional : '');

/**
 * The picture a question is about, above its answers: native ratio, uncropped, on a quiet card. Its box is
 * held before it loads (scenes 16:9, notices and menus 4:3) so the answers never jump; a notice is capped by
 * the window height so the whole question still fits a 900px-tall window.
 */
function StimulusPicture({ name, alt, notice }: { name: string; alt: string; notice?: boolean }) {
  return (
    <div className={cn('mx-auto w-full rounded-feature border-2 border-ui-divider bg-ui-surface p-2', notice && 'max-w-[min(28rem,40vh)]')}>
      <img
        src={testPicture(name)}
        alt={alt}
        draggable={false}
        className={cn('block h-auto w-full select-none rounded-control object-contain', notice ? 'aspect-[4/3]' : 'aspect-video')}
      />
    </div>
  );
}

export interface QuestionBodyProps {
  item: LessonTestItem;
  /** Questions answered on this screen (one, or the open blanks of a paragraph). */
  questionIds: string[];
  planned: PlannedItem;
  answers: Record<string, number>;
  /** Fix round, after Check: right and wrong show. */
  checked: boolean;
  /** `exam`: recordings play on their own; `replay`: once, with a replay button (Fix round). */
  mode: 'exam' | 'replay';
  sounds: LessonTestSounds;
  /** The silence between two speakers' turns (`turnGapMs`): shorter in Band B, none where clips keep their own. */
  turnGap?: number;
  script: Script;
  /** This screen's recordings are downloaded (or can stream): the audio starts then, never part-way late. */
  audioReady: boolean;
  /** Question number of the item's first question on the test (paragraph blanks and question groups show numbers). */
  firstNumber: number;
  onAnswer: (questionId: string, choice: number | undefined) => void;
  /** The Script sheet (Fix round, after Check). */
  scriptOpen?: boolean;
  onCloseScript?: () => void;
  /** The test: the recording has played all its times (or the screen has none), so the time to answer starts. */
  onAudioDone?: () => void;
}

/**
 * One screen of the test, one column like TOCFL's computer test: the instruction, then the recording, picture or
 * text, then the answers, all one width so their edges line up. A reading on a wide window sits beside its question.
 */
export function QuestionBody({ item, questionIds, planned, answers, checked, mode, sounds, turnGap, script, audioReady, firstNumber, onAnswer, scriptOpen = false, onCloseScript, onAudioDone }: QuestionBodyProps) {
  const screenKey = questionIds.join(',');
  // The screen's questions: one, or every question of a recording (the Fix round keeps only the missed ones).
  const questions = useMemo(() => {
    const open = item.questions.filter((entry) => screenKey.split(',').includes(entry.id));
    return open.length ? open : [item.questions[0]];
  }, [item, screenKey]);
  const question = questions[0];
  const order = planned.orders[question.id] ?? (question.choices ?? []).map((_, index) => index);
  const steps = useMemo(() => listeningSteps(item, questions, planned.orders, sounds, script, turnGap), [item, questions, planned.orders, sounds, script, turnGap]);
  const audio = useTestAudio(steps, `${mode}:${item.id}:${screenKey}`, mode, audioReady, item.kind === 'dialogue' && item.plays === 1 ? 1 : 2);
  const reduceMotion = useReducedMotion();
  const audioDone = mode === 'exam' && (steps.length === 0 || (!audio.playing && !audio.failed && audio.maxPlays !== null && audio.plays >= audio.maxPlays));
  useEffect(() => { if (audioDone) onAudioDone?.(); }, [audioDone, onAudioDone]);
  // A question's number on the test (the Fix round may show only the missed one of a recording's questions).
  const numberOf = useCallback(
    (entry: LessonTestQuestion) => firstNumber + Math.max(0, item.questions.findIndex((other) => other.id === entry.id)),
    [firstNumber, item],
  );
  const scriptContent = useMemo(
    () => (checked ? testScript(item, questions, planned.orders, numberOf) : null),
    [checked, item, questions, planned.orders, numberOf],
  );
  const { stop, finish } = audio;
  // Opening the Script ends the screen's own play (it won't start again behind the sheet), so only one thing plays.
  useEffect(() => { if (scriptOpen) finish(); }, [scriptOpen, finish]);
  // So does opening a word in the dictionary (a checked Fix round screen): nothing plays behind it.
  const lookingUp = useAppStore((state) => state.dictionaryWord !== null);
  useEffect(() => { if (checked && lookingUp) finish(); }, [checked, lookingUp, finish]);
  const selected = answers[question.id];
  const pick = (choice: number) => onAnswer(question.id, choice);
  // Picture questions have no speaker (the answer being read presses in instead), unless a clip failed: then it offers a retry.
  const speaker = steps.length > 0 && (item.kind !== 'picture-hear' || audio.failed) && (
    <TestSpeaker
      face={audio.face}
      playing={audio.playing}
      plays={audio.plays}
      maxPlays={audio.maxPlays}
      onReplay={audio.replay}
      onRetry={audio.retry}
    />
  );
  const sayChoice = (original: number, shown: number) => {
    const choice = question.choices?.[original];
    if (choice) void audio.say({ audio: choice.audio, text: choice[script] ?? choice.traditional, mark: shown, question: 0 });
  };
  const choiceList = (spoken: boolean) => (
    <ChoiceList question={question} order={order} selected={selected} checked={checked} spoken={spoken} mark={audio.markQuestion === 0 ? audio.mark : null} script={script} onSelect={pick} onSay={sayChoice} />
  );
  const pictures = <PictureChoices question={question} order={order} selected={selected} checked={checked} onSelect={pick} />;
  // A reading sits beside its question on wide windows (TOCFL's split), so the reading stays put while its questions change.
  const split = item.kind === 'reading';
  const printedPrompt = question.prompt && (
    <p className={cn('text-balance text-center font-chinese text-xl leading-snug text-ui-ink-strong md:text-2xl', split && '@4xl:w-full @4xl:text-pretty @4xl:text-left')}>
      <ChineseText text={text(question.prompt, script)} />
    </p>
  );
  // A dialogue's question appears when the narrator asks it, right after the ding (TOCFL order).
  const askedPrompt = question.prompt && (
    <motion.p
      aria-hidden={!(audio.asked > 0 || checked)}
      initial={false}
      animate={audio.asked > 0 || checked ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0, y: 10, scale: 0.96 }}
      transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 24 }}
      className="text-balance text-center font-chinese text-xl leading-snug text-ui-ink-strong md:text-2xl"
    >
      <ChineseText text={text(question.prompt, script)} />
    </motion.p>
  );

  let stimulus: React.ReactNode = null;
  let answersPart: React.ReactNode = null;
  switch (item.kind) {
    case 'hear-pick-picture':
      stimulus = speaker; answersPart = pictures;
      break;
    case 'picture-hear':
      stimulus = <>{speaker}<StimulusPicture name={item.picture.picture} alt={item.picture.alt} /></>; answersPart = <>{askedPrompt}{choiceList(true)}</>;
      break;
    case 'dialogue':
      stimulus = speaker;
      answersPart = questions.length > 1 ? (
        <GroupQuestions
          questions={questions}
          orders={planned.orders}
          answers={answers}
          checked={checked}
          spoken={!item.printed}
          script={script}
          numbers={questions.map(numberOf)}
          asked={audio.asked}
          mark={audio.mark}
          markQuestion={audio.markQuestion}
          playing={audio.playing}
          say={(step) => { void audio.say(step); }}
          onAnswer={onAnswer}
        />
      ) : <>{askedPrompt}{choiceList(!item.printed)}</>;
      break;
    case 'read-pick-picture':
      stimulus = (
        <p className="w-full text-balance rounded-feature border-2 border-ui-divider bg-ui-surface px-4 py-6 text-center font-chinese text-2xl leading-normal text-ui-ink-strong md:py-8 md:text-3xl">
          <ChineseText text={text(question.prompt, script)} />
        </p>
      );
      answersPart = pictures;
      break;
    case 'realia':
      stimulus = <StimulusPicture name={item.picture} alt={`${item.alt}: ${item.transcript.traditional}`} notice />; answersPart = <>{printedPrompt}{choiceList(false)}</>;
      break;
    case 'scene-gap':
      stimulus = <StimulusPicture name={item.picture} alt={item.alt} />;
      answersPart = <GapSentence question={question} order={order} selected={selected} checked={checked} script={script} onSelect={pick} />;
      break;
    case 'paragraph-bank':
    case 'cloze':
      answersPart = (
        <ParagraphBlanks
          item={item}
          questionIds={questionIds}
          answers={answers}
          checked={checked}
          script={script}
          bankOrder={planned.bankOrder}
          orders={planned.orders}
          firstNumber={firstNumber}
          onAnswer={onAnswer}
        />
      );
      break;
    case 'reading':
      // A screen reader hears the poster's writing too, as with realia.
      stimulus = item.picture
        ? <PosterPicture name={item.picture} alt={`${item.alt ?? ''}: ${[text(item.title, script), text(item.text, script)].filter(Boolean).join('. ')}`} />
        : <ReadingText item={item} script={script} markable />;
      answersPart = <>{printedPrompt}{choiceList(false)}</>;
      break;
  }

  // Picture answers are compared at a glance, so they get a wider column on big screens.
  const pictureAnswers = item.kind === 'hear-pick-picture' || item.kind === 'read-pick-picture';
  const body = (
    <div
      className={cn(
        'mx-auto flex w-full max-w-xl flex-col items-center gap-6',
        pictureAnswers && 'md:max-w-3xl',
        // Wide enough for two columns: the reading on the left, the question and its answers on the right.
        split && '@4xl:grid @4xl:max-w-none @4xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] @4xl:items-start @4xl:gap-x-11',
      )}
    >
      <h1 className={cn('text-balance text-center text-2xl font-black leading-tight text-ui-ink-strong', split && '@4xl:col-span-2')}>{titleFor(item, question)}</h1>
      {stimulus && <div className="flex w-full flex-col items-center gap-5">{stimulus}</div>}
      <div className={cn('flex w-full flex-col items-center gap-5', split && '@4xl:pt-1')}>{answersPart}</div>
      {scriptContent && (
        <ScriptSheet
          open={scriptOpen}
          onClose={() => onCloseScript?.()}
          script={scriptContent}
          scriptPreference={script}
          audio={{ line: audio.line, playing: audio.playing, say: (step) => { void audio.say(step); }, playThrough: (steps) => { void audio.playThrough(steps); }, stop }}
        />
      )}
    </div>
  );
  return split ? <div className="@container mx-auto w-full max-w-6xl">{body}</div> : body;
}
