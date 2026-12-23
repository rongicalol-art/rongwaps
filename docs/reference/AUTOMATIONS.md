# The AI team and its automations (T3 Code)

How the owner works with AIs since 2026-11-22, and what each scheduled run does. Scheduled runs read their section of this file from `origin/main`, so a PR that edits a section changes what the next run does. `../../AGENTS.md` rules apply to every run.

## Who does what

| Who | Does | Never |
| --- | --- | --- |
| **Lead**: Claude Opus 5.5 (or Fable 5.2, the owner can switch a thread) | Plans, designs, all UI and styling, judges every helper's work, writes and watches PRs | Merges without the owner's word |
| Claude Sonnet 5.5 | Mechanical code from the lead's exact plan, test fixes | Design or UI styling |
| Claude Haiku 5.5 | Lookups, log reading, first triage of errors | Writing shipped code |
| Codex (`gpt-6.1-sol` or newer sol, medium at most; `gpt-6-luna` for cheap work; never astra) | Chinese content authoring and review, blind solving, mechanical code | Design or UI styling |
| Gemini 4 Hydrogen (Antigravity) | Reviews the screenshots of every UI change (390 and 1440 wide, light and dark); the Friday phone-screen check; scouts ideas; Gemini 3.8 Flash for cheap long reads | Writing code or content |
| Gemini 4 Neon (Antigravity) | Heavy second opinions at Opus level: a big plan, a risky code review, a blind check where depth matters. Not for screenshot checks | Writing code or content |

The lead gives a helper a brief with the files, the goal and what to check, then checks the result. Helpers spend the owner's usage: use one where one will do (`../../AGENTS.md`).

## A normal task

1. One T3 thread per task, in its own worktree from `origin/main`.
2. The lead builds and checks it: the checks that fit, `npm run gate` before the PR, and screenshots at the sizes the change can affect. Gemini Hydrogen reviews the screenshots of UI work before the owner sees them.
3. The owner gets screenshots and a phone link (`npm run dev` with `--host`).
4. The lead opens the PR, watches it until the checks are green, fixes failures, then says "ready to merge".
5. New features or anything with several reasonable designs: interview the owner first (questions with options, one recommended).

## Rules for every scheduled run

- **May do alone:** bug fixes, speed fixes, cleanup, safe package updates. Each one is a small PR from its own worktree and branch, with the gate summary, watched until the checks are green. At most 3 fix PRs a night.
- **Suggest only, then wait for the owner's yes:** new features, anything learners would notice as a change, lesson or pack content (product decisions), anything costing money.
- **Never:** merge, run *Migrate production*, write to a production database, change hosting, provider or secret settings, send email or messages, or edit `public/data/` by hand. A guard prompt during a run is a stop: write it down for the morning thread.
- Check open PRs first (`gh pr list`) and don't redo work already in one.
- At the end, write a few lines to `output/automations/<YYYY-MM-DD>-<run>.md` in the main folder: what was done, each PR named in plain words with its link, what's left. The morning thread reads them.
- Spend lightly: Haiku/Sonnet/Flash for reading and scouting, the lead model for fixing and judging, Opus subagents at medium effort.

## Schedule (Taiwan time; the Mac and T3 must be on and awake)

| When | Run |
| --- | --- |
| Every 6 hours | Error watch |
| 03:00 Mon-Sat | Nightly fixer, focus by day (below) |
| 03:00 Sun | Weekly deep audit |
| 09:30 (GitHub) | Health check (`.github/workflows/health.yml`); GitHub starts it 6-8 hours late, around 16:30 |
| 10:00 | Morning thread; it starts a fresh learner report first (`.github/workflows/learner-report.yml`) |

### Error watch

