/**
 * Book exercises shown after a grammar page ("Practice"). Authored per lesson in
 * `content/grammar-practice/*.json`, keyed by grammar page id, and merged into the
 * grammar pack by `npm run content:export`. Every kind is answered by tapping, never typing.
 */

/** A recorded sentence clip or whole file, optionally streamed from a larger track range. */
export interface SentenceAudio {
  voice: 'book' | 'studio';
  file: string;
  start?: number;
  end?: number;
  /** Skip whole-file caching when a short range comes from a large remote track. */
  cache?: boolean;
}

/** A full sentence shown in feedback or spoken in a chat. */
export interface PracticeSentence {
  traditional: string;
  simplified?: string;
  pinyin: string;
  english: string;
  audio?: SentenceAudio;
}

/** A word or chunk on a tappable tile. Answers match on `traditional`. */
export interface PracticeTile {
  traditional: string;
  simplified?: string;
  pinyin: string;
}

export interface PracticeText {
  traditional: string;
  simplified?: string;
}

/** A book situation: Chinese shown, English one tap away. */
export interface PracticeSituation extends PracticeText { english: string; pinyin?: string }

export interface ReplyOption extends PracticeText {
  pinyin?: string;
  ok?: boolean;
  /** Required for a wrong option. */
  note?: string;
  /** Required for a right option. */
  result?: PracticeSentence;
}

/** A place or plan on the route map. `label` is the plain English caption under the pin. */
export interface PracticePlace {
  icon: PracticeIconName;
  label: string;
}

export type PracticeIconName =
  | 'usa' | 'taiwan' | 'home' | 'school' | 'restaurant' | 'library'
  | 'hotel' | 'post' | 'cafe' | 'book';

/** A pin is either fixed or follows a reel's current option. */
export type PracticeRoutePin = PracticePlace | { reel: string };

/** One side of a countdown picture: a calendar day or a clock time, with the book's caption. */
export interface PracticeMoment {
  label?: PracticeGlossEntry;
  date?: { month: number; day: number };
  /** 24-hour "HH:MM". */
  time?: string;
}

/** One person the book shows with a printed name and nationality. */
export interface PracticeCastMember {
  /** left, top, width, height of the picture alone (0–1 fractions of the page). */
  box: [number, number, number, number];
  name: string;
  pinyin: string;
  /** The printed note, e.g. 日本人. */
  note: string;
}

export type PracticeScene =
  | { type: 'route'; from: PracticeRoutePin; to: PracticeRoutePin; purpose?: PracticeRoutePin }
  | { type: 'change'; before: { label: string; value: string }; now: { label: string; value: string } }
  | { type: 'countdown'; now: PracticeMoment; next: PracticeMoment }
  /** One calendar day or clock time with its caption. */
  | { type: 'moment'; moment: PracticeMoment }
  /** The book's month calendar; `highlight` are day numbers. */
  | { type: 'month'; year: number; month: number; highlight: number[] }
  /** A crop of the printed book page; `box` = left, top, width, height as 0–1 fractions. `book` is left out for Book 1. */
  | { type: 'picture'; book?: number; page: number; box: [number, number, number, number]; alt: string }
  /** Several pictures side by side, each captioned as printed; the learner reads across them. */
  | { type: 'cast'; page: number; alt: string; people: PracticeCastMember[] };

export type PracticeSegment =
  | ({ type: 'text' } & PracticeText)
  | { type: 'slot'; id: string; answers: string[] };

/** A sentence, or one chat message when the item is a dialogue (any line has a speaker). */
export interface PracticeLine {
  speaker?: PracticeText;
  /** The learner's own message (right-hand bubble). */
  me?: boolean;
  segments: PracticeSegment[];
}

/**
 * Repair notes, checked in order; the first match explains the mistake.
 * `placed`: any of these tiles was used. `slot`: a slot holds this tile.
 * `before`: tile [0] was placed before tile [1]. `notLast`: the answer does not end with this tile.
 * `notFirst`: the answer does not start with this tile.
 */
