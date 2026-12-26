import assert from 'node:assert/strict';
import test from 'node:test';
import type { Flashcard } from '../../src/data/flashcards';
import {
  findSmartExamplesForWord,
  groupRankedExamples,
  includeVocabularyAudioExamples,
  onlyInsideOtherWords,
} from '../../src/utils/vocabulary/courseExamples';
import { createOtherWordFinder } from '../../src/utils/vocabulary/otherWords';
import { extractSearchVariants, extractWordVariants, sentenceMatchesForms, splitWordRanges } from '../../src/utils/vocabulary/wordForms';
import { isExampleSourceAvailable } from '../../src/utils/lesson/curriculumPosition';

const target: Flashcard = {
  id: 'B1L03-2-04',
  bookId: 1,
  lessonId: 3,
  partId: 2,
  front: '喜歡',
  back: 'to like',
};

function source(id: string, bookId: number, lessonId: number, partId: number): Flashcard {
  return {
    id,
    bookId,
    lessonId,
    partId,
    front: `source-${id}`,
    back: '',
    examples: [{ chinese: `我喜歡喝茶（${id}）。`, pinyin: 'wǒ xǐ huān hē chá', english: 'I like drinking tea.' }],
  };
}

test('example availability follows Book, Lesson, Part order', () => {
  assert.equal(isExampleSourceAvailable(target.id, source('B1L02-3-01', 1, 2, 3)), true);
  assert.equal(isExampleSourceAvailable(target.id, source('B1L03-1-08', 1, 3, 1)), true);
  assert.equal(isExampleSourceAvailable(target.id, source('B1L03-2-09', 1, 3, 2)), true);
  assert.equal(isExampleSourceAvailable(target.id, source('B1L03-3-01', 1, 3, 3)), false);
  assert.equal(isExampleSourceAvailable(target.id, source('B1L04-1-01', 1, 4, 1)), false);
  assert.equal(isExampleSourceAvailable(target.id, source('B2L01-1-01', 2, 1, 1)), false);
});

test('smart examples include the whole course; target card is Rank 1, others rank by curriculum proximity', () => {
  const cards = [
    source('B1L02-1-01', 1, 2, 1),
    source('B1L03-1-01', 1, 3, 1),
    source('B1L03-2-04', 1, 3, 2), // target itself -> rank 1
    source('B1L03-2-09', 1, 3, 2), // same part, different card -> rank 2
    source('B1L03-3-01', 1, 3, 3),
    source('B1L04-1-01', 1, 4, 1),
    source('B2L01-1-01', 2, 1, 1),
    source('B3L01-1-01', 3, 1, 1),
    source('B4L01-1-01', 4, 1, 1),
  ];

  const examples = findSmartExamplesForWord(cards, target.front, target.id);
  assert.deepEqual(examples.map((example) => example.sourceCardId), [
    'B1L03-2-04', // rank 1 — exact target card (Top match)
    'B1L03-2-09', // rank 2 — same-Part neighbor
    'B1L03-1-01', // rank 3 — same lesson, earlier Part
    'B1L03-3-01', // rank 3 — same lesson, later Part
    'B1L02-1-01', // rank 4 — previous lesson
    'B1L04-1-01', // rank 5 — later lesson
    'B2L01-1-01', // rank 5 — later book
    'B3L01-1-01',
    'B4L01-1-01',
  ]);
  assert.deepEqual(examples.map((example) => example.rank), [1, 2, 3, 3, 4, 5, 5, 5, 5]);
  assert.ok(examples.some((example) => example.sourceBookId === 4), 'book 4 examples are included');
});

test('same-part cards without matching target card rank as Rank 2, not Rank 1', () => {
  const neighbor = {
    ...source('B1L01-1-02', 1, 1, 1),
    front: '同學',
    examples: [{ chinese: '他是新同學。', pinyin: 'Tā shì xīn tóngxué.', english: 'He is the new classmate.' }],
  };

  // Target B1L01-1-01 (新) does not own this sentence, so neighbor is rank 2 (This lesson)
  const examples = findSmartExamplesForWord([neighbor], '新', 'B1L01-1-01');

  assert.equal(examples[0]?.sourceCardId, 'B1L01-1-02');
  assert.equal(examples[0]?.rank, 2);
});

