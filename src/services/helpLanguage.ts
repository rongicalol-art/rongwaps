import { debugLogger } from '../utils/debug/debugLogger';
import { readString, writeString } from '../utils/browser/localStorage';
import { setInterfaceTable } from '../utils/interfaceText';
import { HELP_LANGUAGES, languageToOffer, textKey, translateContent, type HelpLanguage, type HelpSource } from '../utils/helpText';
import type { GenericContentManifest } from '../utils/packValidators';
import type { PackLoader } from './packLoader';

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

/** `words`: course word id → meaning. `text`: `textKey` of an English text → the same text in the learner's language. `bookId`: the file's number (`helpFileKey`). */
interface HelpPack { schemaVersion: number; bookId: number; count: number; words: Record<string, string>; text: Record<string, string> }

let loader: PackLoader<GenericContentManifest, HelpPack> | null = null;

/** What these files say together. */
async function loadSource(files: readonly number[]): Promise<HelpSource | null> {
  const folder = `/data/help/${helpLanguage}/`;
  try {
    // Loaded here, not with the app: only a learner studying in another language ever needs them.
    const [{ createPackLoader }, { getBookParts }] = await Promise.all([import('./packLoader'), import('../utils/packValidators')]);
    loader ??= createPackLoader<GenericContentManifest, HelpPack, HelpPack>({
      namespace: 'help', manifestPath: `${folder}manifest.json`, manifestLabel: 'Help manifest', partPathPrefix: folder,
      partLabel: (key) => `Help file ${key}`,
      validateManifest: (manifest) => manifest.schemaVersion === 1 && typeof manifest.version === 'string' && Array.isArray(manifest.books),
      getParts: getBookParts,
      validatePack: (pack, part) => pack.schemaVersion === 1 && pack.bookId === part.key && pack.count === part.count
        && Object.keys(pack.words ?? {}).length + Object.keys(pack.text ?? {}).length === part.count,
    });
    const packs = (await Promise.all(files.map(loader.loadPart))).filter((pack) => pack !== null);
    const find = (list: 'words' | 'text', key: string) => packs.find((pack) => pack[list][key])?.[list][key];
    return { word: (id) => find('words', id), text: (english) => find('text', textKey(english)) };
  } catch (error) {
    debugLogger.warn('Cache', 'Help texts unavailable; showing English.', error);
    return null;
  }
}

/** Puts a freshly loaded content file into the learner's language, in place, from the help `files` that hold its texts. English needs nothing; without the files the English stays. */
export async function toLearnerLanguage(pack: unknown, files: readonly number[], fields?: ReadonlySet<string>): Promise<void> {
  if (helpLanguage === 'en') return;
  const help = await loadSource(files);
  if (help) translateContent(pack, help, fields);
}
