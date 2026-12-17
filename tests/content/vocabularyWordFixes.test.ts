import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { validateWordFixEntry, type WordFixesManifest } from '../../scripts/audio/publishVocabularyWordFixes';

const RETIRED_BROKEN_AUDIO = new Set([
  'vocabulary-trimmed/v1/B1L11-3-07-9aa16580739a.mp3',
  'vocabulary-trimmed/v1/B2L04-2-23-0365447891ee.mp3',
  'vocabulary-trimmed/v1/B2L07-1-37-187d6aaf8c0b.mp3',
  'vocabulary-trimmed/v1/B2L10-2-06-8ca22f686382.mp3',
  'vocabulary-trimmed/v1/B2L10-2-15-fc1696a529e8.mp3',
  'vocabulary-trimmed/v1/B2L10-2-16-fc1696a529e8.mp3',
  'vocabulary-trimmed/v1/B2L10-2-19-80fc906a8c6b.mp3',
  'vocabulary-trimmed/v1/B2L10-2-20-80fc906a8c6b.mp3',
  'vocabulary-trimmed/v1/B2L10-2-21-80fc906a8c6b.mp3',
  'vocabulary-trimmed/v1/B2L10-2-22-80fc906a8c6b.mp3',
  'vocabulary-trimmed/v1/B2L10-2-23-80fc906a8c6b.mp3',
  'vocabulary-trimmed/v1/B2L10-2-24-80fc906a8c6b.mp3',
  'vocabulary-trimmed/v1/B2L10-2-25-80fc906a8c6b.mp3',
  'vocabulary-trimmed/v1/B2L13-1-12-396c86822257.mp3',
  'vocabulary-trimmed/v1/B4L02-2-08-0deaf092ba7e.mp3',
  'vocabulary-trimmed/v1/B4L09-1-26-092774e1b77e.mp3',
  'vocabulary-trimmed/v1/B4L09-1-45-542b0eeb7d14.mp3',
  'vocabulary-trimmed/v1/B4L14-1-51-dcd88c1028f1.mp3',
]);

test('vocabulary word fixes are receipted, applied to packs, and retire broken audio', async () => {
  const manifest = JSON.parse(await readFile('content/audio/vocabulary_word_fixes.json', 'utf8')) as WordFixesManifest;
  assert.equal(manifest.schemaVersion, 1);
  assert.ok(manifest.recordings.length > 0);
  manifest.recordings.forEach(validateWordFixEntry);

  const byId = new Map(manifest.recordings.map((entry) => [entry.id, entry]));
  assert.equal(byId.size, manifest.recordings.length, 'Duplicate IDs in vocabulary_word_fixes.json');

  const seen = new Set<string>();
  for (const book of [1, 2, 3, 4]) {
    const pack = JSON.parse(await readFile(`public/data/vocabulary/book-${book}.json`, 'utf8')) as {
      items: Array<{ id: string; traditional?: string; simplified?: string; pinyin?: string; audio?: string }>;
    };
    for (const row of pack.items) {
      assert.ok(!RETIRED_BROKEN_AUDIO.has(row.audio ?? ''), `${row.id} still uses retired broken audio ${row.audio}`);
      const fix = byId.get(row.id);
      if (!fix) {
        assert.ok(!row.audio?.startsWith('vocabulary-fixed/'), `${row.id} uses unreceipted fixed audio ${row.audio}`);
        continue;
      }
      seen.add(row.id);
      assert.equal(row.traditional || row.simplified, fix.word, `${row.id} word mismatch`);
      assert.equal(row.pinyin, fix.pinyin, `${row.id} pinyin mismatch`);
      assert.equal(row.audio, fix.audio, `${row.id} audio mismatch`);
    }
  }
  assert.equal(seen.size, manifest.recordings.length);
});
