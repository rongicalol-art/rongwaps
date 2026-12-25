import assert from 'node:assert/strict';
import test from 'node:test';
import type { FixItem, ListenBuildItem, MatchPairsItem, OrderBuildItem, PracticeSentence, SameMeaningItem, SlotBuildItem, SortGroupsItem, StoryOrderItem } from '../../src/types/models';
import { checkMatchPair, checkSortCard } from '../../src/utils/grammar/grammarPracticePicks';
import { checkOrderBuild, checkStoryOrder } from '../../src/utils/grammar/grammarPracticeSequence';
import { validateGrammarPractice } from '../../src/utils/grammar/validateGrammarPractice';

const sentence = (traditional: string): PracticeSentence => ({ traditional, pinyin: 'pinyin', english: 'English' });
const tile = (traditional: string) => ({ traditional, pinyin: 'pinyin' });
const validate = (item: Parameters<typeof validateGrammarPractice>[0]['items'][number]) => validateGrammarPractice({ bookPage: 1, title: 'T', items: [item] }, 'p').map((issue) => issue.message);

test('same-meaning requires two distinct complete sentences, a boolean key, and an explanation', () => {
  const pair: SameMeaningItem = {
    id: 'meaning', source: 'own', kind: 'same-meaning', prompt: 'Same meaning?',
    sentences: [sentence('我先吃飯，再看書。'), sentence('我先看書，再吃飯。')],
    same: false, note: 'The order of eating and reading is reversed.',
  };
  assert.deepEqual(validate(pair), []);
  assert.match(validate({ ...pair, sentences: [pair.sentences[0]] } as unknown as SameMeaningItem).join(), /exactly two/);
  assert.match(validate({ ...pair, sentences: [pair.sentences[0], pair.sentences[0]] }).join(), /identical copies/);
  assert.match(validate({ ...pair, sentences: [pair.sentences[0], { ...pair.sentences[1], english: '' }] }).join(), /English are all required/);
  assert.match(validate({ ...pair, same: 'false' } as unknown as SameMeaningItem).join(), /true or false/);
  assert.match(validate({ ...pair, note: '' }).join(), /note must explain/);
  assert.match(validate({ ...pair, source: 'p.208 #1' }).join(), /own comparison/);
});

const order: OrderBuildItem = {
  id: 'o', source: 'own', kind: 'order-build', prompt: 'Say it.',
  tiles: [tile('是'), tile('家樂'), tile('叫'), tile('不'), tile('美國人')],
  accepted: [{ order: ['家樂', '不', '是', '美國人'], sentence: sentence('家樂不是美國人。') }],
  repairs: [
    { placed: ['叫'], note: '叫 gives a name.' },
    { before: ['是', '不'], note: '不 goes first.' },
    { notFirst: '家樂', note: 'Start with who.' },
  ],
  fallbackRepair: 'Fallback.',
};

test('order-build: the accepted order is right, and a wrong one is repaired by the first matching note', () => {
  assert.equal(checkOrderBuild(order, ['家樂', '不', '是', '美國人']).correct, true);
  assert.equal(checkOrderBuild(order, ['家樂', '是', '不', '美國人']).note, '不 goes first.');
  assert.equal(checkOrderBuild(order, ['家樂', '叫', '美國人']).note, '叫 gives a name.');
  assert.equal(checkOrderBuild(order, ['美國人', '家樂']).note, 'Add 不 after 家樂.');
  assert.equal(checkOrderBuild(order, ['家樂', '美國人', '不', '是']).note, 'Move 美國人 after 是.');
  assert.deepEqual(validate(order), []);
});

test('order-build: more than one accepted order is allowed, and misplaced words are measured against the closest', () => {
  const two: OrderBuildItem = {
    ...order,
    accepted: [
      { order: ['家樂', '不', '是', '美國人'], sentence: sentence('a') },
      { order: ['美國人', '家樂', '不', '是'], sentence: sentence('b') },
    ],
  };
  assert.equal(checkOrderBuild(two, ['美國人', '家樂', '不', '是']).correct, true);
  assert.deepEqual(checkOrderBuild(two, ['家樂', '是', '不', '美國人']).positions, [1, 2]);
  assert.deepEqual(checkOrderBuild(two, ['美國人', '家樂', '是', '不']).positions, [2, 3]);
});

test('order-build: omissions preserve correctly ordered words and explain the missing word', () => {
  const result = checkOrderBuild(order, ['家樂', '是', '美國人']);
  assert.equal(result.correct, false);
  assert.equal(result.title, 'Keep going');
  assert.equal(result.note, 'Add 不 before 是.');
  assert.deepEqual(result.positions, []);
  assert.deepEqual(result.mark, []);
});

