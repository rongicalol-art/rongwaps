import type { PracticeItem, PracticeLine, SlotBuildItem } from '../../types/grammarPractice';
import { interfaceLocale } from '../interfaceText';

const DIGITS = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
const DIGIT_PINYIN = ['', 'yī', 'èr', 'sān', 'sì', 'wǔ', 'liù', 'qī', 'bā', 'jiǔ'];
const ONES_EN = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS_EN = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

/** 1-99 in characters, as an age is said (十一, 二十, 九). */
export function chineseNumber(n: number): string {
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  if (tens === 0) return DIGITS[ones];
  return `${tens === 1 ? '' : DIGITS[tens]}十${DIGITS[ones]}`;
}

function numberPinyin(n: number): string {
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  if (tens === 0) return DIGIT_PINYIN[ones];
  // A syllable starting with a, e or o after another takes an apostrophe: shí'èr.
  const after = DIGIT_PINYIN[ones];
  return `${tens === 1 ? '' : DIGIT_PINYIN[tens]}shí${/^[aeoāáǎàēéěèōóǒò]/.test(after) ? "'" : ''}${after}`;
}

/** In words for an English sentence; the interface's other languages (interfaceText.ts) take the digits. */
function englishNumber(n: number): string {
  if (interfaceLocale() !== 'en') return String(n);
  if (n < 20) return ONES_EN[n];
  const ones = n % 10;
  return ones ? `${TENS_EN[Math.floor(n / 10)]}-${ONES_EN[ones]}` : TENS_EN[n / 10];
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Whole years from `born` (YYYY-MM-DD) to `now`, on the learner's own calendar. */
export function ageOn(born: string, now: Date): number {
  const [year, month, day] = born.split('-').map(Number);
  const beforeBirthday = now.getMonth() + 1 < month || (now.getMonth() + 1 === month && now.getDate() < day);
  return now.getFullYear() - year - (beforeBirthday ? 1 : 0);
}

/**
 * An age item (`liveAge`) asks how old someone born on a fixed date is today, so its answer
 * N歲多 is worked out from today's date: slot `s1` takes N, and the tiles offer N-1, N and N+1.
 * The authored item holds one year's answer; this rewrites it for the current year.
 */
export function withLiveAge<T extends PracticeItem>(item: T, now: Date = new Date()): T {
  if (item.kind !== 'slot-build' || !item.liveAge) return item;
  const age = Math.max(2, ageOn(item.liveAge.born, now));
  const authored = item as SlotBuildItem;
  const authoredNumber = authored.lines.flatMap((line) => line.segments)
    .find((segment) => segment.type === 'slot' && segment.id === 's1');
  const oldAnswer = authoredNumber?.type === 'slot' ? authoredNumber.answers[0] : undefined;
  const zh = chineseNumber(age);
  const younger = chineseNumber(age - 1);
  const older = chineseNumber(age + 1);
  const isNumber = (text: string) => text === oldAnswer || Array.from({ length: 99 }, (_, at) => chineseNumber(at + 1)).includes(text);
  const lines: PracticeLine[] = authored.lines.map((line) => ({
    ...line,
    segments: line.segments.map((segment) => (segment.type === 'slot' && segment.id === 's1' ? { ...segment, answers: [zh] } : segment)),
  }));
  const tiles = [
    ...[age, age + 1, age - 1].map((n) => ({ traditional: chineseNumber(n), pinyin: numberPinyin(n) })),
    ...authored.tiles.filter((tile) => !isNumber(tile.traditional)),
  ];
  const bornText = new Date(`${item.liveAge.born}T00:00:00`).toLocaleDateString(interfaceLocale('en-GB'), { day: 'numeric', month: 'long', year: 'numeric' });
  const en = englishNumber(age);
  const answer = `${zh}歲多`;
  const repairs = [
    { placed: [older], mark: [older], note: `Born on ${bornText}, the child hasn't turned ${englishNumber(age + 1)} yet: ${answer}.` },
    { placed: [younger], mark: [younger], note: `Born on ${bornText}, the child is already past ${en}: ${answer}.` },
    {
      placed: ['幾'],
      mark: ['幾'],
      note: age === 10
        ? `十幾歲 is a teenager (11 to 19); the child is ten and a bit: ${answer}.`
        : `幾 asks "how many"; the child is ${en} and a bit: ${answer}.`,
    },
  ];
  const fallbackRepair = age % 10 === 0
    ? `${zh}多歲 would be ${age + 1} to ${age + 9}; ${en} and a bit puts 多 after 歲: ${answer}.`
    : `${capitalize(en)} and a bit puts 多 after 歲: ${answer}.`;
  const result = {
    ...authored.result,
    traditional: `${answer}。`,
    simplified: `${zh}岁多。`,
    pinyin: `${capitalize(numberPinyin(age))} suì duō.`,
    english: `A little over ${en}.`,
  };
  return { ...authored, lines, tiles, repairs, fallbackRepair, result } as unknown as T;
}

