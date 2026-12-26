import { debugLogger } from '../utils/debug/debugLogger';
import { readString, writeString } from '../utils/browser/localStorage';
import { setInterfaceTable } from '../utils/interfaceText';
import { HELP_LANGUAGES, languageToOffer, textKey, translateContent, type HelpLanguage, type HelpSource } from '../utils/helpText';
import { getBookParts, type GenericContentManifest } from '../utils/packValidators';
import { createPackLoader, type PackLoader } from './packLoader';

const STORAGE_KEY = 'rongwaps:help-language';

function savedLanguage(): HelpLanguage {
  const saved = typeof window === 'undefined' ? null : readString(STORAGE_KEY);
  return HELP_LANGUAGES.find(({ value }) => value === saved)?.value ?? 'en';
}

/**
 * The language of the app on this device: its interface, meanings and explanations. Read once: every card, sentence
 * and page in memory is in it, so choosing another one starts the app again instead of hunting down each copy.
 */
export const helpLanguage = savedLanguage();
/** The voice that reads a meaning aloud. */
export const helpSpeech = HELP_LANGUAGES.find(({ value }) => value === helpLanguage)!.speech;

/** Asked about once on this device: on the landing page (`HelpLanguageOffer`), or picked ahead in the pop-up after sign-in (`StudyYourWay`). */
export const offeredLanguage = typeof window === 'undefined' ? null : languageToOffer(readString(STORAGE_KEY), navigator.languages ?? []);

export function chooseHelpLanguage(next: HelpLanguage): void {
  writeString(STORAGE_KEY, next);
  if (next !== helpLanguage) window.location.reload();
}

/** The interface's own words, before the first screen shows. Without them (a first start offline) the interface is English. */
export async function loadInterfaceLanguage(): Promise<void> {
  if (helpLanguage === 'en') return;
  try {
    const { default: table } = await (helpLanguage === 'id' ? import('../data/interface/id.json') : import('../data/interface/vi.json'));
    setInterfaceTable(table, helpLanguage);
    document.documentElement.lang = helpLanguage;
  } catch (error) {
    debugLogger.warn('App', 'Interface texts unavailable; showing English.', error);
  }
}

/** `words`: course word id → meaning. `text`: `textKey` of an English text → the same text in the learner's language. */
interface HelpPack { schemaVersion: number; bookId: number; count: number; words: Record<string, string>; text: Record<string, string> }

let loader: PackLoader<GenericContentManifest, HelpPack> | null = null;
let source: Promise<HelpSource | null> | null = null;

function loadSource(): Promise<HelpSource | null> {
  const folder = `/data/help/${helpLanguage}/`;
  loader ??= createPackLoader<GenericContentManifest, HelpPack, HelpPack>({
    namespace: 'help', manifestPath: `${folder}manifest.json`, manifestLabel: 'Help manifest', partPathPrefix: folder,
    partLabel: (bookId) => `Help book ${bookId}`,
    validateManifest: (manifest) => manifest.schemaVersion === 1 && typeof manifest.version === 'string' && Array.isArray(manifest.books),
    getParts: getBookParts,
    validatePack: (pack, part) => pack.schemaVersion === 1 && pack.bookId === part.key && pack.count === part.count
      && Object.keys(pack.words ?? {}).length + Object.keys(pack.text ?? {}).length === part.count,
  });
  source ??= loader.loadAllParts().then((books) => {
    const words = new Map(books.flatMap((book) => Object.entries(book.words)));
    const text = new Map(books.flatMap((book) => Object.entries(book.text)));
    return { word: (id: string) => words.get(id), text: (english: string) => text.get(textKey(english)) };
  }).catch((error) => {
    debugLogger.warn('Cache', 'Help texts unavailable; showing English.', error);
    source = null;
    return null;
  });
  return source;
}

/** Puts a freshly loaded content file into the learner's language, in place. English needs nothing; without the help files the English stays. */
export async function toLearnerLanguage(pack: unknown): Promise<void> {
  if (helpLanguage === 'en') return;
  const help = await loadSource();
  if (help) translateContent(pack, help);
}