export interface PracticeRepair {
  placed?: string[];
  slot?: { id: string; tile: string };
  before?: [string, string];
  notLast?: string;
  notFirst?: string;
  note: string;
  /** Feedback heading when the grammar is right but the meaning is not. */
  title?: string;
  /** Tiles to mark wrong; defaults to the wrong slots (or every placed tile in a chat). */
  mark?: string[];
}

export interface PracticeGlossEntry extends PracticeText {
  pinyin: string;
  english: string;
}

interface PracticeItemBase {
  id: string;
  /** The book item it comes from ("p.81 #3"), or "own" for an extra item. */
  source: string;
  /** The item's title: its question or task, phrased so it never gives the answer away. Falls back to the book's instruction. */
  prompt?: string;
  /**
   * The screen already poses the question (a Chinese question or frame, a picture, a bubble that
   * repeats the prompt), so no title shows. `prompt` stays as the item's plain-English task.
   */
  quiet?: boolean;
  sub?: string;
  /** Words the book glosses beside its exercise, shown under the line the book prints them after. */
  glossary?: PracticeGlossEntry[];
}

/** Tap tiles into the sentence's slots. */
export interface SlotBuildItem extends PracticeItemBase {
  kind: 'slot-build';
  scene?: PracticeScene;
  lines: PracticeLine[];
  tiles: PracticeTile[];
  repairs?: PracticeRepair[];
  fallbackRepair: string;
  result: PracticeSentence;
  /** The other accepted answers' sentences: feedback shows the one the learner built. */
  alternatives?: PracticeSentence[];
  /**
   * Place the words: every slot is a gap between words where a tile could go. A slot that
   * lists a tile is where it belongs; a `slot` (or `placed`) repair says why each other spot is wrong.
   * One tile for a lone particle (吧), several for a frame (快要 and 了, 又 … 又).
   */
  gaps?: boolean;
  /**
   * Build line: blanks that stand next to each other are one free line (the book's long blank) with a
   * small dot for each word still to place. The words go on in order. Book 2 and later, where
   * the book asks for a clause or a whole sentence; a blank on its own stays one word.
   */
  free?: boolean;
  /**
   * A listening item: the recording is the question, so `lines` is one build line and no Chinese shows before the
   * answer. `who` is the speaker in the book's dialogue, for the portrait; a narrator or a word-page sentence has none.
   */
  listen?: { clip: Pick<DialogueClip, 'file' | 'start' | 'end'>; who?: string };
  successNote?: string;
  /**
   * The answer is someone's age today (N歲多), worked out from this birth date (YYYY-MM-DD) when the
   * item shows, so it stays right every year (`withLiveAge`). The authored slot, tiles and notes hold one year's answer.
   */
  liveAge?: { born: string };
  /**
   * The right fillings, slot id → tile, when the slots' answers can't be mixed freely
   * (父母讓他決定 or 讓他自己決定, never 父母他自己決定). Each slot still lists every tile it may take.
   */
  solutions?: Array<Record<string, string>>;
}

export interface ReelOption extends PracticeTile, Partial<PracticePlace> {
  /** Fills the item's `english` template. */
  english: string;
}

export type ReelRule =
  | { type: 'different'; reels: [string, string]; note: string }
  | { type: 'requires'; reel: string; option: string; other: string; allowed: string[]; note: string };

/** "Write your own sentence": every reel combination the rules allow is right. */
export interface SlotReelsItem extends PracticeItemBase {
  kind: 'slot-reels';
  scene?: PracticeScene;
  segments: Array<({ type: 'text'; pinyin: string } & PracticeText) | { type: 'reel'; id: string; options: ReelOption[] }>;
  /** English with `{reelId}` placeholders. */
  english: string;
  rules: ReelRule[];
}

export interface ChatAnswer {
  order: string[];
  sentence: PracticeSentence;
}

