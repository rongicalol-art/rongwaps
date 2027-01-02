import type { FixItem, GrammarPractice, ReplyPickItem, ListenBuildItem, ListenClip, ListenPickItem, MatchPairsItem, PracticeItem, PracticeSentence, SlotBuildItem, SortGroupsItem, StoryOrderItem } from '../../types/models';
import { correctedIssues, correctionOf, isMark, plainText } from './correctedSentence';
import { practiceRuns, practiceSlots, slotBuildSolutions } from './grammarPracticeCheck';
import { replyFills } from './grammarPracticePicks';
import type { LessonValidationIssue } from './validateInteractiveLessons';

const HAN = /\p{Script=Han}/u;
const MAX_TILES = 6;
/** Book 1 tiles are single words; later books also take short phrases (their exercises ask for whole clauses). */
const maxTileHan = (bookId: number) => (bookId === 1 ? 4 : 8);
/** A clip is one clause or sentence, not a speech: long ones are hard to hold in the head while building. */
const MAX_CLIP_SECONDS = 6;
const PUNCTUATION = /[\s，。！？、：；「」『』（）\u3000]/gu;

/** The text without punctuation or spaces. */
const plain = (text: string) => text.replace(PUNCTUATION, '');
/** Han characters in a string, punctuation and spaces removed. */
const hanCount = (text: string) => [...plain(text)].filter((char) => HAN.test(char)).length;
const sentenceIssues = (sentence: PracticeSentence | undefined, where: string): string[] => {
  if (!sentence) return [`${where}: sentence missing.`];
  const problems: string[] = [];
  if (!sentence.traditional.trim() || !sentence.pinyin.trim() || !sentence.english.trim()) problems.push(`${where}: Chinese, pinyin and English are all required.`);
  if (sentence.simplified !== undefined && hanCount(sentence.simplified) !== hanCount(sentence.traditional)) problems.push(`${where}: simplified and traditional differ in length.`);
  return problems;
};

