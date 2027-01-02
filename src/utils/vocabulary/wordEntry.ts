/**
 * One dictionary entry per (word, reading): the single owner of which course
 * card teaches which dictionary reading, how a word's readings are ordered, and
 * what the word page and the search row show for a reading. The search index
 * build, the course lookup pack and the word page all use these rules, so a
 * list row and the page it opens always describe the same reading.
 */
import type { Flashcard } from '../../data/flashcards';
import { pronunciationKey } from '../pinyin/pronunciationMatching';
import { characterReadings } from '../pinyin/characterReadings';
import { numberToToneMarks } from '../pinyin/pinyin';
import { cleanVocabText } from './vocabCleaner';
import { englishMeaning } from './meaningChoices';
import { splitCourseMeasureWords } from './measureWords';
import {
  definitionStrings,
  extractCedictReference,
  isReferenceOnlyDefinitions,
  sanitizeDictionaryDefinitions,
  SURNAME_SENSE_RE,
  taiwanPronunciationOf,
  TAIWAN_PRONUNCIATION_PREFIX,
  withoutBoundForm,
  type MeasureWordDetail,
} from './dictionaryDefinitions';
import { posTagsKey } from './dictionarySearch';
import { formatPosLabel } from './posLabels';
import type { SenseExampleRow, WordUsage } from '../packValidators';

/** Looks up a reading's word-type tags in the pack by `posTagsKey`. */
export type PosTagLookup = (key: string) => string | undefined;

export interface DictionaryRowLike {
  id: number;
  traditional: string;
  simplified?: string;
  pinyin_accented?: string | null;
  taiwan_pinyin?: string;
  definitions?: unknown;
  /** The English senses when `definitions` are in the learner's language (`DBDictionaryRow`). */
  english?: string[];
}

/** The senses the rules read: which are pointers, surnames or notes, and which the book already teaches. */
const englishSenses = (row: DictionaryRowLike): unknown => row.english ?? row.definitions;

/** Reading identity: "zhang3", "ren2 jia5"; non-pinyin readings (letters, names) lowercased. */
export function readingKey(pinyin: string | null | undefined): string {
  if (!pinyin?.trim()) return '';
  return pronunciationKey(pinyin) ?? pinyin.toLowerCase().normalize('NFC').replace(/\s+/g, ' ').trim();
}

const toneless = (key: string) => key.replace(/[1-5]/g, '');

/** The word a course card teaches, by its traditional form. */
export function courseWordOf(card: Pick<Flashcard, 'front' | 'traditional'>): string {
  return cleanVocabText(card.traditional || card.front || '');
}

/** Every reading a card lists ("hé/hàn" → he2, han4). */
function cardReadingKeys(card: Pick<Flashcard, 'pinyin'>): string[] {
  return (card.pinyin ?? '').split('/').map(readingKey).filter(Boolean);
}

const byLesson = (a: Flashcard, b: Flashcard) => a.bookId - b.bookId || a.lessonId - b.lessonId;

/**
 * Which reading of one word each course card teaches. `rows` are the
 * dictionary rows whose traditional form is the word, never rows reached
 * through a shared simplified form (咊 and 和 share 和). A card takes the row
 * with its exact reading; else the one reading with the same syllables
 * (Taiwan tones: 星期 xīngqí ↔ xīngqī); else the word's only reading
 * (垃圾 lèsè ↔ lājī). Cards per reading key, earliest lesson first.
 */
export function linkCourseReadings(rows: readonly DictionaryRowLike[], cards: readonly Flashcard[]): Map<string, Flashcard[]> {
  const keys = [...new Set(rows.map((row) => readingKey(row.pinyin_accented)).filter(Boolean))];
  const contentKeys = [...new Set(rows
    .filter((row) => !isReferenceOnlyDefinitions(englishSenses(row)))
    .map((row) => readingKey(row.pinyin_accented))
    .filter(Boolean))];
  const links = new Map<string, Flashcard[]>();
  for (const card of [...cards].sort(byLesson)) {
    const cardKeys = cardReadingKeys(card);
    // A card that lists two readings (那 nà/nèi) teaches both.
    let targets = keys.filter((key) => cardKeys.includes(key));
    if (targets.length === 0) {
      const sameSyllables = contentKeys.filter((key) => cardKeys.some((cardKey) => toneless(cardKey) === toneless(key)));
      if (sameSyllables.length === 1) targets = sameSyllables;
    }
    if (targets.length === 0 && contentKeys.length === 1) targets = contentKeys;
    for (const target of targets) links.set(target, [...(links.get(target) ?? []), card]);
  }
  return links;
}