/** One chat turn: the friend writes, you build your reply from tiles in the dock. */
export interface ChatBuildItem extends PracticeItemBase {
  kind: 'chat-build';
  before?: PracticeSentence[];
  tiles: PracticeTile[];
  accepted: ChatAnswer[];
  repairs?: PracticeRepair[];
  fallbackRepair: string;
  after?: PracticeSentence[];
}

/**
 * Build the sentence: loose words go onto one free line (no blanks, so the learner can't count
 * the answer). The prompt says what to say. Every accepted order is listed (exactly one unless
 * the grammar really allows two); a `placed` repair says why each wrong tile is wrong.
 */
export interface OrderBuildItem extends PracticeItemBase {
  kind: 'order-build';
  situation?: PracticeSituation;
  /** The book's printed start of the reply, shown fixed before the free line (B：不可以，今天有很重要的考試，___). */
  lead?: PracticeText;
  scene?: PracticeScene;
  tiles: PracticeTile[];
  accepted: ChatAnswer[];
  repairs?: PracticeRepair[];
  fallbackRepair: string;
  /** A short explanation of the target grammar after a correct build. */
  successNote?: string;
}

/** A stretch of a book dialogue track: the real recording, never text-to-speech. */
export interface DialogueClip {
  /** The dialogue (a reading id) and the index of the line the clip is cut from, as in `content/dialogueAlignment.json`. */
  reading: string;
  line: number;
  /** The dialogue's track (`audioFile`) and the seconds to play: the spoken words plus a little silence either side. */
  file: string;
  start: number;
  end: number;
}

/** The book's own recording of an example on a grammar page, as approved in `content/audio/grammar_track_clips.json`. */
export interface GrammarTrackClip {
  /** The grammar page the example belongs to (`B1L04-G05-P105`). */
  page: string;
  file: string;
  start: number;
  end: number;
}

/** A listening recording: a dialogue line, or one of the grammar page's own recorded examples. */
export type ListenClip = DialogueClip | GrammarTrackClip;

/**
 * Listen, then build: the learner hears a stretch of a book dialogue and builds what was said on
 * the free line, exactly as in `order-build`. The title is the task ("Tap what you hear") and no
 * Chinese shows before the answer. Exactly one order is right: the one that was said.
 */
export interface ListenBuildItem extends PracticeItemBase, Pick<OrderBuildItem, 'tiles' | 'accepted' | 'repairs' | 'fallbackRepair'> {
  kind: 'listen-build';
  clip: ListenClip;
}

/** A written sentence offered in `listen-pick`; a wrong one says what it would have sounded like. */
export interface ListenOption extends PracticeSentence {
  note?: string;
}

/**
 * Hear and pick: the learner hears a stretch of a book dialogue and taps which written sentence
 * was said. The options differ only in the sound the point is about (很 / 不 / 是, 嗎 / 呢), so
 * the ear decides, not the eye. The title is the task and shows no Chinese.
 */
export interface ListenPickItem extends PracticeItemBase {
  kind: 'listen-pick';
  clip: ListenClip;
  options: ListenOption[];
  /** Index of the option that was said. */
  answer: number;
}

/** Compare two grammatical sentences by meaning, with the explanation shown only after a tap. */
export interface SameMeaningItem extends PracticeItemBase {
  kind: 'same-meaning';
  sentences: [PracticeSentence, PracticeSentence];
  same: boolean;
  /** Explain the shared meaning or the difference, on either answer. */
  note: string;
}

/** A word of a sentence, or one punctuation mark (which has no reading). */
export interface SentenceEntry extends PracticeText {
  pinyin?: string;
}

/**
 * A sentence shown wrong and put right. Its words are in reading order and a punctuation mark is an entry of its
 * own, so a word can move past it. One word changes: `wrongAt` is its place in `wrong` (left out when the word is
 * missing there) and `rightAt` its place in `right` (left out when the word is taken out). Every other entry is the
 * same in both.
 */
export interface CorrectedSentence {
  wrong: SentenceEntry[];
  right: SentenceEntry[];
  wrongAt?: number;
  rightAt?: number;
}