test('order-build: a surplus repeated word marks only that occurrence', () => {
  const result = checkOrderBuild(order, ['家樂', '不', '不', '是', '美國人']);
  assert.equal(result.note, 'Remove the extra 不.');
  assert.deepEqual(result.positions, [2]);
  assert.deepEqual(result.mark, ['不']);
});

test('order-build: feedback and marks describe the same authored error', () => {
  const result = checkOrderBuild(order, ['家樂', '叫', '是', '不', '美國人']);
  assert.equal(result.note, '叫 gives a name.');
  assert.deepEqual(result.positions, [1]);
  const swapped = checkOrderBuild(order, ['家樂', '是', '不', '美國人']);
  assert.equal(swapped.note, '不 goes first.');
  assert.deepEqual(swapped.positions, [1, 2]);
});

test('order-build: moving one word does not blame every word it passed', () => {
  const result = checkOrderBuild(order, ['家樂', '美國人', '不', '是']);
  assert.equal(result.note, 'Move 美國人 after 是.');
  assert.deepEqual(result.positions, [1]);
});

test('order-build: move advice changes an unsatisfied relationship, including repeated words', () => {
  const phrase: OrderBuildItem = {
    ...order, repairs: [],
    accepted: [{ order: ['我', '今天', '去', '學校'], sentence: sentence('我今天去學校。') }],
  };
  const shifted = checkOrderBuild(phrase, ['今天', '我', '去', '學校']);
  assert.equal(shifted.note, 'Move 今天 after 我.');
  assert.deepEqual(shifted.positions, [0]);
  const repeated: OrderBuildItem = {
    ...phrase,
    accepted: [{ order: ['飯店', '又', '大', '又', '舒服'], sentence: sentence('飯店又大又舒服。') }],
  };
  const result = checkOrderBuild(repeated, ['又', '飯店', '大', '又', '舒服']);
  assert.equal(result.note, 'Move 又 after 飯店.');
  assert.deepEqual(result.positions, [0]);
});

test('order-build: needs at least one wrong tile, and a repeated tile is fine when the answer repeats it', () => {
  assert.ok(validate({ ...order, tiles: order.tiles.filter((entry) => entry.traditional !== '叫') }).some((message) => /every tile is right/.test(message)));
  const doubled: OrderBuildItem = {
    ...order,
    tiles: [tile('飯店'), tile('又'), tile('又'), tile('大'), tile('舒服'), tile('很')],
    accepted: [{ order: ['飯店', '又', '大', '又', '舒服'], sentence: sentence('飯店又大又舒服。') }],
  };
  assert.equal(validate(doubled).some((message) => /repeats/.test(message)), false);
  assert.ok(validate({ ...order, tiles: [...order.tiles, tile('不')] }).some((message) => /repeats/.test(message)), 'a word the answer uses once may not be doubled');
});

/** The former L8 好看 order-build item (before the Book 1 page rewrite), kept as an engine fixture. */
const MOVIE_ITEM = {"id": "l8g1-p1", "source": "p.186 #1", "prompt": "You enjoy this film. Describe it with 好 or 難.", "quiet": true, "kind": "order-build", "tiles": [{"traditional": "很", "pinyin": "hěn"}, {"traditional": "看", "pinyin": "kàn"}, {"traditional": "難", "simplified": "难", "pinyin": "nán"}, {"traditional": "這部電影", "simplified": "这部电影", "pinyin": "zhè bù diànyǐng"}, {"traditional": "好", "pinyin": "hǎo"}, {"traditional": "我很喜歡", "pinyin": "wǒ hěn xǐhuan", "simplified": "我很喜欢"}], "accepted": [{"order": ["這部電影", "很", "好", "看", "我很喜歡"], "sentence": {"traditional": "這部電影很好看，我很喜歡。", "pinyin": "Zhè bù diànyǐng hěn hǎokàn, wǒ hěn xǐhuān.", "english": "This movie is very good; I like it a lot.", "simplified": "这部电影很好看，我很喜欢。"}}, {"order": ["這部電影", "好", "看"], "sentence": {"traditional": "這部電影好看。", "pinyin": "Zhè bù diànyǐng hǎokàn.", "english": "This movie is good to watch.", "simplified": "这部电影好看。"}}, {"order": ["這部電影", "很", "好", "看"], "sentence": {"traditional": "這部電影很好看。", "pinyin": "Zhè bù diànyǐng hěn hǎokàn.", "english": "This movie is very good to watch.", "simplified": "这部电影很好看。"}}], "repairs": [{"placed": ["難"], "mark": ["難"], "note": "You like watching the movie, so describe it with 好看 rather than 難看."}], "fallbackRepair": "Put 好 before 看 to describe a movie that is good to watch.", "successNote": "好看 means good to watch."} as OrderBuildItem;

