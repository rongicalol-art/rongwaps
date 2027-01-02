# Testing

Runner: Node native test runner (`node:test` + `node:assert/strict`) via `tsx`. No facades: tests exercise real loaders, services, file structures and component contracts, and isolate their own state.

## Commands

| Command | What it runs |
| --- | --- |
| `npm test` | `tests/unit`, `tests/content`, `tests/pipeline` and the acceptance runner, with `ACCEPTANCE_STRICT=true` (acceptance criteria fail instead of skipping). |
| `npm run test:built` | The tests that read the built public pages in `dist/` (landing, lesson, grammar and word-list pages). They skip inside `npm test`, which runs before the build; the gate and CI run this right after `npm run build`. |
| `npx tsx --test tests/acceptance/*.test.ts` | Acceptance suites directly. |
| `npm run typecheck` / `lint` / `jev:lint` | `tsc --noEmit`, ESLint (0 warnings), Jev rules. |
| `npm run content:validate` | Lesson/grammar content validation. |
| `npm run build` | Production build (client + server). |

Without `ACCEPTANCE_STRICT=true`, acceptance tests for unfinished criteria skip with a message; `npm test` always enforces them.

## Browser journeys (Playwright)

`tests/e2e/*.spec.ts` drive the production build in Chrome (desktop) and Safari's engine (phone) against a throwaway local Supabase stack: every migration, the real school gate and RLS, fake learners only (`tests/e2e/support/stack.ts` refuses any non-local URL). Covered: school sign-in and outsider refusal, account isolation through the public API, vocabulary reviews saving through an offline gap and appearing on a second device, grammar completion syncing. Recordings are served from a silent local clip.

```sh
supabase start
VITE_SUPABASE_URL=http://127.0.0.1:54321 VITE_SUPABASE_ANON_KEY=<from supabase status> npm run build
npm run test:e2e
```

`npm run gate` runs them locally whenever a change touches saving, sign-in, the server or the database. CI runs them on every Release PR and push to `production` (Deploy waits for them), weekly on `main`, and on PRs labelled `full-ci`. A scratch stack works too: `E2E_SUPABASE_WORKDIR=<dir> E2E_SUPABASE_PROJECT=<project_id>`.

## Where checks run