/** A mistake learners often make with a grammar point ("Watch out", under its examples), with the reason in one line. */
export interface GrammarMistake extends CorrectedSentence {
  /** What the right sentence means. */
  english: string;
  why: string;
}

/**
 * Fix the mistake, on an exercise page after the book's items: tap the word that is wrong, then put it where it
 * belongs. The sentence says which: the same word in both places is moved, another word in `right` is picked from
 * `tiles`, and a word with no place in `right` just leaves.
 */
export interface FixItem extends PracticeItemBase, CorrectedSentence {
  kind: 'fix';
  /** The words offered for a swap, the right one included. */
  tiles?: PracticeTile[];
  /** Why each wrong tile does not fit (`placed`). */
  repairs?: PracticeRepair[];
  /** The rule in one line, said after a second miss; it never names the wrong word. */
  hint: string;
  result: PracticeSentence;
  successNote: string;
}

/** A line to answer, with what its reply needs (said when a wrong reply is picked). */
export interface MatchLine {
  sentence: PracticeSentence;
  note: string;
}

/** One reply. `answers` is the index of the line it answers; a reply with none is a trap that fits no line. */
export interface MatchReply {
  sentence: PracticeSentence;
  answers?: number;
  /** Why a trap fits no line. */
  note?: string;
}

/** Match the pair: each line is answered by exactly one reply, shown in the order given. */
export interface MatchPairsItem extends PracticeItemBase {
  kind: 'match-pairs';
  lines: MatchLine[];
  replies: MatchReply[];
  /** The one-line takeaway shown when every pair is matched. */
  successNote?: string;
}

export interface SortGroup {
  /** Plain English name of the group. */
  label: string;
  /** The pattern in Chinese, shown under the label. */
  pattern?: PracticeText;
}

export interface SortCard {
  sentence: PracticeSentence;
  /** Index of the group it belongs to. */
  group: 0 | 1;
  /** Why it belongs there; said when the other group is chosen. */
  note: string;
}

/** Sort by use: one sentence at a time goes into one of two groups. Cards come in the order given. */
export interface SortGroupsItem extends PracticeItemBase {
  kind: 'sort-groups';
  groups: [SortGroup, SortGroup];
  cards: SortCard[];
  /** The one-line takeaway shown when every sentence is sorted. */
  successNote?: string;
}

export interface StoryStep extends PracticeSentence {
  /** Why this step sits where it does; said when the wrong step is put there. */
  note: string;
}

/** Story order: tap short sentences in the order they happen. `steps` are shown as given; `answer` lists their indexes in the right order. */
export interface StoryOrderItem extends PracticeItemBase {
  kind: 'story-order';
  steps: StoryStep[];
  answer: number[];
  /** The one-line takeaway shown on a right answer. */
  successNote?: string;
}

/** Pick a written reply; several options may fit the book’s phrase bank. */
export interface ReplyPickItem extends PracticeItemBase {
  kind: 'reply-pick';
  /** Exactly one slot; its answers are ignored. */
  lines?: PracticeLine[];
  situation?: PracticeSituation;
  /** The pattern ～ stands for in each option; a two-part pattern lists its parts (多麼…啊 → [多麼, 啊]) and the nth ～ takes the nth part. */
  fill?: PracticeTile | PracticeTile[];
  options: ReplyOption[];
}

export type PracticeItem =
  | SlotBuildItem | SlotReelsItem | ChatBuildItem
  | ReplyPickItem | OrderBuildItem | ListenBuildItem | ListenPickItem | SameMeaningItem | FixItem | MatchPairsItem | SortGroupsItem | StoryOrderItem;
export type PracticeKind = PracticeItem['kind'];

export interface GrammarPractice {
  /** Printed page of the book exercise. */
  bookPage: number;
  /** The book's own instruction, e.g. "Describe the pictures". */
  title: string;
  /** Words outside the taught vocabulary that the book itself prints on this page. */
  allowWords?: string[];
  items: PracticeItem[];
}