1. `node scripts/release/smoke.ts https://ronsmandarin.com --env production` (signed out, read only).
2. Failed GitHub runs in the last 6 hours: `gh run list --status failure --limit 10`.
3. Sentry: `node --env-file=/Users/ronianb.gica/Projects/rongwaps/.env scripts/release/sentryIssues.ts 6` (needs the owner's `SENTRY_READ_TOKEN`; skip quietly without it).
4. All fine: one line, stop. Something breaks for learners: open a task thread to fix it (rules above) and note it for the morning thread.

### Nightly fixer

| Day | Focus |
| --- | --- |
| Mon | **Bugs**: Sentry errors of the last 3 days, flaky or failing tests, typecheck/lint warnings. Fix the top ones. |
| Tue | **Speed**: `npm run build`, `npm run perf:check`, bundle and pack sizes against last week, slow screens. Fix what is clearly worth it. |
| Wed | **Cleanup**: the `cleanup-loop` skill, at most 2 commits, as one PR. |
| Thu | **Content check**: the `mandarin-content-qa` agent on content changed in the last 14 days, plus a Codex blind check. Findings only: content changes are the owner's call. |
| Fri | **Phone-screen check**: screenshots of the main screens on production and staging at 390 wide, light and dark (signed out, and the DEV window's UI Previews locally). Gemini Hydrogen looks for anything broken or off; the lead fixes real visual bugs as a PR. |
| Sat | **Packages**: `npm outdated`; patch and minor updates that pass the gate, as one PR. Majors become suggestions. |

### Weekly deep audit (Sunday)

The lead (Opus, high effort) audits bugs, speed, security and accessibility, one area per Opus subagent at medium effort (at most 4). It fixes up to 3 clear problems as PRs and writes the rest as ranked suggestions with evidence. It doesn't re-audit what `docs/reports/` or open PRs already cover.

### Morning thread

One new thread a day. It reads:

- this morning's learner report. GitHub starts scheduled runs hours late, so make a fresh one:
  1. `gh workflow run learner-report.yml`, typed exactly like that (the guard lets only that exact command through without asking). It prints the run's link; the number at the end is its id.
  2. `gh run watch <id> --exit-status` (takes about a minute), then `gh run download <id> -n learner-report -D output/automations/learner-report-<date>` (in the main folder).
  3. Open it. age reads the key file itself: never print, read, copy or move that file.
     ```sh
     cd output/automations/learner-report-<date> &&
     age -d -i "$HOME/Library/Application Support/RonsMandarin/learner-report-key/identity.txt" -o report.tar learner-report.tar.age &&
     tar -xf report.tar && rm report.tar
     ```
     That leaves `learner-report.md` (read this), `survey-answers.md` (while the survey runs), `book-report.md` and their `.json` files. They stay in `output/`: no numbers from them in a PR, issue, commit or anything else on GitHub.
  4. "no identity matched" or "no such file" means the Mac's key is missing or isn't the one GitHub encrypts to; a run failing with "No learner report key" means the GitHub variable is missing. Either way say so, point to *Owner steps*, and skip the Learners section. Don't make or replace a key.
  5. If the run fails for another reason, use the newest successful one (`gh run list --workflow learner-report.yml --status success --limit 1 --json databaseId,createdAt`) and say how old it is.
- `output/automations/` notes since yesterday
- open PRs and their checks (`gh pr list`), the open "Health check" issue, the error watch thread

It writes, short and in plain words. A PR or merge is always named by what it does in plain words ("the quiz screen crash fix"), with its link on the name, never by its number ("#202"):

1. **Overnight**: what was done, with PR links, and which are ready to merge.
2. **Waiting on you**: merges, decisions, owner steps.
3. **Learners**: 4-6 lines from the learner report (active yesterday and this week, new accounts, came back, busiest lessons, hardest words) and one thing it suggests. While the learner survey runs: how many answered so far and what stands out, with the full table when the owner asks.
4. **Errors** learners hit, and what is being done.
5. **Ideas**: 3-5 ranked suggestions (features, fixes, speed, cool stuff). Each says what learners get, what it costs, and one recommendation. A Gemini Hydrogen scout writes candidates from the learner report and the app; the lead picks and ranks them.
6. **What's new** (only when production changed since yesterday): a 3-line note for learners the owner can post or skip.

The owner replies "do 1 and 3": the lead opens one task thread per pick, interviews first when the pick is big, and follows *A normal task*.

## Learner report

`scripts/release/learner-report.sql` (read-only, inside a read-only transaction) → `scripts/release/learnerReport.mjs` → the encrypted `learner-report` artifact (`.github/workflows/learner-report.yml`), made fresh by the morning thread at 10:00 Taiwan, with a daily schedule as a fallback. The run is read-only and posts nothing, so extra runs are harmless. It counts active learners (answered at least one card) by day, week and month; new accounts; who came back; study minutes and where (daily review, quizzes, flashcards…); busiest and quietest hours, so releases go out in the quietest hours; the most studied lessons; the hardest words; and Study together and friends activity.

The repo is public, so everything a run shows is too. The report leaves the runner only as `learner-report.tar.age` (`learner-report.md`, `survey-answers.md`, `book-report.md` and their data), encrypted with [age](https://age-encryption.org) to the owner's learner-report key; nothing goes into the run's summary, and the log shows only error codes. GitHub holds the public half (`LEARNER_REPORT_AGE_RECIPIENT`, a variable: it can only encrypt, so it needn't be secret). The private half is on the Mac only, and only `age` opens it (Morning thread, step 3). Without the variable the run stops before it reads the database and uploads nothing. This is its own key, not the backup key: a daily unattended run must not be able to open backups. If it is lost, only past reports are: make a new pair (*Owner steps*) and run the report again.

A second read-only query, `scripts/release/test-questions.sql`, adds **Test questions to check**: lesson test questions with 30+ anonymous first-run answers to their current wording that few get right, where a wrong choice beats the key, or where strong runs miss more than weak ones (`scripts/release/testQuestionStats.mjs`). Until the `20261124120000` migration is on production the workflow skips that query and the section says there's no data yet.

**Survey answers** (`survey-answers.sql` → `surveyReport.mjs` → `survey-answers.md`): every question of the in-app survey (`shared/learnerSurvey.json`) with counts and shares, split by book once 5+ of a book's learners answered, and the typed words in two lists: the ones their writer allowed the book's makers to see, and the private ones. To stop asking, set `is_open = false` on the survey's row in `private.surveys`.

**Book report** (`book-report.sql` → `bookReport.mjs` → `book-report.md`): totals since the app opened for the makers of the books: learners, answers, study hours, words learned, who stayed two weeks, by book and lesson (5+ learners), and the words missed most. The owner reads it first; only these combined numbers may be shown outside, never `learner-report.md`.

The privacy policy allows "anonymous, combined statistics only", so the report never shows an account id, name or email. A lesson, word or group row appears only once 3 or more learners are in it, so no row can point at one person. "Online" for the whole app isn't recorded; "seen in Study together" is the closest number.

## Owner steps

- **Sentry read token** (for the error watch): sentry.io → Settings → Developer Settings → Personal Tokens → Create, scopes `project:read` and `event:read` only. Add it to the main folder's `.env` as `SENTRY_READ_TOKEN=...` yourself.
- **Learner report key** (once, in Terminal on the Mac; the second command sends GitHub only the public half):
  ```sh
  mkdir -p -m 700 "$HOME/Library/Application Support/RonsMandarin/learner-report-key" && age-keygen -o "$HOME/Library/Application Support/RonsMandarin/learner-report-key/identity.txt"
  age-keygen -y "$HOME/Library/Application Support/RonsMandarin/learner-report-key/identity.txt" | gh variable set LEARNER_REPORT_AGE_RECIPIENT -R rongicalol-art/rongwaps
  ```
  To check the two halves match: `age-keygen -y "<that file>"` and `gh variable get LEARNER_REPORT_AGE_RECIPIENT -R rongicalol-art/rongwaps` print the same `age1…` line.
- **Keep the Mac awake at night**: System Settings → Battery → Options → "Prevent automatic sleeping on power adapter when the display is off", Mac on the charger, T3 open.
- `CLOUDFLARE_ANALYTICS_TOKEN` (Health's Worker-request warning): GitHub secret with Account Analytics: Read, listed in `../RELEASING.md`.
