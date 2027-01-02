/**
 * Pure mapping and preparation of vocabulary rows into Flashcard models.
 */

import { debugLogger } from '../debug/debugLogger';
import type { DBVocabularyRow } from '../../types/database';
import type { Flashcard } from '../../data/flashcards';
import { cleanVocabText } from './vocabCleaner';
import { parseVocabularyId } from './vocabularyId';

export interface VocabularySourceRow extends Partial<Omit<DBVocabularyRow, 'examples'>> {
  examples?: unknown;
  book_id?: number;
  book?: number;
  lesson_id?: number;
  lesson?: number;
  part_id?: number;
  partId?: number;
  character?: string;
  hanzi?: string;
  word?: string;
  english?: string;
  definition?: string;
  pronunciation?: string;
  audio_url?: string;
  notes?: string;
  note?: string;
  pos?: string;
  simple?: string;
  authored?: Flashcard['authored'];
}

export function parseExamples(value: unknown): Flashcard['examples'] {
  if (typeof value === 'string') {
    const text = value.trim();
    if (!text) return [];
    const plain = [{ chinese: value, pinyin: '', english: '' }];
    // Packs mix serialized arrays with plain sentences; only "[…" needs parsing.
    if (!text.startsWith('[')) return plain;
    try {
      const parsed: unknown = JSON.parse(text);
      return parseExamples(parsed);
    } catch (error) {
      // Intentional fallback: starts with "[" but is not a valid JSON array
      debugLogger.warn('App', 'Vocabulary example unparseable as JSON; treated as plain text', error);
      return plain;
    }
  }
  if (!Array.isArray(value)) return [];
  return value.flatMap((example) => {
    if (typeof example !== 'object' || example === null) return [];
    const record = example as Record<string, unknown>;
    const chinese = typeof record.chinese === 'string' ? record.chinese : '';
    if (!chinese) return [];
    return [{
      chinese,
      pinyin: typeof record.pinyin === 'string' ? record.pinyin : '',
      english: typeof record.english === 'string' ? record.english : '',
      ...(record.audio && typeof record.audio === 'object' ? { audio: record.audio as NonNullable<Flashcard['examples']>[number]['audio'] } : {}),
    }];
  });
}

export function mapVocabularyRows(items: readonly unknown[]): Flashcard[] {
  return items.map((rawItem) => {
    const item = rawItem as VocabularySourceRow;
    const rawId = item.id?.toString() || '';
    const location = parseVocabularyId(rawId);

    return {
      id: rawId || Math.random().toString(),
      bookId: location?.bookId || item.book_id || item.book || 0,
      lessonId: location?.lessonId ?? item.lesson_id ?? item.lesson ?? 0,
      partId: location?.partId || item.part_id || item.partId || 1,
      front: cleanVocabText(item.traditional || item.simplified || item.character || item.hanzi || item.word || ''),
      back: (item.meaning || item.english || item.definition || '').trim(),
      simple: item.simple?.trim() || undefined,
      ...(item.authored ? { authored: { back: item.authored.back.trim(), simple: item.authored.simple?.trim() || undefined } } : {}),
      traditional: item.traditional?.trim() || undefined,
      simplified: item.simplified?.trim() || undefined,
      pinyin: (item.pinyin || item.pronunciation || '').trim(),
      pos: (item.pos || '').trim(),
      audio: item.audio !== undefined
        ? (item.audio || '')
        : (item.audio_url || (rawId ? `modernchinese-${rawId}.mp3` : '')),
      notes: item.notes || item.note || '',
      examples: parseExamples(item.examples),
    };
  });
}

/** Map + optional lesson filter + canonical id sort. */
export function prepareVocabulary(items: readonly unknown[], lessonId?: number): Flashcard[] {
  const mapped = mapVocabularyRows(items);
  const filtered = lessonId ? mapped.filter((card) => card.lessonId === lessonId) : mapped;
  return filtered.sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true, sensitivity: 'base' }));
}
