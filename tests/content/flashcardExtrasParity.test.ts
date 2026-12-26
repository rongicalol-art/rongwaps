import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { buildExampleIndex } from '../../src/features/flashcards/content/exampleIndex';
import { normalizeMnemonic } from '../../src/features/character-memory-hooks/hookText';
import { wordMnemonicKey } from '../../src/features/character-memory-hooks/wordHook';
import { prepareVocabulary } from '../../src/utils/vocabulary/vocabularyMapping';
import { cleanVocabText } from '../../src/utils/vocabulary/vocabCleaner';
import { packItemsToMnemonicMap, resolveMnemonicFromMap, type GenericContentManifest, type MemoryHookPack } from '../../src/utils/packValidators';
import { flashcardExtrasKey, flashcardExtrasShard, isValidFlashcardExtrasRow, type FlashcardExtrasRow } from '../../src/utils/vocabulary/flashcardExtrasPack';
import type { CourseExampleRecord } from '../../src/types/models';

const read = <T>(file: string): T => JSON.parse(fs.readFileSync(path.resolve(file), 'utf8')) as T;
test('every generated lookup retains the complete live example ordering and memory hook in both scripts', () => {
  const manifests = ['vocabulary', 'course-examples', 'memory-hooks'].map((kind) => read<GenericContentManifest>(`public/data/${kind}/manifest.json`));
  const extrasManifest = read<GenericContentManifest & { sourceVersions: Record<string, string> }>('public/data/flashcard-extras/manifest.json');
  ['vocabulary', 'course-examples', 'memory-hooks'].forEach((kind, i) => assert.equal(extrasManifest.sourceVersions[kind], manifests[i].version, `Regenerate extras after ${kind} changes`));
  const vocab = prepareVocabulary(manifests[0].books!.flatMap((book) => read<{ items: unknown[] }>(`public${book.path}`).items));
  const records = manifests[1].books!.flatMap((book) => read<{ records: CourseExampleRecord[] }>(`public${book.path}`).records);
  const hooks = packItemsToMnemonicMap(manifests[2].books!.flatMap((book) => read<MemoryHookPack>(`public${book.path}`).items));
  const index = buildExampleIndex(records, vocab);
  const generated = new Map<string, FlashcardExtrasRow>();
  let largest = 0;
  for (const shard of extrasManifest.shards!) {
    largest = Math.max(largest, shard.bytes ?? 0);
    const pack = read<{ items: FlashcardExtrasRow[] }>(`public${shard.path}`);
    for (const row of pack.items) {
      assert.ok(isValidFlashcardExtrasRow(row));
      assert.equal(flashcardExtrasShard(row.key), shard.shard);
      assert.ok(!generated.has(row.key), 'duplicate lookup key');
      generated.set(row.key, row);
    }
  }
  for (const source of vocab) for (const front of new Set([source.front, cleanVocabText(source.traditional ?? ''), cleanVocabText(source.simplified ?? '')].filter(Boolean))) {
    const card = { ...source, front };
    const key = flashcardExtrasKey(card);
    const raw = resolveMnemonicFromMap(hooks, wordMnemonicKey(front));
    assert.deepEqual(generated.get(key), { key, examples: index.lookup(card), wordHook: raw ? normalizeMnemonic(raw) : null }, key);
  }
  for (const hookKey of hooks.keys()) {
    const front = hookKey.startsWith('word_') ? hookKey.slice(5) : Array.from(hookKey).length === 1 ? hookKey : null;
    if (!front) continue;
    const key = flashcardExtrasKey({ id: 'saved-word', front, bookId: 0, lessonId: 0, back: '' });
    const raw = resolveMnemonicFromMap(hooks, wordMnemonicKey(front));
    assert.deepEqual(generated.get(key), { key, examples: [], wordHook: raw ? normalizeMnemonic(raw) : null });
  }
  assert.equal(generated.size, extrasManifest.totalCount);
  const previousBytes = manifests.flatMap((manifest) => manifest.books ?? []).reduce((sum, book) => sum + (book.bytes ?? 0), 0);
  // The largest shard holds 的 alone (over 1,000 recorded examples); it loads only when that card is studied.
  assert.ok(largest < previousBytes / 3, 'even the largest single shard must be much smaller than the old whole-corpus bootstrap');
});

test('no card back repeats a sentence, and 盤 "plate of" skips the keyboard (鍵盤) sentences', () => {
  const extrasManifest = read<GenericContentManifest>('public/data/flashcard-extras/manifest.json');
  const rows = new Map<string, FlashcardExtrasRow>();
  for (const shard of extrasManifest.shards!) {
    for (const row of read<{ items: FlashcardExtrasRow[] }>(`public${shard.path}`).items) {
      const texts = row.examples.map((example) => example.chinese.replace(/\s+/g, ''));
      assert.equal(new Set(texts).size, texts.length, `${row.key} repeats a sentence`);
      rows.set(row.key, row);
    }
  }
  const plate = rows.get(JSON.stringify(['B1L11-3-06', '盤', '盤', '盘', 'M']));
  assert.ok(plate, 'the 盤 card has a lookup');
  assert.equal(plate.examples[0].chinese, '這幾盤菜都是我媽媽做的。');
  assert.ok(plate.examples.every((example) => !example.chinese.includes('鍵盤')));
  assert.ok(plate.examples.some((example) => example.chinese.includes('盤子')), '盤子 "plate" keeps the meaning, so it stays');
});

test('every card of a finished book has a sentence of its own right under its word', () => {
  // The owner's wish of 2026-12-26; Books 3 and 4 follow.
  const finished = [1, 2];
  const { shards } = read<GenericContentManifest>('public/data/flashcard-extras/manifest.json');
  const rows = new Map(shards!.flatMap((shard) => read<{ items: FlashcardExtrasRow[] }>(`public${shard.path}`).items).map((row) => [row.key, row]));
  const cards = prepareVocabulary(finished.flatMap((book) => read<{ items: unknown[] }>(`public/data/vocabulary/book-${book}.json`).items));
  assert.deepEqual(cards.filter((card) => rows.get(flashcardExtrasKey(card))?.examples[0]?.rank !== 1).map((card) => `${card.id} ${card.front}`), []);
});
