# 🔌 Server API Specification

## Reports

`POST /api/reports` requires a verified session and accepts `{ target, reason, place, message?, messageId?, name?, photo? }`
(reason `spam|rude|unsafe|other`, place `profile|chat|party`; message at most 300 characters, name 30; a photo
is kept without its query string). It saves through `public.submit_report` as the learner (20 a day; the limit
returns 429 with its message) and, for `unsafe`, emails the owner at once through Resend with the report ID as the
idempotency key. A failed email never fails a saved report. Errors: 400 invalid, 429 limit, 503 otherwise.

## Cloud voice

`POST /api/speech` requires a verified session and accepts `{ text, voice?, reading? }`: Chinese text of at most
80 characters (it must contain a character; letters, digits and punctuation may come with it), `voice` `female`
(default, `zh-TW-HsiaoChenNeural`) or `male` (`zh-TW-YunJheNeural`), and an optional `reading` in Bopomofo, one
space-separated syllable per character, allowed only when the text is characters alone. It answers `audio/mpeg`
(24 kHz, 48 kbps mono) with `X-Speech-Source: stored | new`.

Each text is made once by Azure Speech (`AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION`) and kept under
`speech/v1/<voice>-<hash of text and reading>.mp3` (`shared/speechKey.ts`) in the `SPEECH_AUDIO` bucket binding;
later requests are served from there. Without the binding the audio is made on every request. A reading is sent
as `<phoneme alphabet="sapi">`, so the voice says the reading the card shows instead of choosing one. Limits: 40
requests per learner per minute, and the daily limits below. Errors: 400 nothing to speak, 401/403 session, 429
limit, 503 the voice is not set up, a daily limit is reached, the counter gave no answer or the monthly allowance
is used up, 502 any other failure. Nothing is stored on a failure.

Daily limits (UTC day; `20261201120000_speech_allowance.sql`): before asking Azure, the server calls
`take_speech_allowance(p_characters)` as the learner. It checks and counts in one database step, so requests sent
together can't share a count: 200 new clips and 5,000 characters a learner, 16,000 characters for the whole app (changed without
a release: `docs/RELEASING.md`). Characters are Azure's: a Chinese character is two,
and reading markup counts (`billedCharacters`). Stored clips are never counted. A clip that then fails stays
counted. If the counter gives no answer within 3 seconds, or its migration isn't applied, no new clip is made and
the app uses the device's voice.

The app (`src/services/audio/cloudSpeech.ts`) asks only for Chinese text without a recording, keeps what it
played in the device's audio cache under the same name, and stops asking for five minutes after a 503, 429 or 404.

## Study reminders

Evening Web Push reminders (`server/reminders/`). The learner's app writes the plan, because only it knows the due
words, the streak and the time zone (`src/utils/srs/reminderPlan.ts`); the server keeps it and sends each message on
time. Off until the Worker secret `VAPID_PRIVATE_KEY` is set (`npm run reminders:keys -- staging|production`).

- `GET /api/reminders/key` answers `{ publicKey }`, the key browsers subscribe with (`no-cache`, so a new key reaches
  browsers at once; 503 without the secret).
- `POST /api/reminders` requires a verified session and accepts `{ device?, plan, hour?, writtenAt?, endpoint? }`.
  `device` is the browser's `PushSubscription.toJSON()`; only Apple, Google (FCM), Mozilla and Windows push addresses
  with a real P-256 key are accepted. `plan` is at most 7 `{ at, title, body }` (`at` a number; title 80 characters,
  body 160); messages in the past, more than 8 days ahead or less than 20 hours after the one before are dropped.
  `hour` (0-23) is the evening hour the plan was written for, `writtenAt` when the app wrote it (ms, default now),
  `endpoint` the sending browser's own device if it has one. With `device` the browser starts reminding the learner
  and its `hour` becomes theirs. Without, the plan replaces the learner's unless it is older than the stored one, or
  it comes from an app without reminders and was written for another hour. Answers `{ ok, devices, saved, hour? }`:
  `hour` is the learner's when the plan was refused for being written for another, so that app writes it again.