test('order-build: the movie screenshot answers its prompt without copying the whole book sentence', () => {
  const movie = MOVIE_ITEM;
  for (const words of [['這部電影', '好', '看'], ['這部電影', '很', '好', '看'], movie.accepted[0].order]) {
    const result = checkOrderBuild(movie, words);
    assert.equal(result.correct, true);
    assert.equal(result.note, '好看 means good to watch.');
    assert.deepEqual(result.positions, []);
    assert.ok(result.answer);
  }
  const missing = checkOrderBuild(movie, ['這部電影', '看']);
  assert.equal(missing.correct, false);
  assert.equal(missing.note, 'Add 好 before 看.');
  assert.deepEqual(missing.positions, []);
  const reversed = checkOrderBuild(movie, ['這部電影', '看', '好']);
  assert.equal(reversed.correct, false);
  assert.match(reversed.note ?? '', /Move 看 after 好|Move 好 before 看/);
  assert.equal(reversed.positions.length, 1);
  const wrongMeaning = checkOrderBuild(movie, ['這部電影', '難', '看']);
  assert.equal(wrongMeaning.correct, false);
  assert.match(wrongMeaning.note ?? '', /好看 rather than 難看/);
  assert.deepEqual(wrongMeaning.positions, [1]);
});

test('order-build: a missing repeated word keeps the first occurrence correct', () => {
  const repeated: OrderBuildItem = {
    ...order,
    accepted: [{ order: ['我', '聽', '聽', '看'], sentence: sentence('我聽聽看。') }],
  };
  const result = checkOrderBuild(repeated, ['我', '聽', '看']);
  assert.equal(result.note, 'Add 聽 before 看.');
  assert.deepEqual(result.positions, []);
});

const listen: ListenBuildItem = {
  id: 'ln', source: 'own', kind: 'listen-build', prompt: 'Tap what you hear.',
  clip: { reading: 'B1L01-R01', line: 4, file: 'B1-01-1-1.mp3', start: 22.69, end: 24.52 },
  tiles: [tile('漂亮'), tile('是'), tile('她'), tile('不'), tile('很')],
  accepted: [{ order: ['她', '很', '漂亮'], sentence: sentence('她很漂亮。') }],
  repairs: [
    { placed: ['是'], note: 'No 是.' },
    { placed: ['不'], title: 'That is not what you heard', note: 'Heard 很.' },
    { before: ['漂亮', '很'], note: '很 first.' },
    { notFirst: '她', note: 'Start with who.' },
  ],
  fallbackRepair: 'Listen again.',
};

test('listen-build: only the order that was said is right, and a wrong word says what was heard', () => {
  assert.equal(checkOrderBuild(listen, ['她', '很', '漂亮']).correct, true);
  assert.equal(checkOrderBuild(listen, ['她', '不', '漂亮']).title, 'That is not what you heard');
  assert.equal(checkOrderBuild(listen, ['她', '是', '漂亮']).note, 'No 是.');
  assert.equal(checkOrderBuild(listen, ['她', '漂亮', '很']).note, '很 first.');
  assert.equal(checkOrderBuild(listen, ['很', '她', '漂亮']).note, 'Start with who.');
  assert.equal(checkOrderBuild(listen, ['她', '漂亮']).note, 'Listen again.');
  assert.deepEqual(validate(listen), []);
});

test('listen-build validation: one right answer, no Chinese before the answer, a short real clip, tiles that spell the sentence', () => {
  const twoAnswers = { ...listen, accepted: [...listen.accepted, { order: ['很', '她', '漂亮'], sentence: sentence('很她漂亮。') }] };
  assert.ok(validate(twoAnswers).some((message) => /exactly one must be right/.test(message)));
  assert.ok(validate({ ...listen, prompt: 'Build 她很漂亮.' }).some((message) => /must not show Chinese/.test(message)));
  assert.ok(validate({ ...listen, sub: '她很漂亮' }).some((message) => /must not show Chinese/.test(message)));
  assert.ok(validate({ ...listen, prompt: undefined }).some((message) => /prompt is required/.test(message)));
  assert.ok(validate({ ...listen, clip: { ...listen.clip, end: listen.clip.start + 9 } }).some((message) => /at most 6s/.test(message)));
  assert.ok(validate({ ...listen, clip: { ...listen.clip, end: listen.clip.start } }).some((message) => /at most 6s/.test(message)));
  assert.ok(validate({ ...listen, clip: { ...listen.clip, reading: 'L1' } }).some((message) => /must name its dialogue/.test(message)));
  assert.ok(validate({ ...listen, clip: { ...listen.clip, file: 'tts.wav' } }).some((message) => /not a book track/.test(message)));
  assert.ok(validate({ ...listen, accepted: [{ order: ['她', '很', '漂亮'], sentence: sentence('她不漂亮。') }] }).some((message) => /not its tiles in order/.test(message)));
  assert.ok(validate({ ...listen, tiles: listen.tiles.filter((entry) => entry.traditional !== '是' && entry.traditional !== '不') }).some((message) => /every tile is right/.test(message)));
});

