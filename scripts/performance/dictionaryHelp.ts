/**
 * The dictionary in the languages a learner can choose instead of English: from content/help/<language>/, the same
 * files as the English dictionary in /data/help/<language>/ (`dictionaryFolder`), so the app only reads another folder.
 * Built with the study packs and never committed. A sense without a translation stays English.
 */
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { isNoisyDictionarySuggestion, sanitizeDictionaryDefinitions } from '../../shared/dictionaryDefinitions';
import type { CompactSearchEntry } from '../../shared/dictionarySearch';
import { dictionaryFolder, translateContent, type HelpLanguage } from '../../src/utils/helpText';
import type { DictionaryExamplesPack, DictionaryUsagePack, GenericContentManifest } from '../../src/utils/packValidators';
import { splitCourseMeasureWords } from '../../src/utils/vocabulary/measureWords';
import { courseSearchFiles, type CourseLookup } from './courseSearchFiles';

type Row = [id: number, simplified: string, traditional: string, pinyin: string, senses: string[]];
/** One text per English sense: '' when a neighbour's text already says it, null when it stays English. */
type Senses = Array<string | null>;

const hash = (text: string) => createHash('sha256').update(text).digest('hex');
const toBytes = (value: unknown) => Buffer.from(JSON.stringify(value));
/** Labels the English senses lose when they are shown (`sanitizeDictionaryDefinitions`, `withoutBoundForm`), as these dictionaries write them. */
const LABELS = labels([
  'idiom', 'pepatah', 'slang', 'bahasa gaul', 'dialek', 'percakapan', 'cakapan', 'bahasa percakapan', 'ungkapan sehari-hari', 'pengucapan', 'kependekan', 'kiasan', 'harfiah',
  'bentuk terikat', 'bentuk yang terikat', 'morfem terikat', 'dạng kết hợp', 'dạng ràng buộc', 'hình thức ràng buộc', 'hình thức liên kết', 'hình vị',
  'thành ngữ', 'tiếng lóng', 'lóng', 'từ lóng', 'phương ngữ', 'tiếng địa phương', 'thổ ngữ', 'khẩu ngữ', 'thông tục', 'thân mật', 'nghĩa bóng', 'ví von', 'ẩn dụ', 'nghĩa đen',
]);
/** Words that are a label only in front of a sense: "đá (bóng)" is a real ball. */
const LEADING_LABELS = labels(['bóng', 'ví', 'ví dụ'], '^');
function labels(words: string[], before = '') {
  return new RegExp(`${before}\\s*\\(\\s*(?:${words.join('|')})\\s*\\)\\s*`, 'gi');
}
const readable = (text: string) => text.replace(LABELS, ' ').replace(LEADING_LABELS, '').replace(/\s+(?=[;,]|$)|^\s*[;,]\s*/g, '').trim() || text;

/** English has two words where another language has one ("to faint", "to pass out"): a row says it once. */
function once(senses: Senses): Senses {
  const said = new Set<string>();
  return senses.map((text) => {
    const parts = text?.toLowerCase().split(/;(?![^(]*\))/).map((part) => part.trim()) ?? [];
    const again = parts.length > 0 && parts.every((part) => said.has(part));
    for (const part of parts) said.add(part);
    return again ? '' : text;
  });
}

/** A row that only names a surname ("surname Nan"); next to real meanings the app leaves surnames out. */
const SURNAME: Partial<Record<HelpLanguage, string>> = { id: 'marga', vi: 'họ' };
const surname = (language: HelpLanguage, sense: string) => {
  const name = /^(?:two-character )?surname ([A-Z]\S*)$/.exec(sense)?.[1];
  return name ? `${SURNAME[language]} ${name}` : null;
};

/** "also pr. [shui2]": a second reading, which the free dictionaries leave in English. */
const ALSO_READ: Partial<Record<HelpLanguage, string>> = { id: 'juga dibaca', vi: 'cũng đọc là' };
const OR: Partial<Record<HelpLanguage, string>> = { id: 'atau', vi: 'hoặc' };
const alsoRead = (language: HelpLanguage, sense: string) => {
  const readings = /^also pr\. (\[[^\]]+\](?: or \[[^\]]+\])*)$/.exec(sense.trim())?.[1];
  return readings ? `${ALSO_READ[language]} ${readings.replaceAll(' or ', ` ${OR[language]} `)}` : null;
};

/** content/help/<language>/: the free dictionary's senses under our own, characters, and every other text by its English. */
export async function readDictionaryHelp(root: string, language: HelpLanguage) {
  const folder = resolve(root, 'content/help', language);
  const table = async (name: string) => (await readFile(resolve(folder, name), 'utf8')).split('\n').filter(Boolean).map((line) => line.split('\t'));
  const [dictionary, own, characters, ownCharacters, books] = await Promise.all([
    table('dictionary.tsv'), table('dictionary-own.tsv'), table('characters.tsv'), table('characters-own.tsv'),
    readdir(folder).then((names) => Promise.all(names.filter((name) => name.endsWith('.json')).map(async (name) => JSON.parse(await readFile(resolve(folder, name), 'utf8')) as { words?: Record<string, string>; text: Record<string, string> }))),
  ]);
  const free = new Map(dictionary.map(([id, word, ...texts]) => [Number(id), { word, texts }]));
  const ours = new Map<number, Array<{ place: number; english: string; text: string }>>();
  for (const [id, place, , english, text] of own) ours.set(Number(id), [...(ours.get(Number(id)) ?? []), { place: Number(place), english, text }]);
  const words = new Map(books.flatMap((book) => Object.entries(book.words ?? {})));
  const texts = new Map(books.flatMap((book) => Object.entries(book.text)));
  return {
    /** A row's senses, or null when all of them stay English. A row that changed since (another word or number of senses) is not trusted. */
    senses([id, simplified, traditional, , english]: Row): Senses | null {
      const found = free.get(id);
      const senses: Senses = found?.word === (traditional || simplified) && found.texts.length === english.length
        ? found.texts.map((text) => (text === '=' ? null : text && readable(text))) : english.map(() => null);
      for (const { place, english: meant, text } of ours.get(id) ?? []) if (english[place]?.trim() === meant) senses[place] = readable(text);
      const known = senses.some(Boolean) ? senses.map((text, place) => text ?? alsoRead(language, english[place])) : english.map((sense) => surname(language, sense));
      return known.some(Boolean) ? known : null;
    },
    characters: Object.fromEntries([...characters, ...ownCharacters.map(([character, , text]) => [character, text])]) as Record<string, string>,
    word: (id: string) => words.get(id),
    text: (english: string) => texts.get(english),
  };
}