function itemIssues(item: PracticeItem, bookId: number): string[] {
  const problems: string[] = [];
  if (!item.source?.trim()) problems.push('source missing: the book item ("p.81 #3") or "own".');
  if (item.kind === 'fix') return [...problems, ...fixIssues(item)];
  const tileNames = 'tiles' in item ? item.tiles.map((tile) => tile.traditional) : [];
  if ('tiles' in item) {
    // A pattern like 熱不熱 needs the same word twice: a tile may repeat only as often as slots use it.
    const needed = (name: string) => {
      if (item.kind === 'slot-build') return practiceSlots(item).filter((slot) => slot.answers[0] === name).length;
      if (item.kind === 'order-build' || item.kind === 'listen-build') return Math.max(1, ...item.accepted.map((answer) => answer.order.filter((tile) => tile === name).length));
      return 1;
    };
    // A wrong word may be doubled too, so the doubled tile alone never gives the answer away.
    const pair = Math.max(1, ...tileNames.map(needed));
    new Set(tileNames).forEach((name) => { if (tileNames.filter((other) => other === name).length > Math.max(needed(name), pair)) problems.push(`tile ${name} repeats.`); });
    // Simplicity: short tiles, a small dock, and at least one tile that is wrong.
    if (item.tiles.length > MAX_TILES) problems.push(`${item.tiles.length} tiles; keep the dock to ${MAX_TILES}.`);
    tileNames.forEach((tile) => { if (hanCount(tile) > maxTileHan(bookId)) problems.push(`tile ${tile} is longer than ${maxTileHan(bookId)} characters.`); });
    const right = new Set(item.kind === 'slot-build'
      ? practiceSlots(item).flatMap((slot) => slot.answers)
      : item.accepted.flatMap((answer) => answer.order));
    if (!('gaps' in item && item.gaps) && tileNames.every((tile) => right.has(tile))) problems.push('every tile is right; add one tempting wrong tile.');
    item.tiles.forEach((tile) => { if (!tile.pinyin.trim()) problems.push(`tile ${tile.traditional} has no pinyin.`); });
  }
  switch (item.kind) {
    case 'slot-build': {
      const slots = practiceSlots(item);
      if (slots.length === 0) problems.push('no slots.');
      if (item.free && item.gaps) problems.push('free and gaps cannot be combined.');
      if (item.free && !practiceRuns(item).some((run) => run.length > 1)) problems.push('a build line needs at least two words in a row.');
      slots.forEach((slot) => slot.answers.forEach((answer) => {
        if (!tileNames.includes(answer)) problems.push(`slot ${slot.id} answer ${answer} is not a tile.`);
      }));
      if (item.gaps) {
        slots.forEach((slot) => item.tiles.map((tile) => tile.traditional).filter((word) => !slot.answers.includes(word)).forEach((word) => {
          if (!item.repairs?.some((repair) => repair.placed?.includes(word) || (repair.slot?.id === slot.id && repair.slot.tile === word))) problems.push(`gap ${slot.id} needs a repair saying why ${word} can't go there.`);
        }));
      }
      const firstAnswers = slots.map((slot) => slot.answers[0]).filter(Boolean);
      firstAnswers.forEach((answer) => {
        if (firstAnswers.filter((other) => other === answer).length > item.tiles.filter((tile) => tile.traditional === answer).length) problems.push(`more slots need ${answer} than there are ${answer} tiles.`);
      });
      item.solutions?.forEach((solution, at) => slots.forEach((slot) => {
        if (!slot.answers.includes(solution[slot.id] ?? '')) problems.push(`solution ${at + 1} puts ${solution[slot.id] ?? 'nothing'} in ${slot.id}, which doesn't list it.`);
      }));
      problems.push(...sentenceIssues(item.result, 'result'));
      const solutions = slotBuildSolutions(item).length;
      const expected = 1 + (item.alternatives?.length ?? 0);
      if (solutions !== expected) problems.push(`has ${solutions} right answers; it lists ${expected} (result plus alternatives).`);
      if (item.listen) problems.push(...voiceIssues(item));
      break;
    }
    case 'chat-build':
      if (item.accepted.length !== 1) problems.push(`has ${item.accepted.length} right answers; exactly one must be right.`);
      item.accepted.forEach((answer, index) => {
        answer.order.forEach((tile) => { if (!tileNames.includes(tile)) problems.push(`answer ${index + 1} uses ${tile}, which is not a tile.`); });
        problems.push(...sentenceIssues(answer.sentence, `answer ${index + 1}`));
      });
      [...(item.before ?? []), ...(item.after ?? [])].forEach((line, index) => problems.push(...sentenceIssues(line, `chat line ${index + 1}`)));
      break;
    case 'slot-reels':
      problems.push('slot-reels allows several answers; use slot-build.');
      break;
    case 'order-build':
    case 'listen-build':
      if (item.accepted.length === 0) problems.push('no accepted answer.');
      item.accepted.forEach((answer, index) => {
        answer.order.forEach((tile) => { if (!tileNames.includes(tile)) problems.push(`answer ${index + 1} uses ${tile}, which is not a tile.`); });
        problems.push(...sentenceIssues(answer.sentence, `answer ${index + 1}`));
      });
      if (item.kind === 'listen-build') problems.push(...listenIssues(item));
      break;
    case 'reply-pick':
      problems.push(...replyPickIssues(item));
      break;
    case 'listen-pick':
      problems.push(...pickIssues(item));
      break;
    case 'same-meaning':
      if (item.source !== 'own') problems.push('same-meaning is an own comparison, after the printed exercises.');
      if (!item.prompt?.trim()) problems.push('prompt is required: Same meaning?');
      if (item.sentences.length !== 2) problems.push('compare exactly two sentences.');
      item.sentences.forEach((sentence, index) => problems.push(...sentenceIssues(sentence, `sentence ${index + 1}`)));
      if (typeof item.same !== 'boolean') problems.push('same must be true or false.');
      if (!item.note?.trim()) problems.push('note must explain the shared meaning or the difference.');
      if (item.sentences.length === 2 && plain(item.sentences[0].traditional) === plain(item.sentences[1].traditional)) problems.push('compare different sentences, not identical copies.');
      break;
    default:
      problems.push(...choiceIssues(item));
  }
  return problems;
}