/** Course cards per dictionary row id, for one word (search tags and the course lookup pack). */
export function courseCardsByRow(rows: readonly DictionaryRowLike[], cards: readonly Flashcard[]): Map<number, Flashcard[]> {
  const links = linkCourseReadings(rows, cards);
  const byRow = new Map<number, Flashcard[]>();
  for (const row of rows) {
    const linked = links.get(readingKey(row.pinyin_accented));
    if (linked) byRow.set(row.id, linked);
  }
  return byRow;
}

/**
 * A word's readings in display order: course readings by lesson, then the
 * Taiwan reading order (`taiwanReadings`, primary first), then readings with
 * a meaning before cross-reference stubs, then dictionary order.
 */
export function orderReadingKeys(
  rows: readonly DictionaryRowLike[],
  links: ReadonlyMap<string, readonly Flashcard[]>,
  taiwanReadings: readonly string[] = [],
): string[] {
  const keys = [...new Set(rows.map((row) => readingKey(row.pinyin_accented)).filter(Boolean))];
  const taiwan = taiwanReadings.map(readingKey);
  const stub = new Set(keys.filter((key) => rows
    .filter((row) => readingKey(row.pinyin_accented) === key)
    .every((row) => isReferenceOnlyDefinitions(englishSenses(row)))));
  const lessonRank = (key: string) => {
    const first = links.get(key)?.[0];
    return first ? first.bookId * 100 + first.lessonId : Number.POSITIVE_INFINITY;
  };
  const taiwanRank = (key: string) => {
    const index = taiwan.indexOf(key);
    return index === -1 ? taiwan.length : index;
  };
  return keys
    .map((key, order) => ({ key, order }))
    .sort((a, b) => lessonRank(a.key) - lessonRank(b.key)
      || taiwanRank(a.key) - taiwanRank(b.key)
      || Number(stub.has(a.key)) - Number(stub.has(b.key))
      || a.order - b.order)
    .map(({ key }) => key);
}

export interface EntryExample {
  chinese: string;
  pinyin: string;
  english: string;
  audio?: NonNullable<Flashcard['examples']>[number]['audio'];
  /** Tatoeba credit ("#<id> (author) & #<id> (author)") for sentences from there. */
  credit?: string;
}

/** Per-reading extras looked up by `posTagsKey`: word types, and one example per word type; and how to use the word. */
export interface EntryLookups {
  posTags?: PosTagLookup;
  senseExamples?: (key: string) => readonly SenseExampleRow[] | undefined;
  /** How to use the word (grammar lessons, splits, goes-with), by its traditional form. */
  usage?: WordUsage;
}

/** A grammar lesson whose point is this word: opens that point's page of the grammar lesson. */
export interface EntryGrammarLink {
  partId: string;
  pageId: string;
  bookId: number;
  lessonId: number;
  /** The point's title as the book prints it ("要是／如果……，就……"). */
  title: string;
  /** The simplified title, when the book gives one. */
  titleSimplified?: string;
  english: string;
}

/** A separable verb split apart (上 … 課), with book sentences that show it. */
export interface EntrySplit {
  first: string;
  second: string;
  examples: EntryExample[];
}

/** A word this one goes with: the phrase they make (穿衣服) and the other word, which opens on tap. */
export interface EntryPartner {
  word: string;
  phrase: string;
}