test('cards without a trustworthy curriculum id do not receive course examples', () => {
  const examples = findSmartExamplesForWord(
    [source('B1L01-1-01', 1, 1, 1)],
    '喜歡',
    'custom-123',
  );

  assert.deepEqual(examples, []);
});

test('ranked examples group into the flashcard reading order', () => {
  const examples = [1, 2, 3, 4, 5].map((rank) => ({
    chinese: `例句${rank}`,
    pinyin: '',
    english: '',
    sourceCardId: `source-${rank}`,
    sourceFront: '喜歡',
    sourceBookId: 1,
    sourceLessonId: rank,
    sourcePartId: 1,
    rank,
  }));

  assert.deepEqual(
    groupRankedExamples(examples).map((group) => [group.id, group.examples.map((example) => example.rank)]),
    [
      ['current-match', [1]],
      ['this-lesson', [2, 3]],
      ['previous-lessons', [4]],
      ['other-lessons', [5]],
    ],
  );
});

test('search variants support slash alternatives, full-width separators, and optional characters', () => {
  assert.deepEqual(extractSearchVariants('腳踏車／自行車'), ['腳踏車', '自行車']);
  assert.deepEqual(extractSearchVariants('臺灣/台灣/台湾'), ['臺灣', '台灣', '台湾']);
  assert.deepEqual(extractSearchVariants('車（子）/汽車'), ['車子', '汽車', '車']);
  assert.deepEqual(extractSearchVariants('常（常）'), ['常常', '常']);
});

test('a saying keeps its comma, and a pattern finds its parts around the gap', () => {
  assert.deepEqual(extractSearchVariants('臺上一分鐘，臺下十年功'), ['臺上一分鐘，臺下十年功']);
  assert.deepEqual(extractSearchVariants('這還用說嗎？'), ['這還用說嗎']);
  assert.deepEqual(extractSearchVariants('……之一'), ['之一']);
  const [pattern] = extractSearchVariants('哪裡有……的道理？');
  assert.equal(pattern, '哪裡有……的道理');
  const sentence = '許多國家都承認那所大學的學位，貴國哪裡有不承認的道理？';
  assert.equal(sentenceMatchesForms(sentence, [pattern], 'Ph'), true);
  assert.deepEqual(splitWordRanges(sentence, [pattern]).map(([start, end]) => sentence.slice(start, end)), ['哪裡有', '的道理']);
  assert.equal(sentenceMatchesForms('他說的道理，哪裡有人懂？', [pattern], 'Ph'), false);
});

test('optional groups expand to every real spoken form, longest first', () => {
  assert.deepEqual(extractSearchVariants('（一）點（兒）'), ['一點兒', '一點', '點兒', '點']);
  assert.deepEqual(extractSearchVariants('有（一）點（兒）'), ['有一點兒', '有一點', '有點兒', '有點']);
  assert.deepEqual(extractSearchVariants('沒（有）空'), ['沒有空', '沒空']);
});

test('word variants combine both scripts and the display front', () => {
  // Longest-first: 3-glyph forms lead, then the 2-glyph alternatives (護士, 护士).
  assert.deepEqual(
    extractWordVariants('護理師', '護理師/護士', '护理师/护士'),
    ['護理師', '护理师', '護士', '护士'],
  );
  // Both scripts expand independently: traditional 一點兒 vs simplified 一点儿.
  assert.deepEqual(
    extractWordVariants('點', '（一）點（兒）', '（一）点（儿）'),
    ['一點兒', '一点儿', '一點', '點兒', '一点', '点儿', '點', '点'],
  );
});