/**
 * Listen-build: the recording is the prompt, so nothing may show the answer first (no Chinese in the
 * title or sub), exactly one order is right (what was said), and the tiles must spell that sentence.
 * That the clip really says it is checked against the alignment by `tests/content/grammarPracticeKinds.test.ts`.
 */
function listenIssues(item: ListenBuildItem): string[] {
  const problems: string[] = clipIssues(item.clip, item);
  if (item.accepted.length !== 1) problems.push(`has ${item.accepted.length} right answers; exactly one must be right: what was said.`);
  item.accepted.forEach((answer, index) => {
    if (plain(answer.sentence.traditional) !== answer.order.join('')) problems.push(`answer ${index + 1}: ${answer.sentence.traditional} is not its tiles in order (${answer.order.join('')}).`);
  });
  return problems;
}

/** Listen-pick: 3 or 4 different written sentences, one of them said; every other one says why it was not. */
function pickIssues(item: ListenPickItem): string[] {
  const problems = clipIssues(item.clip, item);
  if (item.options.length < 3 || item.options.length > 4) problems.push('offer 3 or 4 sentences.');
  if (!item.options[item.answer]) problems.push(`answer ${item.answer} is not an option.`);
  if (new Set(item.options.map((option) => plain(option.traditional))).size !== item.options.length) problems.push('two options are the same sentence.');
  item.options.forEach((option, index) => {
    problems.push(...sentenceIssues(option, `option ${index + 1}`));
    if (index !== item.answer && !option.note?.trim()) problems.push(`option ${index + 1} needs a note on why it is not what was said.`);
  });
  return problems;
}

/** The recording is the prompt: a book track, short, and a title that shows no Chinese. */
function clipIssues(clip: ListenClip, item: ListenBuildItem | ListenPickItem): string[] {
  const problems: string[] = [];
  if ('page' in clip) {
    if (!/^B1L\d{2}-G\d{2}-P\d+$/.test(clip.page)) problems.push(`clip must name its grammar page (B1L04-G05-P105), not ${clip.page}.`);
  } else if (!/^B1L\d{2}-R\d{2}$/.test(clip.reading) || !Number.isInteger(clip.line) || clip.line < 0) problems.push(`clip must name its dialogue (B1L02-R01) and a line index, not ${clip.reading} line ${clip.line}.`);
  if (!/^B1-\d{2}-\d-\d\.mp3$/.test(clip.file)) problems.push(`clip file ${clip.file} is not a book track (B1-02-1-1.mp3).`);
  if (!(clip.start >= 0 && clip.end > clip.start && clip.end - clip.start <= MAX_CLIP_SECONDS)) problems.push(`clip ${clip.start}–${clip.end}s must be a stretch of at most ${MAX_CLIP_SECONDS}s.`);
  if (!item.prompt?.trim()) problems.push('prompt is required: the task, e.g. "Tap what you hear."');
  if (HAN.test(item.prompt ?? '') || HAN.test(item.sub ?? '')) problems.push('the title and sub must not show Chinese: it would give the answer away.');
  return problems;
}

/** The longest sentence that still reads as one row or two of word tiles on a phone. */
const MAX_FIX_WORDS = 8;