/** Puts each example under its meaning, at most one per word type, never where the book already shows one. */
function attachExamples(groups: EntrySenseGroup[], rows: readonly SenseExampleRow[]): void {
  for (const [text, chinese, pinyin, english, audio, credit] of rows) {
    const group = groups.find((item) => item.senses.some((sense) => sense.text === text));
    if (!group || group.senses.some((sense) => sense.example)) continue;
    const sense = group.senses.find((item) => item.text === text)!;
    sense.example = { chinese, pinyin, english, ...(audio ? { audio: audio as EntryExample['audio'] } : {}), ...(credit ? { credit } : {}) };
  }
}

export interface EntrySense {
  /** The meaning in English, which also names the sense: word types and examples are filed under it. */
  text: string;
  /** The meaning in the learner's language, when that is not English (`senseText` shows it). */
  translated?: string;
  /** The course's everyday gloss, for learners who chose simple definitions. */
  simple?: string;
  /** The lesson that teaches this sense. */
  course?: { bookId: number; lessonId: number };
  example?: EntryExample;
  /** A pointer sense ("variant of 和"): the word it points to. */
  ref?: { word: string; pinyin?: string };
  /** The grammar lesson that taught this sense, when that lesson has one point for the word. */
  grammar?: EntryGrammarLink[];
  /** For a separable verb's sense: how it splits. */
  split?: EntrySplit;
}

export interface EntrySenseGroup {
  /** Course part-of-speech code ("Vs", "Vst/Adv"); null for dictionary senses, which carry none. */
  pos: string | null;
  senses: EntrySense[];
  /** Words this group's sense goes with (a verb's objects, a noun's verbs). */
  goesWith?: EntryPartner[];
}

export interface EntryReading {
  key: string;
  /** Display reading: the Taiwan one, the course's when a lesson teaches it. */
  pinyin: string;
  /** The dictionary's own spelling of this reading (Mainland tones: 行李 "xíng li" where the book says xínglǐ). */
  dictionaryPinyin: string;
  cards: Flashcard[];
  groups: EntrySenseGroup[];
  measureWords: MeasureWordDetail[];
  /** Only pointer senses ("used in 嗎啡"). */
  reference: boolean;
  /** The headline meaning for this reading (search row and hero). */
  headline: string;
  /**
   * The other standard's reading when the two differ: the Mainland one when this
   * page shows the Taiwan reading (垃圾 lèsè → lājī), else the Taiwan one (打 dá → dǎ).
   */
  otherReading?: { region: 'Mainland' | 'Taiwan'; pinyin: string };
}

/** Pinyin written like the reading beside it: joined syllables (lājī, xī'ān) when that reading has no spaces. */
function writtenLike(display: string, pinyin: string): string {
  const syllables = pinyin.trim().split(/\s+/);
  if (/\s/.test(display.trim())) return syllables.join(' ');
  return syllables.map((syllable, index) => (index > 0 && /^[aeoāáǎàēéěèōóǒò]/i.test(syllable) ? `'${syllable}` : syllable)).join('');
}

export interface WordEntry {
  word: string;
  simplified: string;
  readings: EntryReading[];
  /** Grammar lessons about the word that sit under no single sense ("More grammar with 就"). */
  grammar: EntryGrammarLink[];
}

/**
 * Puts how to use a word where it belongs, Pleco style but from the books:
 * a grammar lesson under the sense its lesson taught (only when that lesson
 * has one point for the word, so 才……就…… and 就……來說 of the same lesson
 * never land on the wrong sense); a separable verb's split under its
 * separable sense; goes-with words under the verb (or noun) group. Returns the
 * grammar lessons that found no sense.
 */
