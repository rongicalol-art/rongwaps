// Optional-group expansion is capped so a pathological entry cannot explode
// into hundreds of forms; beyond the cap only all-on and all-off are kept.
const MAX_OPTIONAL_GROUPS = 3;

/**
 * The notation in ASCII, and only the notation: the comma inside a saying stays as its sentences print it
 * (臺上一分鐘，臺下十年功). The gap before a pattern (……之一) and the mark after a question (這還用說嗎？) are not said.
 */
const plainForms = (word: string) => word.replace(/／/g, '/').replace(/（/g, '(').replace(/）/g, ')')
  .split('/').map((form) => form.trim().replace(/^…+|[…？！。]+$/gu, '')).filter(Boolean);

/**
 * Expand the optional groups of one slash-free form (`plainForms`):
 * `(一)點(兒)` means 一 and 兒 are optional, so every
 * combination is a real spoken form (一點兒, 一點, 點兒, 點).
 */
function expandOptionalGroups(form: string): string[] {
  const segments: string[] = [];
  let buffer = '';
  let index = 0;
  while (index < form.length) {
    if (form[index] === '(') {
      const close = form.indexOf(')', index + 1);
      if (close === -1) {
        buffer += form.slice(index);
        break;
      }
      segments.push(buffer);
      buffer = '';
      segments.push(form.slice(index + 1, close));
      index = close + 1;
    } else {
      buffer += form[index];
      index += 1;
    }
  }
  segments.push(buffer);

  const groupCount = (segments.length - 1) / 2;
  if (groupCount === 0) return [form];

  const forms = new Set<string>();
  if (groupCount > MAX_OPTIONAL_GROUPS) {
    // Too many combinations: keep the full form and the bare core only.
    forms.add(segments.join(''));
    forms.add(segments.filter((_, i) => i % 2 === 0).join(''));
  } else {
    for (let mask = 0; mask < 1 << groupCount; mask += 1) {
      let combined = '';
      for (let i = 0; i < segments.length; i += 1) {
        if (i % 2 === 0) combined += segments[i];
        else if (mask & (1 << ((i - 1) / 2))) combined += segments[i];
      }
      if (combined) forms.add(combined);
    }
  }
  return Array.from(forms);
}

/**
 * Expand a raw vocabulary form into every searchable variant.
 *
 * Notation handled:
 * - `/` means "or": 腳踏車/自行車 → both forms (multi-way and mixed scripts
 *   like 臺灣/台灣/台湾 are supported).
 * - `(...)` means "optional": 有(一)點(兒) → 有一點兒, 有一點, 有點兒, 有點.
 * - Combined forms: 車(子)/汽車 → 車子, 汽車, 車.
 *
 * - `……` inside a pattern: 哪裡有……的道理 matches its parts in order (`gapRanges`).
 *
 * Everything else (～, 、, ASCII letters) is kept literally. Returns
 * longest-first so callers that scan for "the form actually present" hit the
 * most specific match first.
 */
export function extractSearchVariants(word: string): string[] {
  if (!word) return [];
  const variants = new Set<string>();
  for (const part of plainForms(word)) {
    for (const form of expandOptionalGroups(part)) {
      if (form) variants.add(form);
    }
  }
  return Array.from(variants).sort((a, b) => b.length - a.length);
}

/**
 * Every search form for a flashcard: the raw traditional and simplified forms
 * as authored (both scripts must be searched — a simplified sentence will
 * never contain the traditional form), plus the display front as a fallback.
 * Fully expanded and deduplicated, longest-first.
 */
export function extractWordVariants(front: string, traditional?: string, simplified?: string): string[] {
  const variants = new Set<string>();
  for (const form of [traditional, simplified, front]) {
    if (!form) continue;
    for (const variant of extractSearchVariants(form)) variants.add(variant);
  }
  return Array.from(variants).sort((a, b) => b.length - a.length);
}

/** Where the parts of a pattern with a gap stand (哪裡有不承認的道理), one after the other; empty when one is missing. */
function gapRanges(sentence: string, form: string): Array<[number, number]> {
  const ranges: Array<[number, number]> = [];
  for (const part of form.split(/…+/)) {
    const at = sentence.indexOf(part, ranges.at(-1)?.[1] ?? 0);
    if (at === -1) return [];
    ranges.push([at, at + part.length]);
  }
  return ranges;
}

/**
 * True when the sentence uses the word: it contains one of the expanded forms,
 * or — for separable verb-object cards (`pos` has `-sep`: V-sep 找錢, Vs-sep 傷心,
 * Vp-sep 發財) — the sentence splits it, as in 找您七百八十五塊錢 and 放四天假
 * (`splitWordRanges`). The split form is only tried for those cards, so ordinary
 * words keep exact block matching. The phrase 嚇一跳 takes 了 after its verb: 把我嚇了一跳.
 */
export function sentenceMatchesForms(
  sentence: string | undefined,
  forms: readonly string[],
  pos?: string,
): boolean {
  if (!sentence) return false;
  if (forms.some((form) => form && (sentence.includes(form) || (form.includes('…') && gapRanges(sentence, form).length > 0)))) return true;
  if (pos === 'Ph') return forms.some((form) => /^.一.$/.test(form) && sentence.includes(form.replace('一', '了一')));
  return Boolean(pos?.includes('-sep')) && splitWordRanges(sentence, forms).length > 0;
}

/**
 * What may stand between the verb and the object of a separable word: 了, how many, how long, whose. A comma ends the
 * phrase; 有, an adverb or a helping verb starts another one, so 路上有很多車 is not 上車 and 拜完祖先才能吃年夜飯 not 拜年.
 * 上 and 下 before a week or a month are "last" and "next": 下個星期的華語課 is not 下課.
 */
const INSIDE_A_WORD = /^(?![個个]?(?:星期|[週周次月]|禮拜|礼拜))[^，。？！；：、,.?!;:\s有才就也都還还又能會会想要在是]{1,8}$/;

/**
 * Where a separable word stands when the sentence splits it: [start, end] of the verb and of the object in
 * 媽媽生他的氣. The closest pair wins (救護車要救人一命: the second 救). Empty when no form is split here.
 * A pattern with a gap gives the place of each of its parts.
 */
export function splitWordRanges(sentence: string, forms: readonly string[]): Array<[number, number]> {
  let best: Array<[number, number]> = [];
  let gap = Infinity;
  for (const form of forms) {
    if (form.includes('…')) {
      const ranges = gapRanges(sentence, form);
      if (ranges.length > 0) return ranges;
      continue;
    }
    const [verb, object] = [form.slice(0, 1), form.slice(1)];
    if (!object) continue;
    for (let at = sentence.indexOf(object); at !== -1; at = sentence.indexOf(object, at + 1)) {
      const verbAt = at > 0 ? sentence.lastIndexOf(verb, at - 1) : -1;
      if (verbAt === -1 || at - verbAt >= gap || !INSIDE_A_WORD.test(sentence.slice(verbAt + 1, at))) continue;
      gap = at - verbAt;
      best = [[verbAt, verbAt + 1], [at, at + object.length]];
    }
  }
  return best;
}