test('longest form present wins within a rank group', () => {
  const full = {
    ...source('B4L01-1-01', 4, 1, 1),
    examples: [{ chinese: '我有一點兒累。', pinyin: '', english: '' }],
  };
  const short = {
    ...source('B4L01-1-02', 4, 1, 1),
    examples: [{ chinese: '我只知道一點。', pinyin: '', english: '' }],
  };
  const examples = findSmartExamplesForWord(
    [short, full],
    ['（一）點（兒）'],
    target.id,
  );
  // Same rank (5, later book): the sentence with the full form leads.
  assert.deepEqual(
    examples.map((example) => example.chinese),
    ['我有一點兒累。', '我只知道一點。'],
  );
});

test('Lesson 15 and 16 sets resolve Rank 2 for target cards without their own sentence', () => {
  const l15Target: Flashcard = {
    id: 'B1L15-1-01',
    bookId: 1,
    lessonId: 15,
    partId: 1,
    front: '生肖',
    back: '',
    examples: [],
  };
  const l15Neighbor: Flashcard = {
    id: 'B1L15-1-02',
    bookId: 1,
    lessonId: 15,
    partId: 1,
    front: '課',
    back: '',
    examples: [{
      chinese: '我們今天要學第十五課，老師會給我們介紹十二生肖。',
      pinyin: "Wǒmen jīntiān yào xué dì shíwǔ kè, lǎoshī huì gěi wǒmen jièshào shí'èr shēngxiào.",
      english: 'We are going to study Lesson 15 today; the teacher will introduce the twelve Chinese zodiac signs to us.',
    }],
  };
  const l15Other: Flashcard = {
    id: 'B1L15-1-10',
    bookId: 1,
    lessonId: 15,
    partId: 1,
    front: '一樣',
    back: '',
    examples: [{
      chinese: '華人和日本人都有十二生肖，十二生肖的動物也一樣嗎？',
      pinyin: "Huárén hé Rìběn rén dōu yǒu shí'èr shēngxiào, shí'èr shēngxiào de dòngwù yě yíyàng ma?",
      english: 'Both Chinese and Japanese people have the twelve zodiac animals. Are the animals of the twelve zodiac signs also the same?',
    }],
  };

  const rankedL15 = findSmartExamplesForWord([l15Target, l15Neighbor, l15Other], '生肖', l15Target.id);
  assert.equal(rankedL15[0]?.sourceCardId, 'B1L15-1-02');
  assert.equal(rankedL15[0]?.rank, 2);
  assert.equal(rankedL15[1]?.sourceCardId, 'B1L15-1-10');
  assert.equal(rankedL15[1]?.rank, 2);

  // L16 grouped set: 這次 (04), 上次 (05), 下次 (06)
  const l16Target: Flashcard = {
    id: 'B1L16-1-04',
    bookId: 1,
    lessonId: 16,
    partId: 1,
    front: '這次',
    back: '',
    examples: [],
  };
  const l16Neighbor: Flashcard = {
    id: 'B1L16-1-06',
    bookId: 1,
    lessonId: 16,
    partId: 1,
    front: '下次',
    back: '',
    examples: [{
      chinese: '上次我們吃牛肉麵，這次也吃牛肉麵，下次吃別的吧。',
      pinyin: 'Shàng cì wǒmen chī niúròumiàn, zhè cì yě chī niúròumiàn, xià cì chī bié de ba.',
      english: "Last time we ate beef noodles, this time we also ate beef noodles; let's eat something else next time.",
    }],
  };

  const rankedL16 = findSmartExamplesForWord([l16Target, l16Neighbor], '這次', l16Target.id);
  assert.equal(rankedL16[0]?.sourceCardId, 'B1L16-1-06');
  assert.equal(rankedL16[0]?.rank, 2);
});


function plateCard(id: string, lessonId: number, partId: number, front: string, chinese: string, audioFile?: string): Flashcard {
  return {
    id, bookId: 1, lessonId, partId, front, back: '',
    examples: [{ chinese, pinyin: '', english: '', ...(audioFile ? { audio: { voice: 'book' as const, file: audioFile } } : {}) }],
  };
}

