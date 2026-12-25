import type { SentenceSegment } from '../../types/sentenceLookup';

export const HAN_CHARACTER = /\p{Script=Han}/u;
let segmenter: Intl.Segmenter | undefined;

const hanOnly = (text: string) => text.replace(/[^\p{Script=Han}]/gu, '');

/**
 * Where the browser's splitter reads course sentences wrongly: `|` marks the right cuts. Joined, the dictionary
 * explains 才能 as "talent", 都會 as "city" and 我去 as slang; cut in the wrong place, 不知道 becomes 不知 + 道.
 */
const RESPLIT = new Map((
  '才|能 都|會 都|会 我|去 不|想 不|忙 才|不 想|來 想|来 那|是 他|用 中|的 一|家 一家人 老|街 國|人 国|人 幾|號 几|号 年|前 '
  + '到|了 完|了 有|了 壞|了 坏|了 大|多|了 不得了 不|知道 中文|書 中文|书 十|分鐘 十|分钟'
).split(' ').map((cuts) => [cuts.replaceAll('|', ''), cuts.split('|')] as const));
const RESPLIT_MAX = Math.max(...[...RESPLIT.keys()].map((text) => text.length));

/** Applies RESPLIT where a listed text starts and ends on the splitter's own cuts, longest first. */
function resplit(parts: SentenceSegment[]): SentenceSegment[] {
  const result: SentenceSegment[] = [];
  for (let at = 0; at < parts.length;) {
    let joined = '';
    let match: { end: number; cuts: readonly string[] } | undefined;
    for (let end = at; end < parts.length && joined.length < RESPLIT_MAX; end++) {
      joined += parts[end].segment;
      const cuts = RESPLIT.get(joined);
      if (cuts) match = { end, cuts };
    }
    if (!match) { result.push(parts[at++]); continue; }
    let index = parts[at].index;
    for (const segment of match.cuts) {
      result.push({ segment, index, input: parts[at].input, isWordLike: true });
      index += segment.length;
    }
    at = match.end + 1;
  }
  return result;
}

/**
 * Authored word boundaries win; highlighting never changes lookup boundaries. In the sentence the words
 * spell, every one counts. A text that borrows them (an exercise line uses its page's example words) takes
 * only the longer ones: a single 在 must not cut 現在 in two.
 */
export function sentenceSegments(text: string, authoredWords: readonly string[] = []): SentenceSegment[] {
  const own = hanOnly(authoredWords.join('')) === hanOnly(text);
  const words = [...new Set(authoredWords.filter((word) => word && (own || Array.from(word).length > 1)))].sort((a, b) => b.length - a.length);
  const result: SentenceSegment[] = [];
  let index = 0;
  while (index < text.length) {
    const authored = words.find(word => text.startsWith(word, index));
    if (authored) {
      result.push({ segment: authored, index, input: text, isWordLike: HAN_CHARACTER.test(authored) });
      index += authored.length;
      continue;
    }
    let end = index + (text.codePointAt(index)! > 0xffff ? 2 : 1);
    while (end < text.length && !words.some(word => text.startsWith(word, end))) {
      end += text.codePointAt(end)! > 0xffff ? 2 : 1;
    }
    const run = text.slice(index, end);
    try {
      segmenter ??= new Intl.Segmenter('zh-TW', { granularity: 'word' });
      result.push(...resplit(Array.from(segmenter.segment(run), (part) => ({ ...part, index: index + part.index, input: text }))));
    } catch {
      let offset = index;
      for (const char of run) {
        result.push({ segment: char, index: offset, input: text, isWordLike: HAN_CHARACTER.test(char) });
        offset += char.length;
      }
    }
    index = end;
  }
  return result;
}

/** Candidates include subwords so an unknown phrase doesn't destroy known compounds. */
export function sentenceCandidates(segments: SentenceSegment[]): string[] {
  const candidates = new Set<string>();
  for (const { segment, isWordLike } of segments) {
    if (!isWordLike || !HAN_CHARACTER.test(segment)) continue;
    const chars = Array.from(segment);
    for (let start = 0; start < chars.length; start++) {
      for (let length = 2; length <= chars.length - start; length++) {
        candidates.add(chars.slice(start, start + length).join(''));
      }
    }
  }
  return [...candidates];
}

export function validatedSentenceSegments(segments: SentenceSegment[], valid: ReadonlySet<string>): SentenceSegment[] {
  return segments.flatMap(part => {
    if (!part.isWordLike || !HAN_CHARACTER.test(part.segment) || valid.has(part.segment)) return [part];
    const chars = Array.from(part.segment);
    const result: SentenceSegment[] = [];
    let offset = part.index;
    for (let start = 0; start < chars.length;) {
      let length = chars.length - start;
      while (length > 1 && !valid.has(chars.slice(start, start + length).join(''))) length--;
      const word = chars.slice(start, start + length).join('');
      result.push({ ...part, segment: word, index: offset });
      offset += word.length;
      start += length;
    }
    return resplit(result);
  });
}
