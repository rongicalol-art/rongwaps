import type { WordReportTarget } from '../../store/slices/uiSlice';
import { numberToToneMarks } from '../../utils/pinyin/pinyin';

export const SOMETHING_ELSE = 'Something else';

/** The reasons a learner can pick: a quiz they got wrong leads with "My answer should count". */
export function wordReportReasons(target: WordReportTarget): string[] {
  const shared = ['Wrong meaning', 'Wrong pinyin or tone', 'Audio sounds wrong'];
  if (target.where === 'flashcards') return [...shared, 'Confusing example', SOMETHING_ELSE];
  return [...(target.correct === false ? ['My answer should count'] : []), ...shared, SOMETHING_ELSE];
}

/** The message the owner receives: the reason, the word, where it was seen, then the learner's note. */
export function wordReportMessage(target: WordReportTarget, reason: string, note: string): string {
  const { card } = target;
  const lines = [
    `Word report: ${reason}`,
    `${card.front}${card.pinyin ? ` ${numberToToneMarks(card.pinyin)}` : ''} · ${card.back}`,
    `Book ${card.bookId} · lesson ${card.lessonId}${card.partId ? ` · part ${card.partId}` : ''} · card ${card.id}`,
    target.where === 'flashcards'
      ? 'Seen in: flashcards'
      : `Seen in: quiz · ${target.question ?? 'question'} · ${target.correct ? 'answered right' : 'answered wrong'}`,
  ];
  if (target.where === 'quiz' && target.given) lines.push(`Learner's answer: ${target.given}`);
  return `${lines.join('\n')}\n\n${note.trim() || '(no comment)'}`.slice(0, 2000);
}