GitHub Actions minutes are limited (a private repo's free plan), so the full suite runs once per change on the author's machine and once more on GitHub before the live site:

| Where | When | What |
| --- | --- | --- |
| `npm run gate` (local) | before every PR | every CI check; browser journeys and the backup self-test when the change needs them (`-- --all` forces them). Their throwaway stack is one per Mac, so a second worktree's gate waits for it. Paste `output/gate/summary.md` into the PR. |
| CI `pr` | PRs into `main` | secret scan, migration safety |
| CI `merge` | push to `main` | migration safety, typecheck, unit tests (the staging deploy after it builds the site) |
| CI `full` | Release PRs, push to `production`, weekly on `main`, manual runs, PRs labelled `full-ci` | everything, journeys and backup self-test included |

Draft PRs run nothing. A session without Docker (cloud or phone) labels its PR `full-ci` instead of running the gate.

## Layout

```
tests/
├── acceptance/            # Repo-shape and tiered acceptance suites (run only via the runner)
├── acceptance_runner.test.ts  # Single entry that imports every acceptance suite
├── acceptance_helpers.ts  # Shared fs/JSON helpers (single fs owner for acceptance)
├── content/               # Authored-content gates: packs, lessons, official audio, vocab
├── unit/                  # Pure modules, services, hooks, screen-level units
├── pipeline/              # Script gates: jev context/lint/verify, decomposition pipeline
└── fixtures/              # JSON snapshots used by content/unit suites
```

## Acceptance suites (`tests/acceptance/`)

- `documentation` — markdown count in root + `docs/` <= 13 (excluding README), no `.original.md`, `docs/INDEX.md` links resolve, `docs/DECISIONS.md` has no "superseded" entries.
- `dependencies` — removed packages stay removed, build plugins in devDependencies, no phantom stores/empty dirs.
- `agents_spec` — `AGENTS.md` references no deleted docs and no pixel/modal sizing rules; the agent rule files stay within their line budgets, repeat no passage across files, and name only paths that exist.
- `static_data` — `content/dialogueAlignment.json` and `content/grammar/*.json` are valid and loadable.
- `code_quality` — line caps (`App.tsx` < 250, `audioService.ts` < 400, `models.ts` < 300), widgets import nothing from services/store, no Node built-ins in `src/`.
- `server`, `build_runtime` — `server/index.ts` layout and script targets; build and dev entry points.
- `npm run server:test` (`tests/server/runtime.mjs`) — the site server in Cloudflare's local runtime with the real routing rules: lesson content locked under every spelling of its address, compressed packs, cache rules, limits. `npm run server:check` proves it bundles for Cloudflare. Unit tests of the same code: `tests/unit/serverAuth.test.ts`, `accessToken`, `feedback`, `reports`.
- `memory_hooks` — pack manifest hash/count, emphasis on every hook, word hooks name characters in order, character hooks follow breakdown order (`tests/fixtures/memory-hook-decomposition-trees.json`, regenerate with `hooks snapshot-order`), retired phrasings stay gone.
- `tier1_features` (happy-path contracts), `tier2_boundaries` (empty/zero/metacharacter/limit cases, POS and pinyin normalization), `tier3_cross_feature` (audio + reader sync, SRS + cloud sync queue, widgets in containers), `tier4_real_world` (reading with synced audio, multi-card SRS session with debounced sync, hanzi writing restart, offline recovery).

## Jev workflow

Jev supplies semantic judgments for development tooling. The application runtime
does not depend on these review reports. Tests, pack validators, source scans,
and human review retain their own responsibilities.

### Findings from the workflow audit (2026-10-10)

- The app already uses `contentPacks.ts` → `createPackLoader` for reference
  content. ESLint enforces screen/feature/widget import boundaries. Jev adds
  judgments about meaning rather than another pack loader or boundary engine.
- `jev:lint` has eight rules, mainly about UI conventions. External-data-access
  review now also covers hooks/features; token/font questions recognize current
  token definitions and consumers. Thresholds remain unchanged. Screen rendering,
  usability, and visual composition still require browser inspection.
- Grammar and word-hook QA previously resumed by example ID or word alone.
  They now fingerprint evidence, actual questions, and the requested model so
  edits invalidate cached judgments. Their displayed totals cover selected items.
- Grammar naturalness and pattern fit are separate judgments. No taught-word
  inventory is passed, so Jev is not asked to infer curriculum difficulty.
- Course-example dialogue/Reading records use a Part anchor card for provenance.
  That word may be absent from the sentence; requiring its presence would reject
  legitimate examples. The reviewer judges translation, Chinese naturalness,
  pinyin, and script equivalence, with source metadata supplied for inspection.
- The existing export cap and pinyin-verification guards remain in the importer.
  Preview mode uses exactly the same extraction path.

### Course-example review

```sh
npm run course-examples:preview
npm run jev:qa:course
```

The preview writes `output/course-examples/book-1-preview.json`; it does not
publish packs/manifests. QA defaults to additions/edits compared with the published
Book 1 pack, so run it before export. Deletions are outside this semantic review;
coverage and content tests assess the resulting content changes.
An unchanged sentence is also selected when its supplied dialogue context changes.

```sh
# Inspect request state without API calls or report writes
npm run jev:qa:course -- --dry
# Audit existing content or calibrate a bounded sample
npm run jev:qa:course -- --all --lessons 11,12,13,14,15 --limit 5
# Strict mode also fails on records left unreviewed by a call limit
npm run jev:qa:course -- --strict
```

Other controls: `--input PATH`, `--baseline PATH` (same book), `--out PATH`,
`--concurrency N`. `--changed` explicitly selects the default mode. Missing
required text/provenance and `needs-review` records enter the review queue without
an API call. Reports live in `output/jev/course-examples/`: `latest.json` retains
raw answers and fingerprints; `latest-review.json` and `latest-review.md` contain
only current selected records needing attention, including source IDs, OCR JSON
paths and printed page numbers where recorded.

The default thresholds are provisional routing settings, not calibrated accuracy
claims. Low probabilities, absent/invalid judgments, and call-limit omissions
need review. A passing semantic judgment never establishes scan fidelity. Jev
gets sentence text, source metadata, and up to two preceding/one following lines
from the same source dialogue. It does not receive scan images. Neighbor changes
invalidate cached judgments too.

Accept legitimate Taiwan Mandarin readings, neutral tones, erhua, citation/spoken
sandhi conventions for 一/不, and reasonable pinyin word spacing. Check suspected
errors against the printed source. Never fill missing pinyin from a model judgment,
change verification flags automatically, or relax future-content guards. Without
the necessary source evidence, keep unverified content unpublished.

After reviewing and correcting the source where evidence supports it:

```sh
npm run course-examples:export
npm run course-examples:coverage
npm run content:validate
npm test
```

Commit regenerated packs and manifests together. Jev writes no production content.

### Other checks

- `jev:lint -- --files path1,path2` scopes semantic review to task files when the
  checkout has unrelated work. Default `jev:lint` reviews `git diff HEAD`, capped
  at 20 eligible files. Inspect skipped files; zero violations does not imply
  the entire app was reviewed. Default findings warn; `--strict` fails.
- `jev:qa:grammar -- --file lessonEight.json` reviews that authored file;
  `jev:qa:words -- --words 一半,一共` reviews selected word hooks. These commands
  retain raw judgments; they do not correct authored content.
- `jev:verify` currently checks briefing/handoff/progress files against a diff.
  It does not run tests or independently prove their execution. It is not a
  general app audit or an instruction to delegate work.
- `jev:context` shortlists context from paths and file heads. Inspect its output;
  relevant content sources can fall outside its candidate corpus.

The shared client uses the installed TypeSafe SDK and a pinned model by default.
Model probabilities guide review, while code decides the workflow. API shape and
question design references: [JavaScript SDK](https://docs.typesafe.ai/sdk/javascript)
and [Noul guidance](https://docs.typesafe.ai/primitives/noul).

# Performance regression checks

After a production build, `npm run perf:check` enforces 250 kB main JavaScript, 850 kB initial JavaScript, 275 kB critical CSS (260 → 270 kB in Oct 2026 for dark mode and per-book tones; 275 kB in Nov 2026 for the Book 1 exercise pages) and 1.3 MB service-worker precache limits. Both quiz and dictionary worker bundles must exist; unopened workers and the animation engine must stay out of the precache. Duplicate precache URLs fail the gate. Review the change rather than raising budgets to hide regressions.

The build and dev preflight generate `public/data/flashcard-extras` through `npm run flashcard-extras:export`. These derivative packs preserve the existing whole-course example ranking and normalized memory hooks. Source content stays authoritative. The parity test compares every course card in both scripts and every word hook with live lookup results, checks source versions, and rejects large shards. Do not hand-edit generated packs. Regenerate after vocabulary, course example or memory-hook exports.

Course cards and saved-word hooks load a single signature shard. Altered course cards and unavailable generated packs retain a lazy live fallback. Decoded shards are bounded to 16; resolved card lookups to 128 inactive entries, while mounted cards are retained. Versioned IndexedDB keys preserve offline behavior and prune stale packs.

The derived lookup dataset duplicates resolved examples across card signatures: about 12.9 MB across all 256 shards, versus 1.58 MB of old source packs. It is excluded from whole-app precaching and only requested shards are downloaded. This trades total offline storage over a long study history for smaller immediate loads and removal of runtime whole-corpus indexing; the in-memory limits do not cap current-version IndexedDB storage.

Core Web Vitals are collected locally after boot using Google's `web-vitals` package. Only values and ratings remain in memory. No metric identifiers, entries, account information or persistence are collected. If any vital is rated "poor" when the page is left, one anonymous Sentry note (metric values + connection type, no user/URL) is sent per session (`reportPoorPerformance`); Sentry search for "Poor performance" shows real slow phones.

For a safe visual benchmark, open Ctrl+Shift+0 → Performance, select the actual display refresh rate and record 8 seconds. Switch to UI Previews, replay Cards done → quiz and Review → card, then return to Performance and refresh. These previews use fake cards and do not record learning progress. A recording stops when the tab becomes hidden. rAF cadence is a main-thread scheduling signal, not GPU presentation FPS. Long Animation Frames expose blocking and forced synchronous layout where supported; browsers without it use Long Tasks, without claiming forced-layout data.

The proposed runtime gate is p95 rAF gap ≤1.5 display intervals with zero gaps over 50 ms. It is an explicit project target, not a claimed Duolingo standard. Aborted or empty recordings cannot pass. Run against a production build on the target Android device for release evidence; desktop/dev results are only smoke checks. Check startup, audio reading, transitions, idle behavior, and a sustained study session. Physical CPU/GPU load, power and thermal behavior need device traces; no browser JavaScript CPU-percentage estimate is presented.


Short recordings at normal speed use prepared Web Audio buffers; repeated taps replace the current source without reloading a media element. Preparation decodes one local blob at a time, retaining at most 16 clips and 8 MiB of PCM. Files above 256 KiB or 12 seconds, seeks, and other playback speeds keep native media playback to preserve streaming and Mandarin pitch. Idle Web Audio output suspends after 15 seconds. Check rapid flips and word-building tiles, cancellation during decode/resume, background recovery, offline clips, slower pronunciation, and words with the phone on silent on a physical iPhone; desktop Chrome/WebKit fixtures are smoke checks only.

Unit regressions cover linear quiz eligibility, deterministic worker plans, cancellation, transferred dictionary index data, audio cache limits and pinned image lifetimes. Use DEV UI Previews at 390×844 and 1440×900; the owner's account is allowed when a flow needs real progress.

The 2026-10-22 five-run local benchmark on 1,000 authored cards reduced median round planning from 901.43 ms to 173.72 ms, while preserving the same plans. Type availability fell from 121.79 ms to 0.22 ms. Those are local execution times, not device-wide CPU/power measurements. Browser responsiveness and prepared-audio timings are measured separately with isolated service fixtures.

Practice opening also waits for examples, word lookups, the course vocabulary map, the search worker and the first four recordings; the current recording's decoder primes before reveal. Lessons up to 128 cards prepare together; bulk decks prepare the first 128 and use the existing rolling card preload afterward. Only four example/shard loads run concurrently per batch. Active study pins its dictionary and extras shards; close releases them to the normal idle cache limits. The search index survives the study session, then expires after ten visible idle minutes or one hidden idle minute. Protected content remains memory-only.

Check cancellation, a failed preparation followed by retry, a warm reopen and a dictionary return after more than one minute. Exact dictionary matches must appear while the full index is still downloading; a ready index must also display results without waiting for a slower exact shard. Course annotations enrich results afterward. Examples and related words have independent loading states. Generated course-word examples must not load the whole course-example corpus again. Test these paths with service fixtures or DEV previews, without rating a real card.

## Staging release checks

Staging uses the Free Supabase project `zpljyjcbqkrelpdzvmqz` and the separate
`rons-mandarin-games-staging` Worker, configured in `games/wrangler.staging.jsonc`.
Its app address is `https://rons-mandarin-staging.ronm222007.workers.dev`.
Use synthetic accounts and progress only. Never restore a production backup here.

The staging site is the Worker `rons-mandarin-staging` (`server/wrangler.staging.jsonc`: `APP_ENV=staging`,
the staging Supabase address and `GAMES_SERVER_URL=https://rons-mandarin-games-staging.ronm222007.workers.dev`).
The Deploy workflow builds it with `VITE_SUPABASE_URL=https://zpljyjcbqkrelpdzvmqz.supabase.co`, the **staging
publishable** key (repository variable `STAGING_SUPABASE_ANON_KEY`) and
`VITE_AUDIO_BASE_URL=https://audio.ronsmandarin.com` for public audio reads.
It receives no production write keys, SMTP credentials or monitoring DSNs.
Staging responses include `X-Robots-Tag: noindex, nofollow, noarchive`.

Google OAuth needs a separate staging client with callback
`https://zpljyjcbqkrelpdzvmqz.supabase.co/auth/v1/callback`. Until that client is
configured, signup is disabled. Email, phone and anonymous login are disabled;
the normal school access hooks remain enabled. Do not bypass them for testing.
The staging inactive-account cron job is disabled independently of production.

Keep the checkout's production Supabase link intact. Staging CLI operations use
a separate restricted working directory and must assert the staging project ref
before `supabase db push`. Apply migrations there first; never use a production
database URL or production backup to seed staging.

Before promotion, verify sign-in returns to staging, one learning session syncs
after reload and on a second browser, another account cannot read that progress,
signed-out data requests return 401, and the games Worker rejects the production
origin. Record the tested commit and demonstrate an app rollback to the previous
staging artifact without resetting the database. A green build alone does not
complete these checks. Production release still needs the owner's approval.

Staging and the live site share Cloudflare's free 100,000 server requests a day
(docs/RELEASING.md → Free-tier limits). Do not point a load test at staging.
