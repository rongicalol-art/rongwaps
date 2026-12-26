import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { stripTones } from '../../src/data/pinyinTables';
import { alignWordSyllables } from '../../src/utils/pinyin/pinyinTones';

/**
 * `npm run pronunciation:taiwan` — the Taiwan reading of every dictionary word that CC-CEDICT spells the mainland way
 * (研究 yán jiū → yán jiù), into public/data/pronunciation/taiwan-words.json: dictionary row → reading.
 *
 * A syllable is a candidate when pronunciation.json marks it as the other region's reading of that character. It changes
 * only when the Ministry of Education's 重編國語辭典修訂本 confirms the Taiwan reading there:
 *   1. it lists the word itself with it; else
 *   2. it lists a shorter word inside with it (研究 in 研究人員), the longest first; else
 *   3. it knows only that reading of the character, or gives it first (期 qí). Characters whose readings mean different
 *      things (MEANING_DECIDES) stop at 2.
 * The dictionary rows keep their own spelling: word types and examples are keyed on it, and a search finds both.
 *
 * Input: gitignored output/pronunciation/moe-revised.json (scripts/pronunciation/moeReadings.py).
 */
const ROOT = resolve(import.meta.dirname, '../..');
const MOE = resolve(ROOT, 'output/pronunciation/moe-revised.json');
const OUT = resolve(ROOT, 'public/data/pronunciation/taiwan-words.json');
/** 差點 chà but 差別 chā, 人質 zhì but 品質 zhí, 沒勁 jìn, 炸雞 zhá, 澎湖 Péng, 對稱 chèng, 壓軸, 結出, 潰膿, 年載. */
const MEANING_DECIDES = new Set('差稱結炸勁軸澎潰');
/** The same for one character of a word: read as here, not by rule 3. */
const KEEP = /質鋪|抵質|典質|年載|史冊|景頗|載湉|載伯德|揭載/;

if (!existsSync(MOE)) throw new Error(`Missing ${MOE}: see scripts/pronunciation/moeReadings.py`);
const read = <T>(path: string) => JSON.parse(readFileSync(resolve(ROOT, path), 'utf8')) as T;
const nfc = (text: string) => text.toLowerCase().normalize('NFC');

/** Word → its readings there, the first one first, one syllable per character. */
const ministry = new Map<string, string[][]>();
for (const [word, pinyin] of read<[string, string, string, string][]>(MOE).sort((a, b) => Number(a[3]) - Number(b[3]))) {
  const text = word.replace(/[，、。；：？！]/g, '');
  const syllables = nfc(pinyin).replace(/[（(].*?[)）]/g, '').split(/[\s,，、]+/).filter(Boolean);
  if (syllables.length === Array.from(text).length) ministry.set(text, [...(ministry.get(text) ?? []), syllables]);
}

const taiwanOf = new Map<string, string>();
const mainlandOf = new Map<string, Set<string>>();
for (const [character, value] of Object.entries(read<{ readings: Record<string, string> }>('public/data/pronunciation/pronunciation.json').readings)) {
  const [first, ...rest] = value.split('|');
  taiwanOf.set(character, first.split(':')[0]);
  mainlandOf.set(character, new Set(rest.filter((part) => part.includes('~')).map((part) => part.split(':')[0].replace('~', ''))));
}

/** The reading the Ministry gives the character at `at` of a word, or null when that decides nothing. */
function confirmed(chars: string[], syllables: string[], at: number): string | null {
  const own = syllables[at];
  const taiwan = taiwanOf.get(chars[at])!;
  const decide = (readings: string[][], start: number): string | null | undefined => {
    const same = readings.filter((reading) => reading.every((syllable, index) => start + index === at || stripTones(syllable) === stripTones(syllables[start + index])));
    if (same.length === 0) return undefined;
    const here = same.map((reading) => reading[at - start]);
    return !here.includes(own) && here.includes(taiwan) ? taiwan : null;
  };
  for (let length = chars.length; length >= 2; length -= 1) {
    for (let start = Math.max(0, at - length + 1); start <= Math.min(at, chars.length - length); start += 1) {
      const found = decide(ministry.get(chars.slice(start, start + length).join('')) ?? [], start);
      if (found !== undefined) return found;
    }
  }
  const alone = (ministry.get(chars[at]) ?? []).map(([syllable]) => syllable);
  if (MEANING_DECIDES.has(chars[at]) || KEEP.test(chars.join(''))) return null;
  return alone[0] === taiwan || (alone.includes(taiwan) && !alone.includes(own)) ? taiwan : null;
}

const readings: Record<string, string> = {};
const candidates = new Set<number>();
for (const file of readdirSync(resolve(ROOT, 'public/data/dictionary')).filter((name) => name.startsWith('shard-')).sort()) {
  for (const [id, simplified, traditional, pinyin] of read<{ items: [number, string, string, string][] }>(`public/data/dictionary/${file}`).items) {
    const chars = Array.from(traditional || simplified);
    const aligned = chars.length > 1 ? alignWordSyllables(chars.join(''), pinyin) : null;
    if (!aligned) continue;
    const syllables = aligned.map((syllable) => nfc(syllable?.text ?? ''));
    let shown = '';
    let rest = pinyin.normalize('NFC');
    let candidate = false;
    for (const [at, syllable] of syllables.entries()) {
      if (!syllable) continue;
      const start = nfc(rest).indexOf(syllable);
      const isMainland = syllable !== taiwanOf.get(chars[at]) && mainlandOf.get(chars[at])?.has(syllable);
      candidate ||= Boolean(isMainland);
      const taiwan = isMainland ? confirmed(chars, syllables, at) : null;
      const written = rest.slice(start, start + syllable.length);
      // Names keep their capital letter.
      const isCapital = written[0] !== written[0].toLowerCase();
      shown += rest.slice(0, start) + (taiwan ? (isCapital ? taiwan[0].toUpperCase() + taiwan.slice(1) : taiwan) : written);
      rest = rest.slice(start + syllable.length);
    }
    shown += rest;
    if (candidate) candidates.add(id);
    if (shown !== pinyin.normalize('NFC')) readings[id] = shown;
  }
}
writeFileSync(OUT, `${JSON.stringify({ schemaVersion: 1, count: Object.keys(readings).length, readings })}\n`);
console.log(`${candidates.size} words use a mainland reading; ${Object.keys(readings).length} get the Taiwan one.`);