test('a sentence on several cards shows once, at its best rank, keeping a recording', () => {
  const examples = findSmartExamplesForWord([
    plateCard('B1L11-3-06', 11, 3, '盤', '這幾盤菜都是我媽媽做的。'),
    plateCard('B1L11-3-07', 11, 3, '盤子', '這幾盤菜都是我媽媽做的。', 'b1l11.mp3'),
    plateCard('B1L11-3-05', 11, 3, '菜', '我們要點幾盤菜？'),
  ], '盤', 'B1L11-3-06', 'M');
  assert.deepEqual(examples.map((example) => [example.rank, example.chinese]), [
    [1, '這幾盤菜都是我媽媽做的。'],
    [2, '我們要點幾盤菜？'],
  ]);
  assert.equal(examples[0].audio?.file, 'b1l11.mp3');
});

test('a line printed twice with other marks is one sentence, and the recording goes to the copy that stays', () => {
  const book = plateCard('B1L01-1-17', 1, 1, '台灣', 'A：你喜歡臺灣嗎？ B：我喜歡臺灣。');
  const own = plateCard('B1L01-1-17', 1, 1, '台灣', 'A:你喜歡台灣嗎？ B:我喜歡台灣。', 'b1l01.mp3');
  const merged = includeVocabularyAudioExamples([book], [own], 'B1L01-1-17');
  assert.deepEqual(merged[0].examples?.map((example) => [example.chinese, example.audio?.file]), [['A：你喜歡臺灣嗎？ B：我喜歡臺灣。', 'b1l01.mp3']]);
  const neighbour = plateCard('B1L01-1-18', 1, 1, '嗎', 'A: 你喜歡臺灣嗎? B: 我喜歡臺灣。');
  assert.equal(findSmartExamplesForWord([own, neighbour], ['台灣', '臺灣'], 'B1L01-1-17', 'N').length, 1);
});

test('a sentence that has the character only inside another word is left out, except on the card itself', () => {
  const cards = [
    plateCard('B1L11-3-06', 11, 3, '盤', '這個鍵盤是我的。'),
    plateCard('B1L11-3-08', 11, 3, '電腦', '這部電腦的鍵盤壞了。'),
    plateCard('B1L11-3-09', 11, 3, '鍵盤', '鍵盤上有一盤水果。'),
  ];
  const examples = findSmartExamplesForWord(cards, '盤', 'B1L11-3-06', 'M', { containingWords: ['鍵盤'] });
  assert.deepEqual(examples.map((example) => example.chinese), ['這個鍵盤是我的。', '鍵盤上有一盤水果。']);
});

test('every kind of separable word matches a sentence that splits it, and both parts are found', () => {
  const sentence = '王小姐的男朋友不愛她了，真的傷了她的心。';
  for (const pos of ['V-sep', 'Vs-sep', 'Vp-sep', 'Vi/V-sep']) assert.equal(sentenceMatchesForms(sentence, ['傷心'], pos), true, pos);
  assert.equal(sentenceMatchesForms(sentence, ['傷心'], 'Vs'), false);
  const parts = (text: string, form: string) => splitWordRanges(text, [form]).map(([start, end]) => text.slice(start, end));
  assert.deepEqual(parts(sentence, '傷心'), ['傷', '心']);
  assert.deepEqual(parts('媽媽把我嚇了一跳。', '嚇一跳'), ['嚇', '一跳']);
  assert.equal(sentenceMatchesForms('媽媽把我嚇了一跳。', ['嚇一跳'], 'Ph'), true);
  // The closest pair, not the 救 in 救護車.
  assert.deepEqual(splitWordRanges('救護車要救人一命。', ['救命']), [[4, 5], [7, 8]]);
  assert.deepEqual(splitWordRanges('我的頭很疼，你可以幫我去藥房買藥嗎？', ['藥局']), []);
});