function attachUsage(word: string, readings: EntryReading[], usage: WordUsage | undefined): EntryGrammarLink[] {
  if (!usage) return [];
  const groups = readings.flatMap((reading) => reading.groups);
  const senses = groups.flatMap((group) => group.senses);

  const links = (usage.g ?? []).map(([partId, pageId, bookId, lessonId, title, titleSimplified, english]): EntryGrammarLink => ({
    partId, pageId, bookId, lessonId, title, ...(titleSimplified ? { titleSimplified } : {}), english,
  }));
  const perLesson = new Map<string, number>();
  for (const link of links) perLesson.set(`${link.bookId}-${link.lessonId}`, (perLesson.get(`${link.bookId}-${link.lessonId}`) ?? 0) + 1);
  const rest: EntryGrammarLink[] = [];
  for (const link of links) {
    const sense = perLesson.get(`${link.bookId}-${link.lessonId}`) === 1
      ? senses.find((item) => item.course?.bookId === link.bookId && item.course.lessonId === link.lessonId)
      : undefined;
    if (sense) sense.grammar = [...(sense.grammar ?? []), link];
    else rest.push(link);
  }

  const [first, second] = Array.from(word);
  const separable = groups.find((group) => /sep/.test(group.pos ?? ''));
  const splitSense = separable?.senses.find((sense) => sense.course) ?? separable?.senses[0];
  if (usage.s?.length && splitSense && first && second) {
    splitSense.split = {
      first,
      second,
      examples: usage.s.map(([chinese, pinyin, english, audio]) => ({ chinese, pinyin, english, ...(audio ? { audio: audio as EntryExample['audio'] } : {}) })),
    };
  }

  if (usage.w?.length) {
    const asVerb = usage.w.every(([, phrase]) => phrase.startsWith(word));
    const fits = (pos: string | null) => (asVerb ? /^V[ti]?(\/|$)/ : /^N(\/|$)/).test(pos ?? '');
    const group = groups.find((item) => fits(item.pos)) ?? readings[0]?.groups[0];
    if (group) group.goesWith = usage.w.map(([partner, phrase]) => ({ word: partner, phrase }));
  }
  return rest;
}