/** Fix the mistake: one word changes, every wrong step has something to say, and the tiles hold the right word once. */
function fixIssues(item: FixItem): string[] {
  const problems = correctedIssues(item);
  if (problems.length) return problems;
  const kind = correctionOf(item);
  const words = item.wrong.filter((word) => !isMark(word)).length;
  if (words < 3 || words > MAX_FIX_WORDS) problems.push(`${words} words; a sentence to fix has 3 to ${MAX_FIX_WORDS}.`);
  if (kind === 'in') problems.push('a missing word cannot be tapped: mark a word that is wrong instead.');
  const wrongWord = item.wrongAt === undefined ? '' : item.wrong[item.wrongAt].traditional;
  if (item.wrong.filter((word) => word.traditional === wrongWord).length > 1) problems.push(`${wrongWord} stands in the sentence twice, so tapping the other one would look wrong too.`);
  if (!item.hint.trim() || !item.successNote.trim()) problems.push('hint and successNote are required.');
  if (item.hint.includes(wrongWord)) problems.push(`hint names the wrong word ${wrongWord}; give the rule without it.`);
  const tiles = (item.tiles ?? []).map((tile) => tile.traditional);
  if (kind === 'swap') {
    const right = item.right[item.rightAt ?? 0].traditional;
    if (item.rightAt !== item.wrongAt) problems.push('a swapped word stays in its place; move a word or swap it, not both.');
    if (tiles.length < 2 || tiles.length > 4) problems.push('offer 2 to 4 words to swap in.');
    if (tiles.filter((tile) => tile === right).length !== 1) problems.push(`${right} must be one of the tiles, once.`);
    if (tiles.includes(wrongWord)) problems.push(`${wrongWord} is the word being replaced; offer another trap.`);
    tiles.filter((tile) => tile !== right).forEach((tile) => {
      if (!item.repairs?.some((repair) => repair.placed?.includes(tile))) problems.push(`${tile} needs a repair saying why it is wrong.`);
    });
  } else if (tiles.length) problems.push('tiles are only for a word that is swapped.');
  if (plain(plainText(item.right)) !== plain(item.result.traditional)) problems.push(`result ${item.result.traditional} is not the right sentence (${plainText(item.right)}).`);
  return [...problems, ...sentenceIssues(item.result, 'result')];
}

/** A listening item: one short clip of a book track, one build line, and no Chinese before the answer. */
function voiceIssues(item: SlotBuildItem): string[] {
  const problems: string[] = [];
  const clip = item.listen!.clip;
  if (!/^B\d-\d{2}-\d-\d\.mp3$/.test(clip.file)) problems.push(`clip file ${clip.file} is not a book track (B2-02-1-1.mp3).`);
  if (!(clip.start >= 0 && clip.end > clip.start && clip.end - clip.start <= MAX_CLIP_SECONDS + 1)) problems.push(`clip ${clip.start}–${clip.end}s must be a stretch of at most ${MAX_CLIP_SECONDS + 1}s.`);
  if (!item.prompt?.trim()) problems.push('prompt is required: "Play it, then tap what you hear."');
  if (HAN.test(item.prompt ?? '')) problems.push('the prompt must not show Chinese: it would give the answer away.');
  if (item.source !== 'own') problems.push('a listening item is an own item, after the book’s.');
  if (item.lines.length !== 1 || item.lines[0].segments.some((segment) => segment.type === 'text' && HAN.test(segment.traditional))) problems.push('a listening item is one line of blanks, with no Chinese printed.');
  return problems;
}

