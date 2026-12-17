/**
 * Publish fixed vocabulary word recordings (`vocabulary-fixed/v1/`) and apply updated
 * references to `public/data/vocabulary/book-{1..4}.json` and `manifest.json`.
 *
 * Usage:
 *   node --import tsx scripts/audio/publishVocabularyWordFixes.ts [--upload] [--apply]
 */
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';

export interface WordFixRecording {
  id: string;
  word: string;
  pinyin: string;
  reason: string;
  source: string;
  startSec?: number;
  endSec?: number;
  audio: string;
  sha256?: string;
  bytes?: number;
  durationSec?: number;
}

export interface WordFixesManifest {
  schemaVersion: number;
  recordings: WordFixRecording[];
}

interface VocabularyRow {
  id: string;
  traditional?: string;
  simplified?: string;
  pinyin?: string;
  audio?: string;
}

interface VocabularyPack {
  bookId: number;
  count: number;
  items: VocabularyRow[];
}

interface VocabularyManifest {
  version: string;
  generatedAt: string;
  totalCount: number;
  books: Array<{ bookId: number; count: number; path: string; sha256: string; bytes: number }>;
}

const STAGING_DIR = 'output/audio/vocabulary-fixed-v1';
const RECEIPT_PATH = 'content/audio/vocabulary_word_fixes.json';
const FIXED_AUDIO_RE = /^vocabulary-fixed\/v1\/(B[1-4]L\d{2}-\d-\d{2})-([a-f0-9]{12})\.mp3$/;

const sha256 = (body: Buffer | string) => createHash('sha256').update(body).digest('hex');
const md5 = (body: Buffer | string) => createHash('md5').update(body).digest('hex');

export function validateWordFixEntry(entry: WordFixRecording): void {
  if (!/^B[1-4]L\d{2}-\d-\d{2}$/.test(entry.id) || !entry.word || !entry.pinyin || !entry.reason || !entry.source) {
    throw new Error(`Incomplete word-fix entry: ${entry.id}`);
  }
  if (entry.audio === '') return;
  const match = FIXED_AUDIO_RE.exec(entry.audio);
  if (!match || match[1] !== entry.id || !entry.sha256 || !/^[a-f0-9]{64}$/.test(entry.sha256)
    || match[2] !== entry.sha256.slice(0, 12) || !Number.isFinite(entry.bytes) || (entry.bytes ?? 0) <= 0
    || !Number.isFinite(entry.durationSec) || (entry.durationSec ?? 0) <= 0) {
    throw new Error(`Invalid fixed recording metadata: ${entry.id}`);
  }
}

async function main(): Promise<void> {
  const upload = process.argv.includes('--upload');
  const apply = process.argv.includes('--apply');
  const receipt = JSON.parse(await readFile(RECEIPT_PATH, 'utf8')) as WordFixesManifest;
  if (receipt.schemaVersion !== 1 || !Array.isArray(receipt.recordings) || receipt.recordings.length === 0) {
    throw new Error('Invalid vocabulary_word_fixes.json header.');
  }

  receipt.recordings.forEach(validateWordFixEntry);
  const byId = new Map(receipt.recordings.map((entry) => [entry.id, entry]));
  if (byId.size !== receipt.recordings.length) throw new Error('Duplicate IDs in vocabulary_word_fixes.json.');

  const manifestPath = 'public/data/vocabulary/manifest.json';
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8')) as VocabularyManifest;
  const outputs: Array<{ path: string; json: string }> = [];
  const matched = new Set<string>();

  for (const book of manifest.books) {
    const filePath = `public${book.path}`;
    const raw = await readFile(filePath, 'utf8');
    if (sha256(raw) !== book.sha256) throw new Error(`Pack hash mismatch before apply: ${book.path}`);
    const pack = JSON.parse(raw) as VocabularyPack;
    for (const item of pack.items) {
      const fix = byId.get(item.id);
      if (!fix) continue;
      if ((item.traditional || item.simplified) !== fix.word || item.pinyin !== fix.pinyin) {
        throw new Error(`Card identity mismatch for ${item.id}: expected ${fix.word} (${fix.pinyin})`);
      }
      item.audio = fix.audio;
      matched.add(fix.id);
    }
    const json = JSON.stringify(pack);
    outputs.push({ path: filePath, json });
    book.sha256 = sha256(json);
    book.bytes = Buffer.byteLength(json);
  }
  if (matched.size !== receipt.recordings.length) throw new Error('Some word-fix IDs were not found in vocabulary packs.');
  manifest.version = sha256(manifest.books.map((book) => book.sha256).join('')).slice(0, 16);
  manifest.generatedAt = new Date().toISOString();

  const endpoint = process.env.R2_ENDPOINT || (process.env.R2_ACCOUNT_ID ? `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com` : '');
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  if ((upload || apply) && (!endpoint || !accessKeyId || !secretAccessKey)) {
    throw new Error('R2 configuration unavailable.');
  }
  const client = upload || apply
    ? new S3Client({ region: 'auto', endpoint, credentials: { accessKeyId: accessKeyId!, secretAccessKey: secretAccessKey! } })
    : null;
  const bucket = process.env.R2_BUCKET_NAME || 'rongwaps-audio';

  const clipEntries = receipt.recordings.filter((entry) => entry.audio !== '');
  for (const entry of clipEntries) {
    const localPath = path.join(STAGING_DIR, path.basename(entry.audio));
    const body = await readFile(localPath);
    if (sha256(body) !== entry.sha256 || body.length !== entry.bytes) {
      throw new Error(`Local fixed clip mismatch: ${entry.id}`);
    }
    if (client) {
      const requestOptions = { abortSignal: AbortSignal.timeout(30_000) };
      let object = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: entry.audio }), requestOptions)
        .catch((error: unknown) => {
          if ((error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode !== 404) throw error;
          return undefined;
        });
      if (!object && upload) {
        await client.send(new PutObjectCommand({
          Bucket: bucket,
          Key: entry.audio,
          Body: body,
          ContentType: 'audio/mpeg',
          CacheControl: 'public, max-age=31536000, immutable',
          Metadata: { sha256: entry.sha256!, source: entry.source },
          IfNoneMatch: '*',
        }), requestOptions);
        object = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: entry.audio }), requestOptions);
      }
      if (object?.ContentLength !== body.length || object.Metadata?.sha256 !== entry.sha256
        || object.ETag?.replaceAll('"', '') !== md5(body)) {
        throw new Error(`Unverified R2 fixed object: ${entry.id}`);
      }
    }
  }
  client?.destroy();

  if (apply) {
    for (const output of outputs) await writeFile(output.path, output.json);
    await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  }
  console.log(`${apply ? 'Published' : 'Validated'} ${clipEntries.length} fixed clip(s) and ${receipt.recordings.length - clipEntries.length} cleared fallback(s).`);
}

if (process.argv[1]?.endsWith('/publishVocabularyWordFixes.ts')) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : 'Word-fix publication failed');
    process.exitCode = 1;
  });
}
