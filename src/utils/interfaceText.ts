/**
 * The interface in the learner's language. Screens are written in English; as React makes an element, the text it is
 * about to show is swapped here (src/lib/interface/), so no screen knows about languages. The table's keys are the
 * English texts, with a place for what changes: `#` a number, `字` Chinese, `*` anything else (a name, a date), and
 * `<a>` an element inside the sentence. "Lesson # test", "Report *?", "What does it <a>?". In a translation each one
 * takes the next value of its kind, `#2` the second. Texts joined by " · ", " / ", a comma or a colon ("Book 2 ·
 * Lesson 3") are looked up one by one. A text that is not in the table stays English.
 */
export type InterfaceTable = Readonly<Record<string, string>>;
interface Pattern { shape: RegExp; kinds: string[]; translation: string }

const NUMBER = String.raw`\d+(?:[.,:]\d+)*`;
const CHINESE = '[⺀-鿿豈-﫿＀-￯]+';
const VALUES = new RegExp(`${NUMBER}|${CHINESE}`, 'g');
const PLACE = /[#字*]/g;
const kindOf = (value: string) => (/^\d/.test(value) ? '#' : '字');
const plain = (text: string) => text.replace(/’/g, "'").replace(/\s+/g, ' ').trim();

let table: ReadonlyMap<string, string> | null = null;
let patterns: readonly Pattern[] = [];
let locale: string | null = null;
const known = new Map<string, string>();
const KNOWN_LIMIT = 4000;
/** While developing: the texts shown so far that have no translation. */
export const missedTexts = new Set<string>();

function patternOf(key: string, translation: string): Pattern {
  const shape = key.replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    .replace(PLACE, (place) => `(${place === '#' ? NUMBER : place === '字' ? CHINESE : '.+?'})`);
  return { shape: new RegExp(`^${shape}$`), kinds: key.match(PLACE)!, translation };
}

export function setInterfaceTable(next: InterfaceTable | null, language: string | null = null): void {
  const entries = Object.entries(next ?? {});
  table = next && new Map(entries);
  locale = next && language;
  // The most exact pattern first: "Remove * from saved words" before "Remove *".
  patterns = entries.filter(([key]) => key.includes('*')).sort(([a], [b]) => b.length - a.length).map(([key, text]) => patternOf(key, text));
  known.clear();
}
export const hasInterfaceTable = (): boolean => table !== null;
/** For dates and numbers in interface texts: the learner's language, or the English the text was written for. */
export const interfaceLocale = (english = 'en'): string => locale ?? english;

/** Monday to Sunday, as short as a calendar has them: M T W … , T2 T3 T4 …. */
export const weekdayLetters = (): string[] => Array.from({ length: 7 }, (_, day) =>
  new Intl.DateTimeFormat(interfaceLocale(), { weekday: 'narrow', timeZone: 'UTC' }).format(Date.UTC(2024, 0, day + 1)));

/** The table key of an English text, and the numbers and Chinese taken out of it. */
export function interfaceKey(text: string): { key: string; values: string[] } {
  const values: string[] = [];
  const key = plain(text).replace(VALUES, (value) => { values.push(value); return kindOf(value); });
  return { key, values };
}

function fill(translation: string, kinds: readonly string[], values: readonly string[]): string {
  const next: Record<string, number> = {};
  return translation.replace(/(“?)([#字*])(\d?)/g, (_, quote: string, kind: string, place: string) => {
    const ofKind = values.filter((_value, index) => kinds[index] === kind);
    next[kind] = place ? Number(place) : (next[kind] ?? 0) + 1;
    const value = ofKind[next[kind] - 1] ?? '';
    // `*` may hold an interface text itself ("Vocabulary done"); in quotes it is what the learner typed.
    return quote + (kind === '*' && !quote ? translated(value) ?? value : value);
  });
}

function translated(text: string): string | undefined {
  const { key, values } = interfaceKey(text);
  const exact = table?.get(key);
  if (exact !== undefined) return fill(exact, values.map(kindOf), values);
  const sentence = plain(text);
  for (const { shape, kinds, translation } of patterns) {
    const match = shape.exec(sentence);
    if (match) return fill(translation, kinds, match.slice(1));
  }
  return partByPart(sentence, / [·/] /) ?? partByPart(sentence, /: /, true) ?? partByPart(sentence, /, /, true);
}

/** `whole`: only when every part is known, since any English sentence can hold a comma or a colon. */
function partByPart(sentence: string, between: RegExp, whole = false): string | undefined {
  const parts = sentence.split(between);
  if (parts.length < 2) return undefined;
  const found = parts.map((part) => (/[A-Za-z]/.test(part) ? translated(part) : part));
  if (whole ? found.includes(undefined) : !found.some((part, index) => part !== undefined && /[A-Za-z]/.test(parts[index]))) return undefined;
  const marks = sentence.match(new RegExp(between, 'g'))!;
  return found.map((part, index) => (part ?? parts[index]) + (marks[index] ?? '')).join('');
}

/**
 * An interface text in the learner's language. Called directly only for text React never shows (a page title, a share
 * sheet), or with a `sense` for an English text that needs a second translation there: key "Got it (card)".
 */
export function say(text: string, sense?: string): string {
  if (!table || !/[A-Za-z]/.test(text)) return text;
  const own = sense && table.get(`${text} (${sense})`);
  if (own) {
    known.set(own, own);
    return own;
  }
  const before = known.get(text);
  if (before !== undefined) return before;
  const found = translated(text);
  if (found === undefined && import.meta.env?.DEV) missedTexts.add(text.trim());
  // The spaces around a piece of a sentence belong to the sentence.
  const result = found === undefined ? text : /^\s*/.exec(text)![0] + found + /\s*$/.exec(text)![0];
  if (known.size >= KNOWN_LIMIT) known.clear();
  known.set(text, result);
  // A component hands its text on to the page element inside it: the second time it is already translated.
  known.set(result, result);
  return result;
}

const isText = (child: unknown): child is string | number => typeof child === 'string' || typeof child === 'number';
const isEmpty = (child: unknown) => child === null || child === undefined || typeof child === 'boolean';
const ELEMENT = /<([a-z])>/;

/**
 * Text and values side by side are one sentence (`{count} words`) and are looked up as one, with the elements between
 * them; without a translation for the whole, the text on each side of an element is looked up on its own. Children keep
 * their places, so React keeps the elements, unless the translation needs another order.
 */
export function sayAll(children: readonly unknown[]): readonly unknown[] {
  if (!table || !children.some((child) => typeof child === 'string' && /[A-Za-z]/.test(child))) return children;
  const elements: unknown[] = [];
  const places: number[][] = [[]];
  const sentence = children.map((child, index) => {
    if (isText(child)) { places[elements.length].push(index); return String(child); }
    if (isEmpty(child)) return '';
    elements.push(child);
    places.push([]);
    return `<${String.fromCharCode(96 + elements.length)}>`;
  }).join('');
  const whole = translated(sentence);
  const pieces = whole === undefined ? sentence.split(ELEMENT).map((piece, index) => (index % 2 ? piece : say(piece))) : whole.split(ELEMENT);
  const sameOrder = pieces.every((piece, index) => (index % 2 ? piece.charCodeAt(0) - 97 === (index - 1) / 2 : !piece || places[index / 2]?.length > 0));
  if (!sameOrder || pieces.length !== places.length * 2 - 1) {
    return pieces.map((piece, index) => (index % 2 ? elements[piece.charCodeAt(0) - 97] : piece)).filter((piece) => piece !== '');
  }
  const next = [...children];
  places.forEach((indexes, run) => indexes.forEach((index, order) => { next[index] = order ? '' : pieces[run * 2]; }));
  return next;
}