/** Match, sort and story: sentences need Chinese, pinyin and English, and every explanation must exist. */
function choiceIssues(item: MatchPairsItem | SortGroupsItem | StoryOrderItem): string[] {
  const problems: string[] = [];
  if (item.kind === 'match-pairs') {
    item.lines.forEach((line, index) => {
      problems.push(...sentenceIssues(line.sentence, `line ${index + 1}`));
      if (!line.note.trim()) problems.push(`line ${index + 1} needs a note on what its reply needs.`);
      if (item.replies.filter((reply) => reply.answers === index).length !== 1) problems.push(`line ${index + 1} must be answered by exactly one reply.`);
    });
    item.replies.forEach((reply, index) => {
      problems.push(...sentenceIssues(reply.sentence, `reply ${index + 1}`));
      if (reply.answers !== undefined && !item.lines[reply.answers]) problems.push(`reply ${index + 1} answers a line that does not exist.`);
      if (reply.answers === undefined && !reply.note?.trim()) problems.push(`trap reply ${index + 1} needs a note on why it fits no line.`);
    });
    if (item.lines.length < 3 || item.lines.length > 4) problems.push('match 3 or 4 lines.');
    if (!item.replies.some((reply) => reply.answers === undefined)) problems.push('add a trap reply, so the last pair is not forced by elimination.');
  } else if (item.kind === 'sort-groups') {
    if (item.groups.some((group) => !group.label.trim())) problems.push('both groups need a label.');
    item.cards.forEach((card, index) => {
      problems.push(...sentenceIssues(card.sentence, `card ${index + 1}`));
      if (!card.note.trim()) problems.push(`card ${index + 1} needs a note on why it belongs to its group.`);
    });
    if (item.cards.length < 4 || item.cards.length > 6) problems.push('sort 4 to 6 sentences.');
    [0, 1].forEach((group) => { if (item.cards.filter((card) => card.group === group).length < 2) problems.push(`group ${group + 1} needs at least 2 sentences.`); });
  } else {
    item.steps.forEach((step, index) => {
      problems.push(...sentenceIssues(step, `step ${index + 1}`));
      if (!step.note.trim()) problems.push(`step ${index + 1} needs a note on why it sits where it does.`);
    });
    if (item.steps.length < 3 || item.steps.length > 5) problems.push('order 3 to 5 sentences.');
    if ([...item.answer].sort((a, b) => a - b).join() !== [...item.steps.keys()].join()) problems.push('answer must list every step once.');
    if (item.answer.every((step, index) => step === index)) problems.push('the steps are shown in the right order; shuffle them.');
  }
  return problems;
}

export function validateGrammarPractice(practice: GrammarPractice, location: string, bookId = 1): LessonValidationIssue[] {
  const issues: LessonValidationIssue[] = [];
  if (!practice.title.trim() || practice.bookPage <= 0) {
    issues.push({ location, message: 'Practice needs a title and its book page.' });
  }
  if (practice.items.length === 0) issues.push({ location, message: 'Practice has no items.' });
  const ids = new Set<string>();
  practice.items.forEach((item) => {
    if (ids.has(item.id)) issues.push({ location, message: `Duplicate practice item ${item.id}.` });
    ids.add(item.id);
    itemIssues(item, bookId).forEach((message) => issues.push({ location: `${location} ${item.id}`, message }));
  });
  return issues;
}

/** Phrase banks may have several right replies; every choice must explain its outcome. */
function replyPickIssues(item: ReplyPickItem): string[] {
  const problems: string[] = [];
  if (item.options.length < 2 || item.options.length > 10) problems.push('reply-pick needs 2–10 options (the longest book bank prints 10).');
  if (!item.options.some((option) => option.ok)) problems.push('reply-pick needs at least one ok option.');
  if (new Set(item.options.map((option) => plain(option.traditional))).size !== item.options.length) problems.push('duplicate option text.');
  if (!item.lines && !item.situation) problems.push('reply-pick needs lines or situation.');
  if (item.lines && item.lines.flatMap((line) => line.segments).filter((segment) => segment.type === 'slot').length !== 1) problems.push('reply-pick lines need exactly one slot.');
  item.options.forEach((option, index) => {
    if (option.ok) problems.push(...sentenceIssues(option.result, `option ${index + 1} result`));
    else if (!option.note?.trim()) problems.push(`option ${index + 1} needs a note.`);
    if (item.fill) {
      if (!option.traditional.includes('～')) problems.push(`option ${index + 1} must contain ～.`);
      for (const part of replyFills(item)) if (option.result && !option.result.traditional.includes(part.traditional)) problems.push(`option ${index + 1} result must contain fill ${part.traditional}.`);
    } else if (option.traditional.includes('～')) problems.push(`option ${index + 1} contains ～ without fill.`);
  });
  return problems;
}
