import type { RoundItem, RoundStep } from './types';

/** Right on the first try for a pass. */
export const READY_CHECK_PASS = 11;

/** `lesson`: where to go back to when it was missed. */
export const READY_CHECK: RoundStep & { items: Array<RoundItem & { lesson: number }> } = {
  k: 'round', ask: 'Are you ready?', columns: 2,
  items: [
    { lesson: 1, word: 'xin', show: 'pinyin', ask: 'Which piece is the _final_?', choices: [{ label: 'x' }, { label: 'in' }], answer: 1 },
    { lesson: 2, word: 'jiao', ask: 'Which tone do you hear?', choices: [{ label: 'High', tunes: [1] }, { label: 'Falling', tunes: [4] }], answer: 1, versions: ['jiao1', 'jiao4'] },
    { lesson: 2, word: 'hao', ask: 'Which tone do you hear?', choices: [{ label: 'Rising', tunes: [2] }, { label: 'Dipping', tunes: [3] }], answer: 1, versions: ['hao2', 'hao3'] },
    { lesson: 3, word: 'zhongguo', ask: 'Which tune do you hear?', tunes: [1, 2], choices: [{ tunes: [1, 2] }, { tunes: [4, 1] }], answer: 0 },
    { lesson: 5, pinyin: 'yú', play: 'yu2', ask: 'Which one do you hear?', choices: [{ label: 'wú' }, { label: 'yú' }], answer: 1, versions: ['wu2', 'yu2'] },
    { lesson: 6, word: 'ta', ask: 'How does it start?', choices: [{ label: 'Puff', icon: 'puff' }, { label: 'No puff', icon: 'noPuff' }], answer: 0, versions: ['ta1', 'da1'] },
    { lesson: 7, pinyin: 'bāng', play: 'bang1', ask: 'How does it end?', choices: [{ label: '-n' }, { label: '-ng' }], answer: 1, versions: ['ban1', 'bang1'] },
    { lesson: 8, word: 'shi', ask: 'Which one do you hear?', choices: [{ label: 'shì' }, { label: 'sì' }], answer: 0, versions: ['shi4', 'si4'] },
    { lesson: 9, pinyin: 'xī', play: 'xi1', ask: 'Which one do you hear?', choices: [{ label: 'shī' }, { label: 'xī' }], answer: 1, versions: ['shi1', 'xi1'] },
    { lesson: 4, word: 'ta_f', show: 'meaning', ask: 'Which one is “she”?', choices: [{ hanzi: '他' }, { hanzi: '她' }], answer: 1 },
    { lesson: 10, word: 'shui', ask: 'Which pinyin is it?', choices: [{ label: 'shǔ' }, { label: 'shuǐ' }], answer: 1, versions: ['shu3', 'shui3'] },
    { lesson: 11, word: 'women', ask: 'Who is it?', choices: [{ label: 'We' }, { label: 'You (plural)' }], answer: 0 },
    { lesson: 12, word: 'laoshi', ask: 'Who is it?', choices: [{ label: 'Student' }, { label: 'Teacher' }], answer: 1 },
  ],
};