export async function buildDictionaryHelp(root: string, language: HelpLanguage, lookup: CourseLookup): Promise<Map<string, Buffer>> {
  const json = async <T>(path: string): Promise<T> => JSON.parse(await readFile(resolve(root, `public${path}`), 'utf8')) as T;
  const help = await readDictionaryHelp(root, language);
  const folder = dictionaryFolder(language);
  const assets = new Map<string, Buffer>();

  /** The same shards as an English pack, each changed by `change`, under a manifest of their own. */
  const translateShards = async <T>(kind: string, change: (pack: T) => T) => {
    const manifest = await json<GenericContentManifest>(`/data/${kind}/manifest.json`);
    const shards = await Promise.all(manifest.shards!.map(async (part) => {
      const bytes = toBytes(change(await json<T>(part.path)));
      const path = part.path.replace('/data/', `${folder}/`);
      assets.set(path, bytes);
      return { ...part, path, sha256: hash(bytes.toString()), bytes: bytes.length };
    }));
    assets.set(`${folder}/${kind}/manifest.json`, toBytes({ ...manifest, version: hash(shards.map((shard) => shard.sha256).join()).slice(0, 16), shards }));
  };
  const say = (english: string) => help.text(english) ?? english;

  const known = new Map<number, { english: string[]; senses: Senses }>();
  await translateShards<{ items: Row[] }>('dictionary', (pack) => ({ ...pack, items: pack.items.map((row) => {
    const senses = help.senses(row);
    if (!senses) return row;
    known.set(row[0], { english: row[4], senses });
    return [...row, once(senses)] as unknown as Row;
  }) }));
  await translateShards<DictionaryExamplesPack>('dictionary-examples', (pack) => ({ ...pack, items: Object.fromEntries(Object.entries(pack.items)
    .map(([key, rows]) => [key, rows.map(([sense, chinese, pinyin, english, ...rest]) => [sense, chinese, pinyin, say(english), ...rest])])) as DictionaryExamplesPack['items'] }));
  await translateShards<DictionaryUsagePack>('dictionary-usage', (pack) => ({ ...pack, items: Object.fromEntries(Object.entries(pack.items).map(([word, usage]) => [word, {
    ...usage,
    ...(usage.g ? { g: usage.g.map((row) => [...row.slice(0, 6), say(row[6])] as typeof row) } : {}),
    ...(usage.s ? { s: usage.s.map(([chinese, pinyin, english, audio]) => [chinese, pinyin, say(english), audio] as [string, string, string, unknown]) } : {}),
  }])) }));

  translateContent(lookup.cards, help);
  const taught = new Map(lookup.rows.map(([row, card]) => [row, splitCourseMeasureWords(lookup.cards[card].back).meaning]));

  // The search index lists only what is translated, so an English word never matches here by accident; a row without a
  // translation keeps its place with no meanings, and the app shows its English. A course word is also found by its
  // lesson's meaning, which the learner knows it by.
  const index = await json<{ items: CompactSearchEntry[] }>('/data/search/dictionary-search-index.json');
  const items = index.items.map((item): CompactSearchEntry => {
    const row = known.get(item[0]);
    const listed = new Set(item[5]);
    const meanings = row?.senses.filter((text, place): text is string => Boolean(text) && listed.has(row.english[place])) ?? [];
    const lesson = taught.get(item[0]);
    if (lesson && !meanings.includes(lesson)) meanings.unshift(lesson);
    const measureWords = meanings.length ? item[5].filter((sense) => sense.startsWith('CL:')) : [];
    const translated: CompactSearchEntry = [item[0], item[1], item[2], item[3], item[4], [...once(meanings).filter(Boolean) as string[], ...measureWords], item[6], item[7]];
    if (isNoisyDictionarySuggestion(item[2] || item[1], sanitizeDictionaryDefinitions(item[5]).definitions[0])) translated.push(1);
    return translated;
  });
  assets.set(`${folder}/search/dictionary-search-index.json`, toBytes({ ...index, items }));

  const { readings: taiwan } = await json<{ readings: Record<string, string> }>('/data/pronunciation/taiwan-words.json');
  for (const [path, bytes] of courseSearchFiles(folder, lookup, items.map((item, place) => (item[5].length ? item : index.items[place])), taiwan)) assets.set(path, bytes);
  assets.set(`${folder}/characters.json`, toBytes(help.characters));
  return assets;
}
