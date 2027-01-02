import type { Choice, StageCard, StartHereLesson } from './types';

const HIGH_OR_FALLING: Choice[] = [{ label: 'High', tunes: [1] }, { label: 'Falling', tunes: [4] }];
const RISING_OR_DIPPING: Choice[] = [{ label: 'Rising', tunes: [2] }, { label: 'Dipping', tunes: [3] }];
const FOUR_TONES: Choice[] = [
  { label: 'High', tunes: [1] }, { label: 'Rising', tunes: [2] },
  { label: 'Dipping', tunes: [3] }, { label: 'Falling', tunes: [4] },
];

/** One voice for the four of them, so only the tune changes. */
const MA: StageCard[] = [
  { hanzi: '媽', pinyin: 'mā', meaning: 'mom', play: 'ma1', tunes: [1], beats: [[20, 700]], pieces: { ini: 'm', fin: 'a', tone: 1 } },
  { hanzi: '麻', pinyin: 'má', meaning: 'hemp', play: 'ma2', tunes: [2], beats: [[20, 940]], pieces: { ini: 'm', fin: 'a', tone: 2 } },
  { hanzi: '馬', pinyin: 'mǎ', meaning: 'horse', play: 'ma3', tunes: [3], beats: [[20, 1180]], pieces: { ini: 'm', fin: 'a', tone: 3 } },
  { hanzi: '罵', pinyin: 'mà', meaning: 'to scold', play: 'ma4', tunes: [4], beats: [[20, 440]], pieces: { ini: 'm', fin: 'a', tone: 4 } },
];

