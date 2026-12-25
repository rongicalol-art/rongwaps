import type { HelpLanguage } from '../utils/helpText';
import { createDictionaryEngine, type DictionaryEngine } from './dictionaryEngine';

/**
 * Runs the dictionary off the main thread. Packs need the learner's session, which lives on the page:
 * the worker asks for a file (`load`), the page fetches it and hands the bytes back (`loaded`).
 */
export type DictionaryJob =
  | { kind: 'search'; query: string; limit: number }
  | { kind: 'lookup'; words: string[] }
  | { kind: 'course'; words: string[] }
  | { kind: 'examples'; query: string; limit: number };
type Incoming = ({ id: number; language: HelpLanguage } & DictionaryJob) | { loaded: number; buffer?: ArrayBuffer; error?: string };

const loads = new Map<number, { resolve: (buffer: ArrayBuffer) => void; reject: (error: Error) => void }>();
let loadSequence = 0;
const load = async <T>(path: string) => {
  const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    const id = ++loadSequence;
    loads.set(id, { resolve, reject });
    self.postMessage({ load: id, path });
  });
  return JSON.parse(new TextDecoder().decode(buffer)) as T;
};
/** Every job names the page's language, which never changes while the page is open. */
let engine: DictionaryEngine | undefined;

self.onmessage = ({ data }: MessageEvent<Incoming>) => {
  if ('loaded' in data) {
    const waiting = loads.get(data.loaded);
    loads.delete(data.loaded);
    if (data.buffer) waiting?.resolve(data.buffer); else waiting?.reject(new Error(data.error ?? 'Dictionary file unavailable'));
    return;
  }
  engine ??= createDictionaryEngine(load, data.language);
  const job = data.kind === 'search' ? engine.search(data.query, data.limit)
    : data.kind === 'lookup' ? engine.lookup(data.words)
    : data.kind === 'course' ? engine.course(data.words)
    : engine.examples(data.query, data.limit);
  job.then(
    result => self.postMessage({ id: data.id, result }),
    () => self.postMessage({ id: data.id, error: 'Dictionary unavailable. Please try again.' }),
  );
};
