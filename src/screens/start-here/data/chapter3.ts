import type { Choice, StartHereLesson } from './types';

const PEOPLE: Choice[] = [{ label: 'teacher' }, { label: 'student' }, { label: 'Mr.' }, { label: 'Miss' }, { label: 'Mrs.' }];

export const CHAPTER_3: StartHereLesson[] = [
  {
    id: 11, chapter: 3, title: 'I, you, he, she', glyph: '我',
    steps: [
      {
        k: 'show', figure: 'word', cards: [{ word: 'wo' }, { word: 'ni' }, { word: 'ta' }, { word: 'ta_f' }],
        beats: [
          { say: 'This is _I_. It is also _me_.', on: 0 },
          { say: 'And this is _you_.', on: 1 },
          { say: '_He_ and _she_ sound the same.', on: 2 },
        ],
      },
      {
        k: 'round', ask: 'Who is it?', columns: 2,
        items: [
          { word: 'wo', answer: 1, choices: [{ label: 'You' }, { label: 'I' }] },
          { word: 'ta', answer: 0, choices: [{ label: 'He' }, { label: 'You' }] },
          { word: 'ni', answer: 1, choices: [{ label: 'I' }, { label: 'You' }] },
        ],
      },
      {
        k: 'show', figure: 'word', cards: [{ word: 'ni' }, { word: 'ni_f' }],
        beats: [{ say: 'To a woman, you can also write 妳. The same sound.', on: 1 }],
      },
      {
        k: 'show', figure: 'word', cards: [{ word: 'women' }, { word: 'nimen' }, { word: 'tamen' }],
        beats: [
          { say: 'Add 們 and it is more than one. I becomes _we_.', on: 0 },
          { say: '“You” and “he” do the same. Hear all three.', on: 0, hear: 'all' },
        ],
      },
      {
        k: 'round', ask: 'Who is it?', columns: 2,
        items: [
          { word: 'women', answer: 0, choices: [{ label: 'We' }, { label: 'They' }] },
          { word: 'tamen', answer: 0, choices: [{ label: 'They' }, { label: 'He' }] },
          { word: 'nimen', answer: 1, choices: [{ label: 'We' }, { label: 'You (plural)' }] },
        ],
      },
      {
        k: 'show', figure: 'word', cards: [{ word: 'shi' }, { word: 'ren' }],
        beats: [
          { say: '是 is _am_, _is_, _are_: before a person or a thing.', on: 0 },
          { say: 'And this is a _person_. You have seen it inside 你.', on: 1 },
        ],
      },
      {
        k: 'round', ask: 'Read it. What does it mean?', show: 'hanzi', columns: 2,
        items: [
          { word: 'shi', answer: 0, choices: [{ label: 'is' }, { label: 'person' }] },
          { word: 'ta', answer: 1, choices: [{ label: 'you' }, { label: 'he' }] },
          { word: 'wo', answer: 0, choices: [{ label: 'I' }, { label: 'he' }] },
          { word: 'ren', answer: 1, choices: [{ label: 'is' }, { label: 'person' }] },
          { word: 'women', answer: 1, choices: [{ label: 'they' }, { label: 'we' }] },
        ],
      },
      { k: 'read', say: 'Say it out loud, then check.', words: ['wo', 'ni', 'ta', 'women'] },
    ],
  },
  {
    id: 12, chapter: 3, title: 'Your first conversation', glyph: '老師',
    steps: [
      {
        k: 'show', figure: 'word', cards: [{ word: 'laoshi' }, { word: 'xuesheng' }],
        beats: [{ say: 'Your _teacher_.', on: 0 }, { say: 'And you, the _student_.', on: 1 }],
      },
      {
        k: 'build', say: 'Build your first sentence. There is no word for “a”.', meaning: 'I am a student.',
        play: { file: 'grammar-studio/v1/fd20dc2ff147.mp3', start: 0, end: 1.7 }, sentence: { words: ['wo', 'shi', 'xuesheng'], extra: ['laoshi', 'ta'] },
      },
      {
        k: 'show', figure: 'word', cards: [{ word: 'xiansheng' }, { word: 'xiaojie' }, { word: 'taitai' }],
        beats: [
          { say: 'In Chinese, the _family name_ comes first.', on: 0, hear: 'none' },
          { say: '_Mr._ comes after it: Wáng xiānshēng.', on: 0 },
          { say: 'So do _Miss_ and _Mrs._', on: 1, hear: 'all' },
        ],
      },
      {
        k: 'round', ask: 'Who is it?', columns: 2,
        items: [
          { word: 'laoshi', answer: 0, choices: [PEOPLE[0], PEOPLE[1]] },
          { word: 'xiaojie', answer: 1, choices: [PEOPLE[4], PEOPLE[3]] },
          { word: 'xuesheng', answer: 1, choices: [PEOPLE[0], PEOPLE[1]] },
          { word: 'xiansheng', answer: 0, choices: [PEOPLE[2], PEOPLE[3]] },
          { word: 'taitai', answer: 1, choices: [PEOPLE[2], PEOPLE[4]] },
        ],
      },
      { k: 'read', say: 'Say it out loud, then check.', words: ['laoshi', 'xuesheng', 'xiansheng', 'xiaojie'] },
      {
        k: 'show', figure: 'word', cards: [{ word: 'shei' }, { word: 'xin' }, { word: 'tongxue' }],
        beats: [
          { say: 'Three words from Lesson 1. This one is _who_.', on: 0 },
          { say: 'This one is _new_.', on: 1 },
          { say: 'And this is a _classmate_.', on: 2 },
        ],
      },
      {
        k: 'build', say: 'Now use them.', meaning: 'He is a new classmate.',
        play: { file: 'B1-01-1-2.mp3', start: 13.19, end: 15.66 }, sentence: { words: ['ta', 'shi', 'xin', 'tongxue'], extra: ['wo'] },
      },
      {
        k: 'show', figure: 'scene', picture: 'classmate',
        cards: [
          { hanzi: '她是誰？', pinyin: 'Tā shì shéi?', meaning: 'Who is she?', play: { file: 'B1-01-1-1.mp3', start: 1.7, end: 3.2 } },
          { hanzi: '她是新同學。', pinyin: 'Tā shì xīn tóngxué.', meaning: 'She is a new classmate.', play: { file: 'B1-01-1-1.mp3', start: 3.95, end: 6.2 } },
        ],
        beats: [
          { say: 'This is how _Lesson 1_ begins. You know every word.', on: 0 },
          { say: 'You just read Chinese.', on: 1 },
        ],
      },
    ],
  },
];