const words = (text: string) => text.split(' ').map((word) => ({ traditional: word }));
const move: FixItem = {
  id: 'f', source: 'own', kind: 'fix',
  wrong: words('我 吃 飯 完 了 。'), right: words('我 吃 完 飯 了 。'), wrongAt: 3, rightAt: 2,
  hint: '“Finished” stays with its verb.', result: sentence('我吃完飯了。'), successNote: '完 follows its verb.',
};
const swap: FixItem = {
  ...move,
  wrong: words('雖然 很 貴 ， 所以 我 喜歡 。'), right: words('雖然 很 貴 ， 可是 我 喜歡 。'), wrongAt: 4, rightAt: 4,
  tiles: [tile('可是'), tile('因為')], repairs: [{ placed: ['因為'], note: 'It is no reason.' }],
  hint: 'The second part turns.', result: sentence('雖然很貴，可是我喜歡。'),
};

test('fix: a word that moves, is swapped or leaves is a valid item', () => {
  assert.deepEqual(validate(move), []);
  assert.deepEqual(validate(swap), []);
  assert.deepEqual(validate({ ...move, wrong: words('他 是 姓 李 。'), right: words('他 姓 李 。'), wrongAt: 1, rightAt: undefined, result: sentence('他姓李。') }), []);
});

test('fix validation: one word changes, the rule never names it, and every wrong word explains itself', () => {
  const says = (item: FixItem, message: RegExp) => assert.match(validate(item).join('\n'), message);
  says({ ...move, hint: '完 follows its verb.' }, /hint names the wrong word/);
  says({ ...move, result: sentence('我吃飯完了。') }, /not the right sentence/);
  says({ ...move, right: words('我 吃 完 麵 了 。') }, /differ in more than the marked word/);
  says({ ...move, wrongAt: undefined, wrong: words('我 吃 飯 了 。') }, /missing word cannot be tapped/);
  says({ ...move, tiles: [tile('完')] }, /only for a word that is swapped/);
  says({ ...swap, repairs: [] }, /因為 needs a repair/);
  says({ ...swap, tiles: [tile('因為'), tile('但是')] }, /可是 must be one of the tiles/);
  says({ ...swap, tiles: [tile('可是'), tile('因為'), tile('所以')] }, /所以 is the word being replaced/);
  says({ ...swap, wrong: words('所以 很 貴 ， 所以 我 喜歡 。'), right: words('所以 很 貴 ， 可是 我 喜歡 。') }, /stands in the sentence twice/);
});

test('a listening item plays a short book clip and prints no Chinese before the answer', () => {
  const heard: SlotBuildItem = {
    id: 'v', source: 'own', kind: 'slot-build', prompt: 'Play it, then tap what you hear.', free: true,
    listen: { clip: { file: 'B2-01-1-1.mp3', start: 1, end: 3 }, who: '良介' },
    lines: [{ segments: [{ type: 'slot', id: 's1', answers: ['我'] }, { type: 'slot', id: 's2', answers: ['想'] }, { type: 'text', traditional: '。' }] }],
    tiles: [tile('我'), tile('想'), tile('要')], repairs: [{ placed: ['要'], note: 'You hear xiǎng.' }], fallbackRepair: 'Listen again.', result: sentence('我想。'),
  };
  assert.deepEqual(validate(heard), []);
  assert.match(validate({ ...heard, listen: { clip: { file: 'tts.wav', start: 1, end: 3 } } }).join(), /not a book track/);
  assert.match(validate({ ...heard, listen: { clip: { file: 'B2-01-1-1.mp3', start: 1, end: 12 } } }).join(), /at most 7s/);
  assert.match(validate({ ...heard, prompt: '他說：我想' }).join(), /must not show Chinese/);
  assert.match(validate({ ...heard, lines: [{ segments: [{ type: 'text', traditional: '今天' }, ...heard.lines[0].segments] }] }).join(), /no Chinese printed/);
});

