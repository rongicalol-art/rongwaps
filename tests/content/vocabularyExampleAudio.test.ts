import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

type SentenceAudio = {
  voice: 'book' | 'studio';
  file: string;
  start: number;
  end: number;
  cache?: boolean;
};

type SourceExample = { chinese: string };
type AudioEntry = {
  bookId: number;
  lessonId: number;
  sourceCardId: string;
  traditional: string;
  audio?: SentenceAudio | null;
  issue?: string;
  /** Absent in the Introduction, whose words the book never recorded. */
  alignment?: {
    score: number;
    alignedSyllables: number;
    syllableCount: number;
    track: string;
    trackSha256: string;
    driveFileId: string;
    locatedBy?: 'asr';
    /** Borrowed: cut from a dialogue or text, or the sentence recorded for another word of the lesson. */
    source?: 'dialogue' | 'card';
  };
};

const json = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;
const hanOnly = (sentence: string) => [...sentence.replaceAll('臺', '台')].filter((char) => /\p{Script=Han}/u.test(char)).join('');
/** A card's second and third sentence sit under `<card id>-E02` and `-E03`. */
const cardOf = (sourceId: string) => sourceId.replace(/-E0[23]$/, '');

test('Books 1, 2 and 3 have complete example coverage and only verified recorded ranges', () => {
  const audioManifest = json<{
    examples: Record<string, AudioEntry>;
    tracks: Record<string, { sha256: string; durationSec: number }>;
  }>(
    'content/audio/vocabulary_example_audio.json',
  );
  const book1Manifest = json<{ files: Array<{ file: string; sha256: string; durationSec: number }> }>(
    'content/audio/audio_manifest_book1.json',
  );
  const book2Index = json<Record<'vocabularyTracks' | 'dialogueTracks' | 'readingTracks', Array<{ file: string; id: string }>>>(
    'content/audio/audio_index_book2.json',
  );
  const book3Index = json<Record<'vocabularyTracks' | 'dialogueTracks', Array<{ file: string; id: string }>>>(
    'content/audio/audio_index_book3.json',
  );
  const book1Tracks = new Map(book1Manifest.files.map((track) => [track.file, track]));
  // A word the vocabulary page gives no sentence borrows one, often from its lesson's dialogue or text.
  const book2Tracks = new Map([...book2Index.vocabularyTracks, ...book2Index.dialogueTracks, ...book2Index.readingTracks]
    .map((track) => [track.file, track]));
  const book3Tracks = new Map([...book3Index.vocabularyTracks, ...book3Index.dialogueTracks].map((track) => [track.file, track]));
  const entriesBySentence = new Map<string, AudioEntry[]>();
  for (const entry of Object.values(audioManifest.examples)) {
    const key = `${entry.sourceCardId}:${hanOnly(entry.traditional)}`;
    entriesBySentence.set(key, [...(entriesBySentence.get(key) ?? []), entry]);
  }
  let expectedCount = 0;

  for (const bookId of [1, 2, 3]) {
    const source = json<Record<string, SourceExample>>(`content/vocabulary/book-${bookId}-examples.json`);
    const pack = json<{ items: Array<{ id: string; examples: string | null }> }>(
      `public/data/vocabulary/book-${bookId}.json`,
    );
    const packedItems = new Map(pack.items.map((item) => [item.id, item]));
    expectedCount += Object.keys(source).length;

    for (const [sourceId, sourceExample] of Object.entries(source)) {
      const sourceCardId = cardOf(sourceId);
      const sentenceKey = `${sourceCardId}:${hanOnly(sourceExample.chinese)}`;
      const matches = entriesBySentence.get(sentenceKey) ?? [];
      assert.equal(matches.length, 1, `expected one audio range for ${sourceCardId}`);
      const entry = matches[0];
      assert.equal(entry.bookId, bookId, `${sourceCardId} book provenance`);
      if (entry.alignment) assert.equal(audioManifest.tracks[entry.alignment.track]?.sha256, entry.alignment.trackSha256, `${sourceCardId} track hash provenance`);
      else assert.match(entry.issue ?? '', /^written for this card/, `${sourceCardId} has no track`);

      if (entry.audio) {
        assert.ok(entry.alignment, `${sourceCardId} recording has its track`);
        assert.equal(entry.audio.voice, 'book', `${sourceCardId} recording source`);
        assert.ok(Number.isFinite(entry.audio.start) && entry.audio.start >= 0, `${sourceCardId} start`);
        assert.ok(Number.isFinite(entry.audio.end) && entry.audio.end > entry.audio.start, `${sourceCardId} end`);
        // A clip the aligner missed but a transcript search found (vocabulary_example_located.json) has no aligner score.
        if (entry.alignment.locatedBy !== 'asr') {
          assert.ok(entry.alignment.score >= 0.64, `${sourceCardId} alignment confidence`);
          assert.equal(entry.alignment.alignedSyllables, entry.alignment.syllableCount, `${sourceCardId} aligned syllables`);
        }
        assert.ok(
          entry.audio.end <= audioManifest.tracks[entry.alignment.track].durationSec,
          `${sourceCardId} range is within its source track`,
        );

        if (bookId === 1) {
          const track = book1Tracks.get(entry.alignment.track);
          assert.ok(track, `${sourceCardId} Book 1 track exists`);
          assert.equal(track.sha256, entry.alignment.trackSha256, `${sourceCardId} Book 1 track hash`);
          assert.equal(entry.audio.file, entry.alignment.track, `${sourceCardId} Book 1 playback path`);
          assert.ok(entry.audio.end <= track.durationSec, `${sourceCardId} Book 1 range is within track`);
          assert.equal(entry.audio.cache, undefined, `${sourceCardId} Book 1 cache policy`);
        } else {
          const track = (bookId === 2 ? book2Tracks : book3Tracks).get(entry.alignment.track);
          assert.ok(track, `${sourceCardId} Book ${bookId} track exists`);
          assert.equal(entry.alignment.driveFileId, track.id, `${sourceCardId} Book ${bookId} provenance`);
          assert.equal(entry.audio.file, entry.alignment.track, `${sourceCardId} Book ${bookId} playback path`);
          assert.equal(entry.audio.cache, undefined, `${sourceCardId} Book ${bookId} cache policy`);
        }
      } else {
        assert.ok(entry.issue, `${sourceCardId} rejected range is documented for speech fallback`);
      }

      const packed = packedItems.get(sourceCardId);
      assert.ok(packed, `${sourceCardId} appears in Book ${bookId} vocabulary pack`);
      const packedExamples = typeof packed.examples === 'string' ? JSON.parse(packed.examples) as Array<{ chinese: string; audio?: SentenceAudio }> : [];
      const authored = Object.keys(source).filter((id) => cardOf(id) === sourceCardId);
      assert.equal(packedExamples.length, authored.length, `${sourceCardId} has its authored sentences and no more`);
      const packedExample = packedExamples[sourceId === sourceCardId ? 0 : Number(sourceId.slice(-1)) - 1];
      assert.equal(packedExample.chinese, sourceExample.chinese, `${sourceId} is packed in order`);
      if (!entry.audio && (bookId <= 2 || (bookId === 3 && entry.lessonId <= 5))) {
        // The book's own recording first; Books 1–2 and Book 3 L1–5 fall back to our studio recording only without one.
        assert.notEqual(packedExample.audio?.voice, 'book', `${sourceId} has no book clip to pack`);
      } else {
        assert.deepEqual(packedExample.audio, entry.audio || undefined, `${sourceId} packed audio matches source manifest`);
      }
    }
  }

  const book1Source = json<Record<string, SourceExample>>('content/vocabulary/book-1-examples.json');
  const primaryBook1Keys = new Set(Object.entries(book1Source).map(([sourceId, example]) => (
    `${cardOf(sourceId)}:${hanOnly(example.chinese)}`
  )));
  const coursePack = json<{
    records: Array<{ id: string; sourceCardId: string; traditional: string; audio?: SentenceAudio }>;
  }>('public/data/course-examples/book-1.json');
  const courseVocabularyExamples = coursePack.records.filter((record) => /-E\d{2}$/.test(record.id));
  const extraCourseExamples = courseVocabularyExamples.filter((record) => (
    !primaryBook1Keys.has(`${record.sourceCardId}:${hanOnly(record.traditional)}`)
  ));
  assert.equal(courseVocabularyExamples.length, 189, 'Book 1 vocabulary-page course examples');
  // A page example that is not one of its card's own sentences (often because it lacks the word: 白色 on the page has 我喜歡白的).
  assert.equal(extraCourseExamples.length, 15, 'additional Book 1 vocabulary-page examples');

  for (const record of courseVocabularyExamples) {
    const key = `${record.sourceCardId}:${hanOnly(record.traditional)}`;
    const matches = entriesBySentence.get(key) ?? [];
    assert.equal(matches.length, 1, `${record.id} has one manifest result`);
    if (matches[0].audio) {
      assert.deepEqual(record.audio, matches[0].audio, `${record.id} course-pack audio`);
    } else {
      // No book clip: our studio recording when there is one, else browser speech.
      assert.ok(matches[0].issue, `${record.id} fallback is documented`);
      assert.ok(!record.audio || record.audio.voice === 'studio', `${record.id} course-pack fallback`);
    }
  }

  assert.equal(expectedCount, 2957, 'authored vocabulary sentences, second and third ones included');
  assert.equal(
    Object.keys(audioManifest.examples).length,
    expectedCount + extraCourseExamples.length,
    'audio manifest has no extras or gaps',
  );
});