export const CHAPTER_1: StartHereLesson[] = [
  {
    id: 1, chapter: 1, title: 'Say hello', glyph: '你好',
    steps: [
      {
        k: 'show', figure: 'scene', picture: 'hello',
        cards: [{ word: 'nihao' }],
        beats: [{ say: 'This is how you say _hello_. Listen, then say it out loud.' }],
      },
      {
        k: 'show', figure: 'word',
        cards: [{ word: 'nihao' }],
        beats: [
          { say: 'These are _characters_. One character is one beat.', look: 'hanzi' },
          { say: 'This is _pinyin_: the sound, written in letters.', look: 'pinyin', hear: 'none' },
        ],
      },
      {
        k: 'round', ask: 'How many beats do you hear?', columns: 3, choices: [{ label: '1' }, { label: '2' }, { label: '3' }],
        items: [
          { word: 'nihao', show: 'meaning', ask: 'Which one is _pinyin_?', choices: [{ hanzi: '你好' }, { label: 'nǐ hǎo' }], answer: 1, because: 'Pinyin is the sound, in letters.' },
          { word: 'bukeqi', answer: 2, because: 'Three characters, so three beats.' },
          { word: 'cha', answer: 0, because: 'One character, so one beat.' },
        ],
      },
      {
        k: 'show', figure: 'word',
        cards: [{ word: 'ni', pieces: { ini: 'n', fin: 'i', tone: 3 } }],
        beats: [
          { say: 'A beat has three pieces. How it starts: the _initial_.', look: 'ini' },
          { say: 'The rest of it: the _final_.', look: 'fin', hear: 'none' },
          { say: 'And how your voice moves: the _tone_.', look: 'tone' },
        ],
      },
      {
        k: 'build', say: 'Now build the other beat. It has the same tone mark.', word: 'hao',
        syllable: { pieces: { ini: 'h', fin: 'ao', tone: 3 }, ini: ['n', 'h', 'l'], fin: ['ao', 'i', 'a'], tone: [1, 3] },
      },
      {
        k: 'round', ask: 'Find the piece.', show: 'pinyin', columns: 3,
        items: [
          { word: 'xin', ask: 'Which piece is the _initial_?', choices: [{ label: 'x' }, { label: 'in' }, { tunes: [1] }], answer: 0, because: 'The initial is how it starts.' },
          { word: 'cha', ask: 'Which piece is the _final_?', choices: [{ label: 'ch' }, { label: 'a' }, { tunes: [2] }], answer: 1, because: 'The final is the rest, after the start.' },
          { word: 'hen', ask: 'Which piece is the _tone_?', choices: [{ label: 'h' }, { label: 'en' }, { tunes: [3] }], answer: 2, because: 'The tone is how your voice moves.' },
        ],
      },
    ],
  },
  {
    id: 2, chapter: 1, title: 'The four tones', glyph: 'mā mà',
    steps: [
      {
        k: 'show', figure: 'tune', cards: MA,
        beats: [
          { say: 'Same letters, four tunes, four different words.', on: 0, hear: 'all' },
          { say: '_Tone 1_ is high and flat. Hold it like a long note.', on: 0 },
          { say: '_Tone 4_ falls fast, like a firm “No!”', on: 3 },
        ],
      },
      {
        k: 'round', ask: 'High or falling?', columns: 2, choices: HIGH_OR_FALLING,
        items: [
          { word: 'ai', answer: 1, versions: ['ai1', 'ai4'] },
          { word: 'xin', answer: 0, versions: ['xin1', 'xin4'] },
          { word: 'jiao', answer: 1, versions: ['jiao1', 'jiao4'] },
          { word: 'he', answer: 0, versions: ['he1', 'he4'] },
        ],
      },
      {
        k: 'show', figure: 'tune', cards: MA,
        beats: [
          { say: '_Tone 2_ rises, like asking “Huh?”', on: 1 },
          { say: '_Tone 3_ dips down low. Said alone, it comes back up.', on: 2 },
        ],
      },
      {
        k: 'round', ask: 'Rising or dipping?', columns: 2, choices: RISING_OR_DIPPING,
        items: [
          { word: 'ren', answer: 0, versions: ['ren2', 'ren3'] },
          { word: 'hao', answer: 1, versions: ['hao2', 'hao3'] },
          { word: 'guo', answer: 0, versions: ['guo2', 'guo3'] },
          { word: 'ni', answer: 1, versions: ['ni2', 'ni3'] },
        ],
      },
      {
        k: 'show', figure: 'tune', cards: MA,
        beats: [{ say: 'See the _mark_? It is a small picture of the tune.', on: 0, look: 'marks', hear: 'all' }],
      },
      {
        k: 'round', ask: 'Which tone do you hear?', columns: 2, choices: FOUR_TONES,
        items: [
          { word: 'xin', answer: 0 }, { word: 'ai', answer: 3 }, { word: 'shei', answer: 1 },
          { word: 'shui', answer: 2 }, { word: 'jiao', answer: 3 }, { word: 'cha', answer: 1 },
        ],
      },
      { k: 'read', say: 'Now you. Say it out loud, then check.', words: ['xin', 'ren', 'hao', 'ai'] },
    ],
  },
  {
    id: 3, chapter: 1, title: 'Tones in real words', glyph: '謝謝',
    steps: [
      {
        k: 'show', figure: 'tune',
        cards: [
          { word: 'xiexie', tunes: [4, 'light'], beats: [[280, 640], [740, 1010]] },
          { word: 'laoshi', tunes: ['low', 1], beats: [[140, 600], [690, 1080]] },
        ],
        beats: [
          { say: 'Some beats are _light_: short, soft, and with no mark.', on: 0 },
          { say: 'In a longer word or a sentence, tone 3 just stays _low_.', on: 1 },
        ],
      },
      {
        k: 'round', ask: 'Which tune do you hear?', columns: 3,
        items: [
          { word: 'dajia', answer: 0, tunes: [4, 1], choices: [{ tunes: [4, 1] }, { tunes: [1, 4] }, { tunes: [2, 1] }] },
          { word: 'xiexie', answer: 2, tunes: [4, 'light'], choices: [{ tunes: [1, 'light'] }, { tunes: [4, 4] }, { tunes: [4, 'light'] }], because: 'The second beat is short and light.' },
          { word: 'zaoan', answer: 1, tunes: ['low', 1], choices: [{ tunes: [1, 'low'] }, { tunes: ['low', 1] }, { tunes: [2, 1] }], because: 'It starts low, then goes high.' },
        ],
      },
      {
        k: 'show', figure: 'tune',
        cards: [
          { word: 'nihao', tunes: [2, 'low'], beats: [[140, 480], [600, 1100]] },
          { word: 'bukeqi', tunes: [2, 4, 4], beats: [[100, 430], [540, 800], [920, 1160]] },
        ],
        beats: [
          { say: 'Two tone 3s together? The first one _rises_.', on: 0 },
          { say: 'The pinyin keeps both marks. Only your voice changes.', on: 0, hear: 'none' },
          { say: '不 (bù) means “not”. Before tone 4 it _rises_ too: bú.', on: 1 },
        ],
      },
      {
        k: 'round', ask: 'Which tune do you hear?', columns: 3,
        items: [
          { word: 'zhongguo', answer: 1, tunes: [1, 2], choices: [{ tunes: [4, 2] }, { tunes: [1, 2] }, { tunes: [2, 1] }] },
          { word: 'taiwan', answer: 0, tunes: [2, 1], choices: [{ tunes: [2, 1] }, { tunes: [4, 1] }, { tunes: [1, 2] }] },
          { word: 'shuiguo', answer: 2, tunes: [2, 'low'], choices: [{ tunes: [4, 'low'] }, { tunes: [1, 1] }, { tunes: [2, 'low'] }], because: 'Two tone 3s: the first one rises.' },
        ],
      },
      { k: 'read', say: 'Your turn. Say it out loud, then check.', words: ['nihao', 'xiexie', 'bukeqi'] },
    ],
  },
  {
    id: 4, chapter: 1, title: 'Look inside a character', glyph: '人',
    steps: [
      {
        k: 'show', figure: 'character', cards: [{ word: 'ren' }, { hanzi: '學', pinyin: 'xué', meaning: 'to study', play: 'xue2' }],
        beats: [
          { say: 'You write a character in _strokes_, in a fixed order.', on: 0 },
          { say: 'Some have many. Taiwan uses these _traditional_ ones.', on: 1 },
        ],
      },
      {
        k: 'show', figure: 'character',
        cards: [{ word: 'ni', part: [0, 2] }, { word: 'ta', part: [0, 2] }, { hanzi: '們', pinyin: 'men', meaning: '(more than one)', play: 'men5', part: [0, 2] }],
        beats: [{ say: 'At the side, 人 becomes 亻. A clue: this is about _people_.', on: 0 }],
      },
      {
        k: 'round', ask: 'Which one has this part?', show: 'hanzi', columns: 3,
        items: [
          { word: 'ren', answer: 1, choices: [{ hanzi: '馬' }, { hanzi: '他' }, { hanzi: '女' }], because: 'It is 人, squeezed to the side.' },
          { hanzi: '們', pinyin: 'men', meaning: '(more than one)', play: 'men5', ask: 'Which part of 們 means “person”?', answer: 0, choices: [{ hanzi: '亻' }, { hanzi: '門' }, { hanzi: '女' }], because: 'It is 人, squeezed to the side.' },
        ],
      },
      {
        k: 'show', figure: 'character',
        cards: [{ word: 'nv' }, { word: 'ta_f', part: [0, 3] }, { hanzi: '媽', pinyin: 'mā', meaning: 'mom', play: 'ma1', part: [0, 3] }],
        beats: [
          { say: 'This one means _woman_.', on: 0 },
          { say: '他 and 她 sound the same. The _part_ says: he, or she.', on: 1 },
        ],
      },
      {
        k: 'round', ask: 'Which one has this part?', show: 'hanzi', columns: 3,
        items: [
          { word: 'nv', answer: 2, choices: [{ hanzi: '們' }, { hanzi: '他' }, { hanzi: '媽' }], because: 'The woman part is on its left.' },
          { word: 'ta_f', show: 'meaning', ask: 'Which one is “she”?', answer: 1, choices: [{ hanzi: '他' }, { hanzi: '她' }, { hanzi: '你' }], because: 'The woman part is on its left.' },
        ],
      },
      {
        k: 'show', figure: 'character',
        cards: [{ word: 'ma_horse' }, { hanzi: '媽', pinyin: 'mā', meaning: 'mom', play: 'ma1', part: [3, 13] }, { word: 'ma', part: [3, 13] }],
        beats: [
          { say: 'Other parts give the _sound_. This is mǎ, a horse.', on: 0 },
          { say: 'So with a woman beside it, this is mā: mom.', on: 1 },
          { say: 'With a mouth, it is _ma_. At the end, it asks yes or no.', on: 2 },
        ],
      },
      {
        k: 'round', ask: 'Look inside.', show: 'hanzi', columns: 3,
        items: [
          { hanzi: '媽', pinyin: 'mā', meaning: 'mom', play: 'ma1', ask: 'Which part of 媽 means “woman”?', answer: 0, choices: [{ hanzi: '女' }, { hanzi: '馬' }, { hanzi: '口' }], because: 'The woman part is on its left.' },
          { word: 'ma', ask: 'Which part tells you how 嗎 sounds?', answer: 2, choices: [{ hanzi: '口' }, { hanzi: '人' }, { hanzi: '馬' }], because: '馬 is mǎ, and 嗎 is ma.' },
        ],
      },
    ],
  },
];