/** Lowercased gloss parts without notes, for "is this dictionary sense already taught?". */
function glossParts(text: string, keepQualifiers = false): string[] {
  // Book notes ("with (someone)") never change the sense; a dictionary sense's trailing
  // qualifier does ("long (in time)" is not "long"), only its leading label ("(bound form)") goes.
  const plain = keepQualifiers ? text.replace(/^(?:\s*\([^)]*\))+/, ' ') : text.replace(/\([^)]*\)/g, ' ');
  return plain
    .toLowerCase()
    .split(/[;,/]/)
    .map((part) => part.replace(/^\s*(?:to|an?|the)\s+/, '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

function exampleOf(card: Flashcard): EntryExample | undefined {
  const example = card.examples?.find((item) => !item.fromText) ?? card.examples?.[0];
  return example ? { chinese: example.chinese, pinyin: example.pinyin, english: example.english, audio: example.audio } : undefined;
}

export interface DictionarySense {
  text: string;
  /** The sense in the learner's language; '' when another sense's translation already says it. */
  translated?: string;
  /** A pointer sense ("variant of 和"): the word it points to. */
  ref?: { word: string; pinyin?: string };
}

/**
 * One reading's dictionary senses in dictionary order: what the word page
 * lists (before it drops senses the book already teaches) and what word-type
 * tags are keyed on. Surnames are left out; measure words are collected.
 */
export function readingDictionarySenses(rows: readonly DictionaryRowLike[]): { senses: DictionarySense[]; measureWords: MeasureWordDetail[] } {
  const senses: DictionarySense[] = [];
  const measureWords: MeasureWordDetail[] = [];
  for (const row of rows) {
    const translations = row.english ? definitionStrings(row.definitions) : null;
    for (const [place, raw] of definitionStrings(englishSenses(row)).entries()) {
      // Surnames mean nothing to a learner (the cleaner drops them from whole lists too).
      if (SURNAME_SENSE_RE.test(raw.trim())) continue;
      const sanitized = sanitizeDictionaryDefinitions([raw], { preferredScript: 'traditional' });
      for (const detail of sanitized.measure_word_details) {
        if (!measureWords.some((item) => item.char === detail.char)) measureWords.push(detail);
      }
      // The Taiwan reading stays in this list as before, so word-type tags keyed on it still match;
      // the word page shows it as a note instead of a meaning.
      const text = sanitized.definitions[0] ?? (sanitized.taiwan_pronunciation ? `${TAIWAN_PRONUNCIATION_PREFIX}${sanitized.taiwan_pronunciation}` : undefined);
      if (!text || senses.some((sense) => sense.text === text)) continue;
      const reference = extractCedictReference(raw.trim());
      const isPointer = Boolean(reference && raw.trim().length <= reference.raw.length + 2);
      const translated = translations && translations[place] !== raw ? sanitizeDictionaryDefinitions([translations[place]], { preferredScript: 'traditional' }).definitions[0] ?? '' : undefined;
      senses.push({ text, ...(translated === undefined ? {} : { translated }), ...(isPointer && reference ? { ref: { word: reference.traditional, pinyin: reference.pinyin } } : {}) });
    }
  }
  return { senses, measureWords };
}

/** A short fingerprint of a reading's senses: word-type tags apply only while the dictionary lists exactly these. */
export function senseChecksum(senses: readonly { text: string }[]): string {
  let hash = 0x811c9dc5;
  for (const char of senses.map((sense) => sense.text).join('\n')) {
    hash ^= char.codePointAt(0)!;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36);
}

/** One word type per sense (null for pointer senses), only when the tags were made for exactly these senses. */
export function senseTags(value: string | undefined, senses: readonly { text: string }[]): Array<string | null> | null {
  if (!value) return null;
  const [checksum, list = ''] = value.split('|');
  const tags = list.split(',');
  if (checksum !== senseChecksum(senses) || tags.length !== senses.length) return null;
  return tags.map((tag) => tag || null);
}

/**
 * Dictionary senses grouped by word type, Pleco style. A sense joins the
 * book's group with the same label (長: "long (in time)" under the book's
 * Stative verb), otherwise its own group in the order types first appear;
 * untagged and pointer senses stay last, unlabelled.
 */
function groupBySenseType(groups: EntrySenseGroup[], senses: ReadonlyArray<{ sense: EntrySense; tag: string | null }>): void {
  const untagged: EntrySense[] = [];
  for (const { sense, tag } of senses) {
    if (!tag) { untagged.push(sense); continue; }
    const label = formatPosLabel(tag);
    const group = groups.find((item) => item.pos !== null && formatPosLabel(item.pos) === label);
    if (group) group.senses.push(sense);
    else groups.push({ pos: tag, senses: [sense] });
  }
  if (untagged.length > 0) groups.push({ pos: null, senses: untagged });
}

function buildReading(key: string, rows: readonly DictionaryRowLike[], cards: readonly Flashcard[], { posTags, senseExamples }: EntryLookups = {}): EntryReading {
  const groups: EntrySenseGroup[] = [];
  const { senses: allSenses, measureWords } = readingDictionarySenses(rows);
  const addMeasure = (detail: MeasureWordDetail) => {
    if (!measureWords.some((item) => item.char === detail.char)) measureWords.push(detail);
  };

  const taught = new Set<string>();
  const shown = new Set<string>();
  for (const card of cards) {
    const split = splitCourseMeasureWords(card.back.trim());
    split.measureWords.forEach(addMeasure);
    const { meaning } = splitCourseMeasureWords(englishMeaning(card));
    glossParts(meaning).forEach((part) => taught.add(part));
    glossParts(split.meaning).forEach((part) => shown.add(part));
    const pos = card.pos?.trim() || null;
    const group = groups.find((item) => item.pos === pos) ?? (() => {
      const created: EntrySenseGroup = { pos, senses: [] };
      groups.push(created);
      return created;
    })();
    if (group.senses.some((sense) => sense.text === meaning)) continue;
    const simple = card.simple?.trim() ? splitCourseMeasureWords(card.simple.trim()).meaning : undefined;
    group.senses.push({ text: meaning, ...(split.meaning === meaning ? {} : { translated: split.meaning }), ...(simple ? { simple } : {}), course: { bookId: card.bookId, lessonId: card.lessonId }, example: exampleOf(card) });
  }

  const referenceOnly = rows.length > 0 && rows.every((row) => isReferenceOnlyDefinitions(englishSenses(row)));
  // Word types are keyed on the full sense list; senses the book already teaches are then left out.
  const lookupKey = posTagsKey(rows[0]?.traditional ?? '', rows[0]?.pinyin_accented);
  const tags = senseTags(posTags?.(lookupKey), allSenses);
  // A Taiwan-reading note is not a meaning: it becomes `otherReading` below.
  const taiwanPinyin = rows.find((row) => row.taiwan_pinyin)?.taiwan_pinyin;
  const taiwan = taiwanPinyin ?? allSenses.map((sense) => taiwanPronunciationOf(sense.text)).find(Boolean) ?? null;
  const dictionarySenses = allSenses
    .map((sense, index) => ({ sense: sense as EntrySense, tag: tags?.[index] ?? null }))
    .filter(({ sense }) => !taiwanPronunciationOf(sense.text) && sense.translated !== '')
    .filter(({ sense }) => {
      const parts = glossParts(sense.text, true);
      if (parts.length > 0 && parts.every((part) => taught.has(part))) return false;
      if (!sense.translated) return true;
      // Two English senses can have one word in the learner's language ("age", "era"): it is listed once.
      const translated = glossParts(sense.translated, true);
      const isNew = translated.length === 0 || translated.some((part) => !shown.has(part));
      translated.forEach((part) => shown.add(part));
      return isNew;
    });
  groupBySenseType(groups, dictionarySenses);
  attachExamples(groups, senseExamples?.(lookupKey) ?? []);

  const firstCard = cards[0];
  const rowPinyin = rows.find((row) => row.pinyin_accented)?.pinyin_accented ?? '';
  const pinyin = firstCard?.pinyin
    ? firstCard.pinyin.split('/').find((reading) => readingKey(reading) === key) ?? firstCard.pinyin.split('/')[0]
    : taiwanPinyin ?? rowPinyin;
  const headSense = groups[0]?.senses.find((sense) => !sense.ref) ?? groups[0]?.senses[0];
  const headline = headSense?.translated ?? headSense?.text ?? '';
  const display = pinyin.trim();
  const otherReading: EntryReading['otherReading'] = !taiwan ? undefined
    : readingKey(taiwan) === readingKey(display)
      ? (rowPinyin && readingKey(rowPinyin) !== readingKey(display) ? { region: 'Mainland', pinyin: writtenLike(display, rowPinyin) } : undefined)
      : { region: 'Taiwan', pinyin: writtenLike(display, taiwan) };
  return { key, pinyin: display, dictionaryPinyin: rowPinyin.trim(), cards: [...cards], groups, measureWords, reference: referenceOnly && cards.length === 0, headline, ...(otherReading ? { otherReading } : {}) };
}

/**
 * The word page's entry: every reading of `word`, each with its course senses
 * first (grouped by the book's part of speech, with the lesson and example)
 * and then the dictionary's remaining senses. `rows` may include rows reached
 * through a shared simplified form; only rows of `word` itself are used, so a
 * variant (咊) never borrows the main word's (和) lessons.
 */
export function buildWordEntry(
  word: string,
  rows: readonly DictionaryRowLike[],
  cards: readonly Flashcard[],
  taiwanReadings: readonly string[] = [],
  lookups: EntryLookups = {},
): WordEntry | null {
  const own = rows.filter((row) => row.traditional === word);
  // A simplified spelling ("长") opens its traditional word.
  const traditional = own.length > 0 ? word : rows.find((row) => !isReferenceOnlyDefinitions(englishSenses(row)))?.traditional ?? rows[0]?.traditional;
  if (!traditional) return null;
  const wordRows = rows.filter((row) => row.traditional === traditional);
  const wordCards = cards.filter((card) => courseWordOf(card) === traditional);
  const links = linkCourseReadings(wordRows, wordCards);
  const readings = orderReadingKeys(wordRows, links, taiwanReadings).map((key) =>
    buildReading(key, wordRows.filter((row) => readingKey(row.pinyin_accented) === key), links.get(key) ?? [], lookups));
  const grammar = attachUsage(traditional, readings, lookups.usage);
  return { word: traditional, simplified: wordRows[0]?.simplified ?? traditional, readings, grammar };
}

/**
 * A sense as the learner reads it: the course's simple gloss when they chose simple
 * definitions, and without the dictionary's "(bound form)" jargon (see `isBoundForm`).
 */
export function senseText(sense: EntrySense, simple = false): string {
  return withoutBoundForm((simple && sense.simple) || sense.translated || sense.text).text;
}

/** A dictionary sense that only lives inside longer words (行 "to walk" in 旅行): the page marks it "only in words". */
export function isBoundForm(sense: EntrySense): boolean {
  return withoutBoundForm(sense.text).bound;
}

/** What a reading means at a glance (hero and search row): the book's sense, else the first dictionary sense. */
export function readingHeadline(reading: EntryReading, simple = false): string {
  const course = reading.groups.flatMap((group) => group.senses).find((sense) => sense.course);
  return course ? senseText(course, simple) : withoutBoundForm(reading.headline).text;
}

/**
 * What a search row says a word means: the lesson's meaning (as the word page
 * leads with it), else the dictionary's first two senses. Never every sense run together.
 */
export function searchRowMeaning(row: { courseDefinition?: string; courseSimple?: string; definitions: unknown }, simple = false): string {
  const course = ((simple && row.courseSimple) || row.courseDefinition)?.trim();
  if (course) return splitCourseMeasureWords(course).meaning;
  return definitionStrings(row.definitions)
    .map((text) => withoutBoundForm(text.trim()).text)
    .filter((text) => text && !taiwanPronunciationOf(text))
    .slice(0, 2)
    .join('; ');
}

/**
 * The Taiwan reading of a word page's word when it differs from the
 * dictionary's spelling of the same reading: 垃圾 lèsè (dictionary lājī),
 * 行李 xínglǐ (dictionary xíng li); null otherwise, so 東西 dōngxi, which the
 * dictionary spells the same, changes nothing. Lists of longer words on that
 * page use it (`withTaiwanReading`).
 */
export function taiwanReadingOf(entry: WordEntry, reading: EntryReading | undefined): { word: string; pinyin: string } | null {
  if (!reading || Array.from(entry.word).length < 2 || !reading.dictionaryPinyin) return null;
  return readingKey(reading.pinyin) !== readingKey(reading.dictionaryPinyin) ? { word: entry.word, pinyin: reading.pinyin } : null;
}

/**
 * A longer dictionary word's pinyin with the books' reading of the word inside
 * it: 垃圾堆 "lā jī duī" holds 垃圾, read lèsè → "lè sè duī"; 行李箱 "xíng li
 * xiāng" → "xíng lǐ xiāng", so the page never mixes the two standards. Only the
 * page's own word (`taiwanReadingOf`), never a guess, and only when every
 * syllable lines up; otherwise the pinyin is returned as it was.
 */
export function withTaiwanReading(longer: string, pinyin: string, taiwan: { word: string; pinyin: string } | null | undefined): string {
  if (!taiwan || longer === taiwan.word || !longer.includes(taiwan.word)) return pinyin;
  const chars = Array.from(longer);
  const syllables = pinyin.trim().split(/\s+/);
  const inner = characterReadings(taiwan.word, taiwan.pinyin)?.readings;
  const length = Array.from(taiwan.word).length;
  if (syllables.length !== chars.length || !inner || inner.length !== length || inner.some((options) => options.length !== 1)) return pinyin;
  for (let start = 0; start + length <= chars.length; start += 1) {
    if (chars.slice(start, start + length).join('') !== taiwan.word) continue;
    inner.forEach(([reading], offset) => { syllables[start + offset] = numberToToneMarks(reading); });
    start += length - 1;
  }
  return syllables.join(' ');
}

/** The reading to lead with: the one a row was opened for, else the first. */
export function pickReading(entry: WordEntry, preferred?: string | null): EntryReading | undefined {
  const key = readingKey(preferred);
  if (key) {
    const exact = entry.readings.find((reading) => reading.key === key || reading.cards.some((card) => cardReadingKeys(card).includes(key)));
    if (exact) return exact;
  }
  return entry.readings[0];
}