const match: MatchPairsItem = {
  id: 'm', source: 'own', kind: 'match-pairs', prompt: 'Match.',
  lines: [
    { sentence: sentence('因為他很累，'), note: 'Tired → rest.' },
    { sentence: sentence('因為學校很遠，'), note: 'Far → not walking.' },
    { sentence: sentence('因為明天是生日，'), note: 'Birthday → gift.' },
  ],
  replies: [
    { sentence: sentence('所以我不想走路去。'), answers: 1 },
    { sentence: sentence('所以我想吃牛肉麵。'), note: 'Nothing about food.' },
    { sentence: sentence('所以他在家休息。'), answers: 0 },
    { sentence: sentence('所以我要買禮物。'), answers: 2 },
  ],
};

test('match-pairs: the right reply matches; a wrong one says what the line needs, a trap says why it fits nothing', () => {
  assert.equal(checkMatchPair(match, 0, 2).correct, true);
  assert.equal(checkMatchPair(match, 1, 0).correct, true);
  assert.equal(checkMatchPair(match, 1, 3).note, 'Far → not walking.');
  assert.equal(checkMatchPair(match, 1, 1).note, 'Nothing about food.');
  assert.deepEqual(validate(match), []);
});

test('match-pairs validation: one reply per line, a trap reply, and a note for every line and trap', () => {
  assert.ok(validate({ ...match, replies: match.replies.filter((reply) => reply.answers !== undefined) }).some((message) => /add a trap reply/.test(message)));
  assert.ok(validate({ ...match, replies: [...match.replies, { sentence: sentence('所以我買書。'), answers: 0 }] }).some((message) => /line 1 must be answered by exactly one reply/.test(message)));
  assert.ok(validate({ ...match, replies: match.replies.map((reply) => (reply.answers === undefined ? { ...reply, note: '' } : reply)) }).some((message) => /trap reply 2 needs a note/.test(message)));
  assert.ok(validate({ ...match, lines: match.lines.map((line) => ({ ...line, note: '' })) }).some((message) => /needs a note on what its reply needs/.test(message)));
});

const sort: SortGroupsItem = {
  id: 'g', source: 'own', kind: 'sort-groups', prompt: 'Sort.',
  groups: [{ label: 'Permission' }, { label: 'Suggestion' }],
  cards: [
    { sentence: sentence('a'), group: 1, note: 'Idea.' },
    { sentence: sentence('b'), group: 0, note: 'Allowed.' },
    { sentence: sentence('c'), group: 1, note: 'Idea.' },
    { sentence: sentence('d'), group: 0, note: 'Allowed.' },
  ],
};

test('sort-groups: each card goes to its own group, and the other group explains why not', () => {
  assert.equal(checkSortCard(sort, 0, 1).correct, true);
  assert.equal(checkSortCard(sort, 0, 0).note, 'Idea.');
  assert.deepEqual(validate(sort), []);
  assert.ok(validate({ ...sort, cards: sort.cards.map((card) => ({ ...card, group: 1 as const })) }).some((message) => /group 1 needs at least 2 sentences/.test(message)));
  assert.ok(validate({ ...sort, cards: sort.cards.slice(0, 3) }).some((message) => /sort 4 to 6 sentences/.test(message)));
});

const story: StoryOrderItem = {
  id: 'y', source: 'own', kind: 'story-order', prompt: 'Order.',
  steps: [
    { ...sentence('我下午回家。'), note: 'Latest.' },
    { ...sentence('我早上去學校。'), note: 'Earliest.' },
    { ...sentence('我中午下課。'), note: 'Middle.' },
  ],
  answer: [1, 2, 0],
};

test('story-order: the whole order is checked, and a wrong answer says why the step due first belongs there', () => {
  assert.equal(checkStoryOrder(story, [1, 2, 0]).correct, true);
  assert.equal(checkStoryOrder(story, [0, 1, 2]).note, 'Earliest.');
  assert.equal(checkStoryOrder(story, [1, 0, 2]).note, 'Middle.');
  assert.deepEqual(validate(story), []);
  assert.ok(validate({ ...story, answer: [0, 1, 2] }).some((message) => /shown in the right order/.test(message)));
  assert.ok(validate({ ...story, answer: [1, 1, 0] }).some((message) => /must list every step once/.test(message)));
  assert.ok(validate({ ...story, steps: story.steps.slice(0, 2), answer: [1, 0] }).some((message) => /order 3 to 5 sentences/.test(message)));
});
