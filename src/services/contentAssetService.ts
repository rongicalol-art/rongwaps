import type { CharacterJson } from 'hanzi-writer';
import { lookupCharacterStrokes } from './contentPacks';

const jsonCache = new Map<string, unknown>();
const jsonRequests = new Map<string, Promise<unknown>>();
const hanziRequests = new Map<string, Promise<CharacterJson>>();

const HANZI_CDN_SOURCES = [
  'https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0.1',
  'https://unpkg.com/hanzi-writer-data@2.0.1',
  'https://raw.githubusercontent.com/chanind/hanzi-writer-data/master/data',
] as const;

const SOURCE_TIMEOUT_MS = 8_000;

export async function loadJsonAsset<T>(url: string): Promise<T> {
  const cached = jsonCache.get(url);
  if (cached !== undefined) return cached as T;

  const pending = jsonRequests.get(url);
  if (pending) return pending as Promise<T>;

  // A source that never answers must not leave a blank square: give up and try the next one.
  const request = fetch(url, { signal: AbortSignal.timeout(SOURCE_TIMEOUT_MS) }).then(async (response) => {
    if (!response.ok) {
      throw new Error(`Asset request failed (${response.status})`);
    }

    const data = await response.json() as T;
    jsonCache.set(url, data);
    return data;
  });

  jsonRequests.set(url, request);
  try {
    return await request;
  } finally {
    jsonRequests.delete(url);
  }
}

export function loadHanziCharacterData(character: string): Promise<CharacterJson> {
  const existing = hanziRequests.get(character);
  if (existing) return existing;

  const request = (async () => {
    // Our own pack first: every course character, with the forms and stroke order taught in Taiwan.
    const own = await lookupCharacterStrokes(character);
    if (own) return own;

    // Open CDNs (mainland forms) for rare dictionary characters, and when our pack cannot be reached.
    const encodedCharacter = encodeURIComponent(character);
    let lastError: unknown;

    for (const source of HANZI_CDN_SOURCES) {
      try {
        return await loadJsonAsset<CharacterJson>(`${source}/${encodedCharacter}.json`);
      } catch (error) {
        lastError = error;
      }
    }

    throw lastError instanceof Error
      ? lastError
      : new Error(`Stroke data is unavailable for ${character}`);
  })();

  hanziRequests.set(character, request);
  request.finally(() => hanziRequests.delete(character)).catch(() => {});
  return request;
}