test('only the inside of a phrase may stand between the two parts of a separable word', () => {
  const split = (sentence: string, form: string) => sentenceMatchesForms(sentence, [form], 'V-sep');
  assert.equal(split('下個月放四天假，我打算去旅行。', '放假'), true);
  assert.equal(split('可以請你幫我一個忙嗎？', '幫忙'), true);
  assert.equal(split('路上有很多車。', '上車'), false);
  assert.equal(split('你往前走，過第二個十字路口，就到了。', '走路'), false);
  assert.equal(split('拜完祖先才能吃年夜飯。', '拜年'), false);
  assert.equal(split('下個星期華語課有期中考。', '下課'), false);
  assert.equal(split('我本來打算下星期騎車環島。', '下車'), false);
});

test('onlyInsideOtherWords needs every use covered and at least one use', () => {
  assert.equal(onlyInsideOtherWords('我愛吃水果。', ['水'], ['水果']), true);
  assert.equal(onlyInsideOtherWords('我愛吃水果，也愛喝水。', ['水'], ['水果']), false);
  assert.equal(onlyInsideOtherWords('找您七百塊錢。', ['找錢'], ['找錢包']), false);
  assert.equal(onlyInsideOtherWords('我愛吃水果。', ['水'], []), false);
  // In two parts, one of them lost in another word is enough.
  assert.equal(onlyInsideOtherWords('我每天早上七點去學校運動。', ['上學'], ['早上']), true);
  assert.equal(onlyInsideOtherWords('我常上網訂車票。', ['上車'], ['車票']), true);
  assert.equal(onlyInsideOtherWords('找您七百塊錢。', ['找錢'], ['錢包']), false);
});

test('other words: only for one character, and only when the longer word means something else', () => {
  const vocab = [
    { id: 'a', front: '盤子', back: 'plate', pos: 'N' },
    { id: 'b', front: '鍵盤', back: 'keyboard', pos: 'N' },
    { id: 'c', front: '籃球', back: 'basketball', pos: 'N' },
    { id: 'd', front: '讀書', back: 'to study', pos: 'V-sep' },
    { id: 'e', front: '語言交換', back: 'language exchange', pos: 'Ph' },
    { id: 'f', front: '生活費', back: 'living expenses', pos: 'N' },
  ].map((entry) => ({ ...entry, bookId: 1, lessonId: 1 }) as Flashcard);
  const find = createOtherWordFinder(vocab);
  assert.deepEqual(find(['盤', '盘'], 'plate of'), ['鍵盤']);
  assert.deepEqual(find(['球'], 'ball'), []);
  assert.deepEqual(find(['讀'], 'to read'), []);
  assert.deepEqual(find(['換'], 'to change'), []);
  assert.deepEqual(find(['生活'], 'life'), []);
  assert.deepEqual(find(['盤'], ''), []);
});

test('other words of a separable word: what its verb or its object can be lost in', () => {
  const vocab = [
    { id: 'a', front: '上課', back: 'to go to class', pos: 'V-sep' },
    { id: 'b', front: '早上', back: 'morning', pos: 'N' },
    { id: 'c', front: '課本', back: 'textbook', pos: 'N' },
    { id: 'd', front: '功課', back: 'homework', pos: 'N' },
    { id: 'e', front: '中文課', back: 'Chinese class', pos: 'N' },
    { id: 'f', front: '上課時間', back: 'class hours', pos: 'N' },
    { id: 'g', front: '下課', back: 'to finish', pos: 'V-sep' },
    { id: 'h', front: '肚子', back: 'belly', pos: 'N' },
    { id: 'i', front: '話', back: 'words', pos: 'N' },
    { id: 'j', front: '的話', back: 'if', pos: 'Ptc' },
  ].map((entry) => ({ ...entry, bookId: 1, lessonId: 1 }) as Flashcard);
  const find = createOtherWordFinder(vocab);
  assert.deepEqual(find(['上課', '上课'], 'to go to class', 'V-sep'), ['早上', '課本', '功課']);
  assert.deepEqual(find(['上課', '上课'], 'to go to class', 'V'), []);
  assert.deepEqual(find(['拉肚子'], 'to have diarrhea', 'V-sep'), []);
  assert.deepEqual(find(['說話'], 'to speak', 'V-sep'), []);
});