- `POST /api/reminders/remove` requires a verified session and accepts `{ endpoint }` (that browser, whichever account
  it reminds: only that browser knows its address) or `{}` (every device of the learner). Anything else is a 400,
  never read as "everything". Not `DELETE`: a DELETE request's body doesn't always reach the server.

The store is one Durable Object, `ReminderStore` (binding `REMINDERS`), that wakes itself with an alarm: at most 40
messages a run, only the latest due message per learner and none more than 3 hours late, each encrypted for its
device (RFC 8291) and signed (RFC 8292, subject `https://ronsmandarin.com`), 4-hour TTL. The devices are read again
right before sending, so one turned off meanwhile gets nothing. A push service that fails for a moment gets one more
try 10 minutes later; a device it answers 404/410 for (or whose key can't be used) is removed. A learner whose apps
sent no plan for 30 days is forgotten; at most 5 devices a learner. Request bodies stop at 16 KB as they stream in.
Limits: 20 requests per learner per minute. Errors: 400 invalid, 401/403 session, 429 limit, 503 not set up.

## Feedback

`POST /api/feedback` requires a verified school-beta session and accepts
`{ id: UUID-v4, message: string, path: string }`. Messages are trimmed and limited
to 2,000 characters; paths exclude query strings and fragments. The server adds a
bounded browser user agent and the deployed commit. `public.submit_feedback` saves into the non-API
`private.feedback` inbox, bound to the authenticated account. No client role can
read the inbox. Account deletion cascades to its feedback.

Repeated ids with identical messages and paths succeed without another row;
changed payloads for an existing id fail. Limits: three requests per user per
minute on the server and five new submissions per account per hour in Postgres.
Invalid payloads return 400, unauthenticated/unauthorized sessions 401/403,
throttling 429, and unavailable storage 503. A 200 confirms storage, independently
of email delivery. All responses from the handler use `private, no-store`.

When `RESEND_API_KEY`, `FEEDBACK_EMAIL_FROM` and `FEEDBACK_EMAIL_TO` are configured
on the server, it attempts a Resend notification after saving, with a five-second
timeout and submission-id idempotency key. Failed/unconfigured notifications log
only the submission id. A user retry attempts notification again; there is no
background email retry worker. Messages remain available in the database.

The backend is a Cloudflare Worker (`server/worker.ts`; all routes in `server/app.ts`). Cloudflare serves the public files of the built site itself; the Worker serves the protected lesson content, this API and addresses that are not files. Static audio assets stream directly from the CDN edge / bucket storage (`VITE_AUDIO_BASE_URL`), bypassing the application server. Card audio may also be a complete HTTPS URL, including a temporary signed link. Playback does not require CDN CORS headers; background offline caching is best-effort and does. In development (`server/index.ts`) Vite serves the app and the content packs and the same API code answers `/api`; in production the Worker falls back to `index.html` for app routes.

There is no runtime Jev grading endpoint. `POST /api/jev/grade-answer` returns 404 without authenticating or calling a provider. Jev content-review scripts remain development tooling.

Protected lesson-content requests require a school-beta session. A token signed with the project's asymmetric keys is verified locally against the cached signing keys (`shared/accessToken.ts`); when it carries the `school_beta` claim stamped by the database's sign-in hook, no Supabase call is made, and a forged, expired or foreign token is refused with 401 at once. Other tokens (issued before the hook stamped claims, legacy shared-secret tokens, or during a signing-key outage) are checked as before: a valid Supabase user and `has_beta_access() = true`, asked with the learner's own token. Unauthorized school-beta accounts receive 403; an access-verification outage returns 503. The database owns the student/owner rule; Express does not duplicate it or trust editable user metadata.

## Study together bootstrap

`GET /api/games/config` returns the configured public game-server origin (`GAMES_SERVER_URL`) or `null`. It is not cached and contains no credentials.

The games Worker verifies Supabase access tokens itself (JWKS), so the app server has no other game endpoint. The Worker provides authenticated `POST /rooms/:code/leave` in addition to room creation/join and socket tickets. See [RELEASING.md → Study together](RELEASING.md#study-together-presence-globallessonparty-chat-quiz-races) for the Lobby, race rooms, limits and verification.

## 🚦 Rate limits

Cold or unverified requests are limited per client IP; verified tokens bypass that shared-IP counter. Authenticated requests also have a separate per-user quota. Exceeding a limit
returns `429` with `{ "error": "Too many requests. Try again later." }` and `Retry-After`. Limits are
Cloudflare rate limiting bindings (`server/wrangler.jsonc`), counted per Cloudflare location.

| Request | Limiter | Window | Limit |
| --- | --- | --- | --- |
| Protected lesson content | cold-token `apiLimiter` + authenticated user limiter | 1 min | 300/IP for cold/unverified tokens, 1,200/user |
| Study reminders (`POST /api/reminders`, `/api/reminders/remove`) | `REMINDER_LIMIT` | 1 min | 20/user |

---

## 🎴 Endpoints

### Health check

- **Method**: `GET`
- **Path**: `/healthz`
- **Response**: `200 OK`, `Cache-Control: no-store`, with `{ "ok": true, "commit": "<deployed git SHA or null>", "env": "production" | "staging" | "development" }`. Release checks wait for `commit` to match the release.

### Protected lesson content

Production serves built packs and page scans from `/data/**`. `GET` and `HEAD` requests require a valid
Supabase bearer token and beta access. Missing or invalid sessions return `401`; accounts without beta
access return `403`; verification outages return `503`. Responses use `Cache-Control: private, no-store`.

The client reuses course recordings for dictionary/custom cards only when the exact word (or its stored simplified/traditional alias) and tone-bearing pinyin match. Unverified readings do not automatically fall back to browser speech. Textbook fallback and reader/sentence behavior retain their existing policy.

Recording playback checks the existing persistent audio cache before streaming a cache miss directly from the CDN. Card sessions preload the next two cards during idle time. Mixed quizzes decode the current and next question, including eligible character clips. Party rounds also download up to five questions ahead, stopping further lookahead after 2 MiB of compressed recordings. Players report readiness after the initial buffer is downloaded and the first question is prepared. Retained recording object URLs are capped at 48 entries and 8 MiB; the existing persistent recording cache retains its 150 MiB limit. CacheStorage and IndexedDB availability, browser eviction, and CDN CORS determine offline availability.

Vocabulary packs reference verified, hash-named copies under `vocabulary-trimmed/v1/` where leading silence was safely reduced. These copies retain 80–160 ms before detected sound and preserve decoded speech without MP3 re-encoding; `content/audio/vocabulary_trim.json` records source hashes and measured cut points. Already-short clips keep their original reference. Character sounds, supplements, and reader timing are unchanged; explicit legacy URLs still identify the preserved originals. Pipeline commands are in [RELEASING.md](RELEASING.md#vocabulary-leading-silence-pipeline).

## 🔧 Configuration

| Variable | Purpose |
| --- | --- |
| `PORT` | Listen port (default `3000`). |
| `NODE_ENV` | `production` serves `dist/`; anything else mounts the Vite dev middleware. |
| `SENTRY_DSN` | Optional server-side error reporting DSN. When unset the server uses the browser's public `VITE_SENTRY_DSN` (same project); reporting is off only when both are unset, outside production, or on staging (`APP_ENV=staging`). |

Supabase credentials are read by the server-owned client in `server/supabase.ts`; the server never
imports browser application code.

Recorded clips remain the primary audio source. Chinese text without an eligible recording is said by the cloud voice (above); when that is unavailable (signed out, offline, text over 80 characters, allowance used up) the browser's `speechSynthesis` reads it: `zh-TW` for traditional characters and `zh-CN` for simplified characters. English always uses the browser's voice.
Dictionary cards keep the no-guess rule: a character plays its syllable recording, a longer word is said by the cloud voice with the card's pinyin sent as its reading, and a word whose pinyin does not give one syllable per character (erhua, letters) stays silent. They never use the browser's voice.


## Audio lifecycle and operational limits

```mermaid
flowchart TD
  A[Word / character / reader action] --> B{Recording exists?}
  B -->|yes| C[Memory object URL or persistent recording cache]
  C -->|miss| D[Stream directly from audio CDN]
  D -->|completed playback| E[Best-effort offline download]
  B -->|no, text fallback allowed| G[Cloud voice: device cache, then POST /api/speech]
  G -->|unavailable| F[Browser speech synthesis]
  B -->|dictionary word with a reading| K[Cloud voice with the reading spelled out]
  K -->|unavailable| J
  B -->|dictionary word, reading not spellable| J[Report unavailable; no guessed reading]
```

- Recorded downloads deduplicate at the shared transport. Each caller owns its cancellation; only the last canceled subscriber aborts the HTTP request. A fresh request can start immediately without inheriting a canceled promise. Lookahead remains sequential to keep foreground streaming responsive. Skipping quiz preparation cancels that preparation queue immediately.
- Downloads bypass potentially non-CORS media responses in the browser HTTP cache. One shared retry handles transient network errors or server failures within the existing download deadline; missing files are not retried. Empty, partial, non-audio and over-8-MiB responses are rejected. A recording rejected by the native decoder is evicted from memory and persistent storage so Retry can download it again. Cache hits require no network request. Mutable recordings are due for refresh online after one day. Foreground cache playback can use a stale recording even if the browser incorrectly reports that it is online; a completed play attempts refresh in the background. Cache lookups yield to streaming after 100 ms online, or one second offline, if storage is unresponsive. Hash-named pronunciation and supplemental recordings are immutable. Browser eviction and unavailable storage can still remove offline coverage.
- Recording persistence is capped at 150 MiB using actual cached response sizes. IndexedDB stores recency only; failed metadata writes no longer disable byte enforcement. Cache Storage itself may reject writes under quota pressure; playback still streams.
- HTML audio uses two reusable elements, unlocked before the first pointer or keyboard action. An already-loaded stream or offline blob replays or seeks on the same element before cache-expiry checks, without consulting disk or replacing its source. Background persistence/refresh still runs after completion. Queued `abort`/`emptied` events from replacing the previous source do not finish the new playback; actual play-promise failures, media errors and timeouts still settle it. Short cached recordings use a bounded Web Audio decoder; native media remains available for other recordings and playback speeds. Requested playback speeds preserve pitch.
- A recording still downloading has 8 seconds to start (2.5 seconds lost half the words on a very weak signal); one already on the device has 2.5, reader ranges 10. Web Audio clips declare the `playback` audio session while they play (`src/services/audio/silentSwitch.ts`), because an iPhone on silent mutes Web Audio but not `<audio>`; iPhones without that API use `<audio>` for every word. Canceled/failed play promises settle, metadata seek handlers detach, and stale callbacks cannot restart an earlier clip. Reader loops restart only after successful completion, and reader speech mode applies to sentence taps too.
- Browser speech has a 2.5-second startup watchdog and a generous text-length completion watchdog; canceling playback clears both. A missing Chinese voice settles without using an unrelated language.
- Byte ranges support bounded, open and suffix requests; oversized suffixes return the whole object as a 206. Invalid ranges return 416. `If-Range` mismatches send the whole current object; 304 responses retain validators and caching headers.

### Remaining deployment and content considerations

- Production audio should use an R2 custom domain, not the rate-limited development endpoint. Enable edge caching and verify CORS separately for every production/preview origin. See [RELEASING.md](RELEASING.md#production-audio-delivery) and [Cloudflare public bucket guidance](https://developers.cloudflare.com/r2/buckets/public-buckets/).
- Browser speech voice quality and pronunciation depend on the voices available on each device and browser.
- Book 1 reader tracks are hosted; Books 2–4 readers currently use speech synthesis. All four books have vocabulary recording references. Polyphonic readings, tone sandhi and context-only character sounds deliberately limit isolated-tile audio; silence for an unsafe tile is preferable to teaching the wrong reading.
- Rate limits are per process, so multiple replicas multiply the limit. Current limits bound each process; a shared store is needed before treating them as fleet-wide limits.
- Cache byte limits bound retained files/object URLs, not the browser's decoded media buffers or all process memory. Mutable in-memory URLs expire online after one day; persistent recordings refresh in the background after completed playback; replace published recordings under versioned filenames for immediate, reliable corrections. Expired signed URLs cannot be refreshed automatically, and downloading a signed clip does not erase that offline copy when its URL expires.
- Safari/iOS autoplay policies and OS voice availability require device checks; desktop testing cannot certify every phone. Keep current OS/browser versions: Supabase [announced retirement of legacy CBC TLS ciphers](https://supabase.com/changelog/cbc-tls-ciphers-deprecated) starting November 10, 2026 at the earliest, affecting obsolete clients.

## Dictionary and lesson preparation

The dictionary has no server API: it runs on the device (`src/services/dictionaryEngine.ts`, in the worker `dictionary.worker.ts`, called through `dictionaryApi.ts`) over the protected content packs, so it costs the host nothing per search and works from the browser's saved copies. Four operations: search (at most 50 ranked results), exact rows for up to 64 words, matching course cards, and example sentences. `/api/dictionary/*` returns 404.

Each part loads on first use. Exact rows read one dictionary shard by its content-addressed address (kept by the browser without asking again); twelve stay in memory. Search loads `/data/search/dictionary-search-index.json` (about 4 MB compressed, once per index version) and the character-parts pack; character/Latin postings narrow candidates before the shared ranking engine runs; typo and segmentation fallback retain the original corpus semantics. Its result cache holds 96 queries. The worker asks the page for each pack (the page holds the session) and is closed after five idle minutes. A pack that fails to load is asked for again on the next request; requests time out after 45 s with a retryable error, and late messages from a closed worker are ignored. Warm lesson definitions remain available in memory without it. While a search runs, the browser publishes matches from `/data/search/common-words.json` (the 20,000 most common entries, derived at build time and served through the same authenticated `/data` gate), searched in a worker with the same engine; the server's page replaces them.

The Vite build derives `/data/study/manifest.json` and hashed lesson-part JSON bundles from the canonical vocabulary, flashcard-extras and dictionary packs. Each bundle contains its cards, full precomputed examples/hooks, matching dictionary rows plus bounded reference targets, and existing audio references. Repeated example sentences share a table. Brotli sidecars are generated once at build time and sent by the server **after** authentication (browsers without Brotli get the plain file, compressed by Cloudflare); shared caches remain disabled. No authored data or audio is transcoded. Development generates equivalent temporary artifacts under `.vite/study`; production reads only `dist/`.

Normal lesson selection loads only selected part bundles. Large selections first use the book's thin vocabulary pack, then prepare an initial 128-card working set. The existing preparation screen waits for examples, local definitions, four initial recordings and the first playable recording; cancel, timeout and retry remain available. It does not preload the full dictionary index or all-book vocabulary; only the search screen loads the common-words slice. Eight decoded bundles remain resident when idle; a mounted session pins its working parts until close. Dictionary popovers use bundled examples immediately; other words request a small server response. `npm run perf:check` enforces the existing shell budgets, absence of a browser worker for the full dictionary index, a 700 kB Brotli ceiling for the common-words slice, and a 250 kB Brotli ceiling per study part.
