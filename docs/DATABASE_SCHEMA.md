# 🗄️ Supabase Database Schema

## Feedback inbox (migration `20261025120000`)

`private.feedback` stores submission UUID, account UUID (FK to `auth.users`,
ON DELETE CASCADE), message, pathname, browser user agent, app version and server
creation time. RLS is enabled and all client table privileges are revoked.
The table is outside the Data API. Review as the database operator:
`select * from private.feedback order by created_at desc;`.

`public.submit_feedback(uuid, text, text, text, text)` is the sole authenticated
write entry point: SECURITY DEFINER, empty search path, explicit school-beta
check, authenticated caller ownership, idempotent UUID retries and five new
messages per hour. An advisory transaction lock per account enforces the cap
across concurrent servers. No client can SELECT, UPDATE or DELETE feedback.
The security advisor's warning about authenticated execution of this definer
function is intentional: its explicit school-access and caller checks protect
the private table. Verified with the rollback-only `supabase/tests/feedback.sql`.

This document reflects the **live Ron's Mandarin Supabase schema after the 2026-10 user-data migrations** (`20261004`–`20261007140000`), plus the pending shared-folder migration described below. All reference content (dictionary, vocabulary, character breakdowns, memory hooks) is served 100% pack-first from static edge CDN and cached in local IndexedDB (migration `20261003`). The Supabase database contains private user data and link-addressed shared-folder snapshots.

---

## 📊 Entity Relationship Summary

User tables reference `auth.users.id` with cascade deletion.

```
                  +-------------------+
                  |    auth.users     |
                  +---------+---------+
                            |
        +-------------------+-------------------+
        | (1:1)             | (1:N)             | (1:N)
 +------v--------+  +-------v--------+  +-------v----------+
 | user_profiles |  | user_folders   |  | user_card_progress|
 +---------------+  +-------+--------+  +------------------+
                            | (1:N)
                    +-------v--------+
                    | user_flashcards|
                    +----------------+
```

---

## 📁 Table Definitions

### 1. `user_profiles`
One row per user; profile info + synced preferences.
- **Columns**:
  - `id` (uuid, Primary Key) -> References `auth.users.id` on delete cascade
  - `settings` (jsonb, default `{}`) — synced preferences: `favorites`, `activeBookId`, `characterPreference`, `selectedLessons`, `selectedBooks`, `displayName`, `avatarColor`, `coverPreset`, `avatarPath`, `coverPath`, `grammarProgress` (`startedPartIds`, `completedPageIds`, `completedPartIds`; merged as a union on every pull, cleared by a progress reset; the same key carries `readReadingIds`, `lessonDoneMarks` and, since 2026-11-22, `lessonTests`: each lesson test's best and last score, merged per lesson as better best score and newer last run by `mergeLessonTests`; and, since 2026-12-07, `studyDays`: one time per local day a grammar page, reading, sentence deck or lesson test was finished, so the streak sees study without card answers, merged as a union by day, left out while empty) (device-local `activeTab` / `sessionProgressIndex` are no longer synced; old rows may still carry them and they are ignored). Lives here rather than in auth `user_metadata` so it is not embedded in every access token. Shape owned by `CloudMetadataPayload` (`src/utils/sync/cloudSyncTransforms.ts`).
  - `updated_at` (timestamptz) — stamped by the server (BEFORE INSERT/UPDATE trigger `touch_user_profile_updated_at`, never the client clock) when settings are written or progress is reset; the pull uses it to decide whether cloud settings are newer than local.
  - `progress_reset_at` (timestamptz, nullable) — reset epoch set by `reset_user_learning_progress`; devices that have not applied it wipe their local progress before merging (see Sync paths).
- **RLS**:
  - Select: `auth.uid() = id` (owner only).
  - Insert/Update: `auth.uid() = id`.
- **Notes**: Row is created by the `handle_new_user` trigger on `auth.users` signup (the trigger itself is created in `20261004`; the baseline does not dump `auth` objects). No dedicated email/name/avatar columns are stored here (dropped in `20261007140000`; the client uses the auth session as the fallback; custom display name and media paths now live in settings). `userService.syncSettings` writes `settings` through `save_profile_settings(settings, expected_updated_at)` (20261217120000): the write is taken only while `updated_at` is still the stamp the device last saw, otherwise it is refused with the current stamp and the device pulls, merges and tries again, so a save from one device never erases what another saved in between. It creates the row if it is missing. (App versions from before 20261217 upsert the row directly; that path still works.)

### 2. `user_folders`
Custom folders created by users to group flashcards.
- **Columns**: `id` (uuid PK), `user_id` (uuid FK → `auth.users` on delete cascade), `name` (text), `color` (text), `invite_code` (nullable unique URL-safe text, 10–16 chars), `created_at` (timestamptz)
- **Indexes**: `idx_user_folders_user_id` on (`user_id`)
- **RLS**: owner inserts/updates/deletes; owners and members select.
- **Constraints** (`NOT VALID`): `name` ≤ 200 chars, `color` ≤ 64.

### 3. `user_flashcards`
Custom vocabulary cards inside a user's folders.
- **Columns**: `id` (uuid PK), `user_id` (uuid FK → `auth.users` on delete cascade), `folder_id` (uuid FK → `user_folders.id` on delete cascade), `simplified` (text), `traditional` (text), `pinyin` (text), `translation` (text), `notes` (text), `measure_words` (text[]), `created_at` (bigint, epoch ms)
- **Indexes**: `idx_user_flashcards_user_id`, `idx_user_flashcards_folder_id`
- **RLS**: select allows the creator or any folder member. Insert requires caller ownership of the new card and an editable destination (or null). Update/delete require an editable source folder, including for a viewer's own cards; caller-owned cards with null folder remain editable. Update checks the destination is null or editable. `user_flashcards_select_member` remains; insert/update/delete use `my_editable_folder_ids()`. The creator is immutable, and only the creator may move a card between folders. No realtime: `flashcardService` refetches on visibility and folder opening.
- **Folder limit**: 2000 cards per folder, enforced under a folder-row lock.
- **Limits**: text columns ≤ 2000 chars, `measure_words` ≤ 100 entries (`NOT VALID` CHECK); at most 5000 rows per user (BEFORE INSERT trigger `user_flashcards_cap`).

### 4. `user_card_progress`
Granular card-level SRS state (the single source of truth for SRS).
- **Columns**:
  - `user_id` (uuid FK) / `card_id` (text) — composite Primary Key
  - `ease` (numeric default 2.5), `interval` (integer default 0), `repetitions` (integer default 0)
  - `next_review_date` (timestamptz), `learning_step` (integer, nullable — intraday step index), `last_updated` (timestamptz — server write time, the incremental-pull cursor)
  - `reviewed_at` (timestamptz, nullable) — when the card was last reviewed (client clock, capped ~5 min into the future by the RPC); the last-write-wins key. Backfilled from `last_updated`.
  - `scheduler_state` (jsonb, nullable) — validated FSRS memory state; legacy rows migrate on their next genuine review.
  - `learned_at` (timestamptz, nullable) — when the card was first learned; non-null means "learned". Monotonic: the RPC keeps the earliest value and never clears it; only a progress reset (row delete) removes it. A learned card that never had SRS state is a placeholder row: `next_review_date` and `reviewed_at` NULL (the client reads it as learned with no SRS record, never due).
- **Indexes**: `idx_user_card_progress_user_updated` on (`user_id`, `last_updated`) — serves the incremental pull filter; the PK (`user_id`, `card_id`) covers id lookups.
- **RLS**: owner-only.
- **Constraints** (`NOT VALID`: new writes only): `card_id` 1–128 chars; `ease` 1–10, `interval` 0–36500, `repetitions` 0–100000, `learning_step` null or 0–100.
- **Notes**: Written via the `upsert_card_progress` RPC (batched); read through `get_sync_state`. Due cards for review sessions are derived from local SRS state (`deriveLocalDueCardIds`).

### 5. `folder_members` (live collaboration)
- **Columns / primary key**: `folder_id` (FK → `user_folders`, cascade), `user_id` (FK → `auth.users`, cascade), `role` (`owner`, `editor`, `viewer`), `created_at`; primary key (`folder_id`, `user_id`). Index `folder_members_user_id_idx` supports membership lookups.
- **Limits**: 20 members per folder; a folder-row lock serializes joins. The folder insert trigger creates its owner membership. Ownership is immutable.
- **RLS / grants**: authenticated members can select their folder's people. A non-owner can leave; the owner can remove any non-owner. Direct inserts/updates are not granted. Restrictive school-beta RLS remains in force.
- **Helpers**: private definer `my_folder_ids()` returns the caller's member folders; `my_editable_folder_ids()` returns only owner/editor folders. Both return `uuid[]`, have an empty search path, and grant execute to authenticated only. Policies use `in (select unnest(private.fn()))`.
- **Sharing**: `user_folders.invite_code` is nullable and unique; members can read/copy it. New joins always start as viewer. The new `20261028120000_simple_folder_sharing.sql` migration is pending owner application; the two earlier sharing migrations are already applied.

---

## ⚡ Stored Procedures (RPCs)

The immutable-history RPC is `SECURITY INVOKER` with owner and school-beta RLS. Existing progress/account RPCs are `SECURITY DEFINER`, filter by `auth.uid()`, and are executable by `authenticated` only.

| RPC | Purpose | Notes |
|---|---|---|
| `append_review_events(p_events jsonb)` | Insert immutable review observations, idempotent by user/event ID | SECURITY DEFINER pinned to the caller (the only writer since `20261106120000`): at most 500 per call, known keys only, 2 KB per event, 5,000 new events per account per 24 hours; pre-reset events are ignored |
| `submit_report(target, reason, place, message, message_id, name, photo)` | A Study together report with the reported line's ID, name and photo (photo stored without its query string); returns the report ID | Called by `POST /api/reports`; 20 per reporter per day |
| `take_speech_allowance(characters)` | Takes one new cloud voice clip from the caller's and the app's daily limits; false when a limit is reached (called by `POST /api/speech`) | Any signed-in learner, own count |
| `get_sync_state(p_since timestamptz default null)` | The whole pull as one jsonb: `cards` (each with `reviewed_at` and `learned_at`), `cursor`, `profile` (`updated_at`, `settings`, `progress_reset_at`), `folders` | Cards and `review_events` are incremental from `p_since` (`>=`); `cursor` is the newest server write time across both sets. `scheduler_state` rides on each card. Folders and profile are always returned (so `p_since` in the far future is a cheap profile + folders read). Folders include the caller’s real membership role, owner ID, invite code and member count; no `flashcards` key is returned. Used by `userService.getSyncState` / `getFolders` |
| `create_folder_invite(p_folder_id uuid)` | Owner creates an invite code | Client reuses an existing code; members can copy the stored code |
| `clear_folder_invite(p_folder_id uuid)` | Owner clears only the invite | Existing members retain access; retained RPC |
| `get_folder_invite(p_code text)` | Invite preview | Folder art/name, owner display name, card/member counts, caller membership |
| `join_folder(p_code text)` | Join as viewer | Idempotent; preserves an existing member's role |
| `list_folder_members(p_folder_id uuid)` | List people and real roles | Members only; includes profile name/avatar color |
| `set_folder_member_role(p_folder_id uuid, p_user_id uuid, p_role text)` | Owner sets View/Edit | Only `viewer`/`editor`; owner row cannot change |
| `remove_folder_member(p_folder_id uuid, p_user_id uuid)` | Owner removes a non-owner | Handles editor and viewer |
| `upsert_card_progress(p_records jsonb)` | Batch upsert card rows (fills `user_id` from JWT) | Max 500 records. Last write wins per row for the SRS fields: they are overwritten only if the incoming `reviewed_at` (default `now()` for records with SRS state but no time, i.e. older clients) is >= the stored one. `learned_at` merges separately (`COALESCE(stored, incoming)`, never cleared), so a learned flag persists with an unchanged or even older review; a stale record that adds nothing is a no-op. A record with no `next_review_date`/`reviewed_at` stores a learned-only placeholder. Numeric fields are clamped to the CHECK ranges. Legacy clients cannot overwrite an existing FSRS snapshot with SM-2 state. `last_updated = now()` on every write |
| `reset_user_learning_progress()` | Deletes the caller's progress and review-event rows (learned flags included) | Sets `user_profiles.progress_reset_at` (the reset epoch) and `updated_at`; creates the profile row if missing |
| `save_profile_settings(settings, expected_updated_at)` | Writes the caller's `user_profiles.settings` only while `updated_at` equals the stamp given; creates a missing row | Returns `{saved, updated_at}`; security invoker (row policies apply) |
| `export_my_data()` | The caller's own data as one jsonb: `exported_at`, `profile`, `folders`, `flashcards`, `card_progress` (rows include `learned_at` and `scheduler_state`), `review_events` | Backs "Download my data" in Settings (`userService.exportMyData`) |
| `delete_my_account()` | Deletes the caller's `auth.users` row; every user table cascades from it | Raises when unauthenticated. Backs "Delete account" in Settings (`userService.deleteMyAccount`); the client then signs out locally and clears the persisted store. Added in `20261007130000` |
| `handle_new_user()` | Trigger on `auth.users` insert → creates an empty `user_profiles` row (id only) | Not executable by `anon`/`authenticated` |
| `enforce_user_flashcard_cap()` | Trigger: 5000 `user_flashcards` rows per user | `SECURITY DEFINER` |
| `touch_user_profile_updated_at()` | Trigger: server-stamps `user_profiles.updated_at` | |

---

## 🔐 RLS & Grants Notes

- **School beta gate** (`20261016015445`): `public.has_beta_access()` checks only the current caller, using a private definer function that reads provider-owned `auth.identities`. It requires a verified Google student email plus the verified school Workspace domain, or an explicitly approved Google owner email in the private, non-API `private.beta_owner_emails` table. User metadata cannot grant access. Existing ownership policies remain in force alongside restrictive beta policies on all four user tables.
- **Full-course grant** (`20261018154836`, `20261020102750`): `public.has_full_course_access()` checks the caller's verified Google identity against the private, non-API `private.full_course_access_emails` table. The migration explicitly adds `gwaporon311@gmail.com` to both the beta-owner allowlist and full-course grant, so that account can pass the school-beta gate and unlock all books and lessons. Remove the full-course row to revoke the lesson grant; remove the beta-owner row too to revoke beta access.
- `public.require_school_beta_access()` is the PostgREST pre-request hook: anonymous calls are 401 and unauthorized accounts are 403 before tables or privileged RPCs execute. Administrative service-role operations retain their existing access. The private signup and access-token hooks are executable only by Supabase Auth; they must also be enabled in Auth configuration. The access-token hook (`20261101120000`) also stamps `school_beta: true` and `full_course: true|false` into each token it issues; the app and Express read them, while the pre-request hook and policies keep checking identities live. See `RELEASING.md` (Supabase dashboard) for activation and the remaining public-content boundaries.
- **Launch safety** (`20261106120000`): review history writable only through `append_review_events`; profile-media inserts and updates only to `<uid>/avatar.webp` and `<uid>/cover.webp` by accounts with access and an answered age step (`private.can_upload_profile_media()`), bucket limit 2 MB; `private.banned_identities` (SHA-256 of provider and Google account ID, never the email; kept 2 years; added and removed by a trigger on `account_flags.banned_at`; refused by the sign-up and token hooks); cron `delete-unconfirmed-accounts` (daily 19:20 UTC) deletes public accounts made since 2026-11-06 that are older than 7 days, never answered the age step and saved nothing (accounts kept from before the school gate are never touched); the token also carries `google_photo` from Google's own identity record (the games Worker shows only that Google photo), `delete-expired-ban-codes` (19:25 UTC). Covered by `supabase/tests/launch_safety.sql`; run every SQL test with `npm run db:test`.
- **Public accounts** (`20261104120000`): `private.signup_settings` (one row: `public_open`, default false; `public_cap`, default 300) and `private.account_flags` (per user: `age_confirmed_at`, `banned_at`, `banned_reason`; cascades on account deletion). Both are readable only by Supabase Auth. `private.school_beta_user_allowed` stays the single access rule: a school identity, or any Google identity with a verified email while `public_open` is true; never a banned account. Closing `public_open` again refuses public accounts at once and keeps school ones. The signup hook refuses new public accounts at the cap (`signups_full:`); school accounts never count. The token hook adds `age_ok` (school accounts true; public accounts after `public.confirm_age()`, which records the caller's first confirmation). Covered by the rollback-only `supabase/tests/public_accounts.sql`.
- **Recent review history on a full pull** (`20261122130000`, expand): `get_sync_state_recent(p_since, p_recent_days)` beside the unchanged `get_sync_state` (older apps: every review event, as before). A full pull through the new one returns the last `p_recent_days` of events one by one and `older_reviews` for the rest: `count`, `first_at` and `times` (the first and last time of each UTC day, in ms), which the app turns into its review archive (`archiveFromSummary`). The app asks for 125 days and keeps 120 on the device (`REVIEW_KEEP_MS`), and falls back to `get_sync_state` against a database that does not have it yet. Test: `supabase/tests/recent_review_history.sql`.
- **Access checks inside the progress writes, and hidden cards** (`20261122140000`): `upsert_card_progress` and `reset_user_learning_progress` call `private.has_school_beta_access()` themselves instead of relying only on the request check. Reading, exporting and deleting your own data stay open to an account that lost access. A learned mark may arrive alone (`{card_id, learned_at}`, from practice that did not change the schedule). `profile_cards` gains the restrictive policy `profile_cards_findable`: with "Let classmates find me" off (`usernames.findable = false`) only the owner and their friends (both `friend_adds` rows) read the card, and uploaded photos follow because their storage rule reads the card as the reader. Test: `supabase/tests/access_checks_and_hidden_cards.sql`.
- **Old answers become day rows** (`20261122150000`, owner decision): `public.user_review_days` (`user_id`, `day` in UTC, `count`, `first_at`, `last_at`; read-only for the learner). `private.roll_up_old_reviews()` runs nightly (cron `roll-up-old-reviews`): answers in `user_review_events` whose review time and arrival are both older than 180 days (never fewer than 150) are counted into their day row and deleted. `get_sync_state_recent` adds the day rows to `older_reviews`; `get_sync_state` just no longer returns the removed rows. Reset clears the rows, the export has them as `review_days`, account deletion cascades. Test: `supabase/tests/review_day_summaries.sql`.
- **Pinyin review source** (`20261123120000`, expand, owner decision): `append_review_events` also accepts source `pinyin`. The Pinyin screen records each first answer observe-only (`scheduled: false`, `practiceOnly: true`; never schedules a word or marks it learned), so it counts for the streak, the learner report and the after-quiz suggestion. Test: `supabase/tests/pinyin_review_source.sql`.
- **Write limits and profile card checks** (`20261122120000`, expand): `user_card_progress` keeps `scheduler_state` to 1 kB and an account to 20,000 cards; an account has at most 200 folders (statement triggers, error `54000`); `save_profile_card` keeps a photo address only when it is a Google profile photo (`lh3.googleusercontent.com`) and a name to 30 characters, and the app applies the same photo rule when it reads a card (`friendsService.toProfile`). Test: `supabase/tests/write_limits_and_profile_card_checks.sql`.
- **Friends, private messages and offline profiles** (`20261119170000`, expand; writes start with the privacy update, `private.social_update_at()` = 2026-11-21 Taiwan time (moved up from 2026-12-01 by `20261121120000`), the same instant as `SOCIAL_UPDATE_FROM` in `shared/lobby.ts` and `SOCIAL_UPDATE_DATE` in `src/screens/legal/legalMeta.ts`, checked by `tests/unit/legalMeta.test.ts`). `public.friend_adds` (adder → added; a pair is friends when both rows exist, a row alone is a request) changes only through `add_friend(uuid)` (at most 300) and `remove_friend(uuid)` (both directions: unfriend, cancel or decline); `friend_people()` lists my friends and requests with the display name and colour from their profile (like folder members). `public.direct_messages` (newest 500 per pair; `send_direct_message(uuid, text)` for friends only, cleaned to plain text, 1 a second, 300 a day) and `public.direct_reads` (`mark_direct_read`; `direct_inbox()` gives one row per conversation with its unread count). `public.profile_cards` (`save_profile_card(card, seen)`: the visit card while Show my profile is on, `last_seen` while Show me online is on, both off deletes the row; no signed photo links) is readable by any signed-in learner not blocked by or blocking its owner (`private.apart_from_me`). Blocking (`user_blocks` insert trigger) ends the friendship; a blocked pair can't read each other's messages or card. `submit_report(…, 'message')` copies the conversation's newest 50 lines into `private.user_reports.conversation`. All cascade with the account; `export_my_data` adds `friend_adds`, `direct_messages`, `profile_card`. Covered by `supabase/tests/friends_and_messages.sql`.
- **Challenge links** (`20261123130000`, expand). `public.challenges` (code of 8 room-code letters, sender, the sender's display name and colour when shared, `selection` as `shared/quizRace.parseSelection` reads it, the first pass `correct` of `total`, `run`: ms from the first question at which each word was done, `friend_adds`, `expires_at` 30 days on; the `delete-expired-challenges` cron job removes it a day later) has no table grants: `create_challenge(code, selection, correct, total, run)` (signed in, 20 a day, run checked: one mark per word, never going back, at most an hour), `challenge_card(code)` (signed in only, like every request: name, colour, quiz and run, `mine` and `friends` for the caller, never the sender's account id; nothing when expired, the sender is banned, or the pair blocked each other) and `accept_challenge_friend(code)` (after the social update: both `friend_adds` rows at once, as the sender agreed by sharing, once per account and link, recorded in `private.challenge_redemptions`; a second use, past 30 from one link, or a full list of 300 gives only the caller's row, a request). Cascades with the sender's account (redemptions with either account or the link); `export_my_data` adds `challenges` and `challenge_links_used`. Covered by `supabase/tests/challenges.sql`.
- **Lesson test answers** (`20261124120000`, expand). `private.lesson_test_question_stats` holds **only combined counts**: one row per question, content `edition` (the version's fingerprint in the lesson-test pack, set by `scripts/content/lessonTestEdition.ts`, so changed wording counts afresh) and `pick` (original choice index, -1 blank), with `answers` and the sum and sum of squares of those runs' rest scores (the run's other questions right ÷ their number). No per-run rows, no account, no dates, so the counts can't be traced back to a learner (Privacy §3; they outlive accounts per §6). The only way in is `record_lesson_test_answers(lesson, answers)` (signed in with access; an array of `{q, e, p, r}`, every id in that lesson, checked one field at a time). It keeps no per-account state on purpose. The app sends a learner's first finished run of each lesson only (`src/utils/lesson/lessonTestAnswerStats.ts`, `src/services/lessonTestStatsService.ts`, never from local development), so each count is a different person. `scripts/release/test-questions.sql` reads it for the learner report (30+ answers per question edition). Covered by `supabase/tests/lesson_test_answers.sql`.
- **Learner survey** (`20261223120000`, expand). Answers and accounts are kept apart: `private.survey_responses` has one row per finished survey (option ids per question, typed words, `may_quote`, and only the week it came in; no account, no time), `private.survey_learners` only that an account answered (deleted with it, listed in `export_my_data`), `private.surveys` which surveys exist and `is_open`. `survey_due(survey)` says whether to ask (open, unanswered, 3+ study days); `submit_survey(survey, answers, notes, may_quote)` is the only way in, and a learner's second send changes nothing, so the app can retry. Questions live in `shared/learnerSurvey.json`; the app side is `src/app/hooks/useLearnerSurvey.ts` and `src/screens/survey/`. Read by `scripts/release/survey-answers.sql`. Covered by `supabase/tests/learner_survey.sql`.
- **Cloud voice daily limits** (`20261201120000`, expand). `take_speech_allowance(p_characters)` → boolean (signed in with access, 1–1000 characters, no account argument: it counts only the caller): locks the learner's row for the UTC day, then the app-wide row, checks every limit and counts, so parallel calls queue. `private.speech_settings` (one row: `learner_clips` 200, `learner_characters` 5,000, `app_characters` 16,000; null = off), `private.speech_learner_days` (account, day, clips, characters; cascades with the account; cron `delete-old-speech-counts`, 19:55 UTC, keeps today and yesterday) and `private.speech_days` (day totals, nothing about who). No API role can read or write the tables. Covered by `supabase/tests/speech_allowance.sql` and, for parallel requests, `tests/e2e/speech.spec.ts`.
- **@usernames and finding classmates** (`20261121130000`, expand). `public.usernames` (one per account, unique, 3-20 of `a-z 0-9 . _`; `findable` = Settings → Let classmates find me, on by default; `chosen_at` null while it is the automatic one). `claim_username(base)` makes one from the app's slug of the display name (kai.lin, kai.lin2, …); `set_username(name)` changes it, at once for the automatic one, then once a week; the given-up name is held for its owner for 7 days in `private.username_holds`. The rude-word check is the app's (`shared/nameFilter.ts`), like display names; the database checks format, freedom and the limit. Readable by the owner, or by anyone not in a block pair while `findable`. `find_classmates(text)` (security invoker, so row security applies) matches any part of a @username or the saved card's name among findable learners with a profile card, exact @username first, 21 rows at most. Cascades with the account; `export_my_data` adds `username`. Covered by `supabase/tests/usernames.sql`.
- **Shared profile photos** (`20261121140000`, expand): `profile_media_select_shared` on `storage.objects` lets a signed-in learner read another learner's `avatar.webp` while that learner has a `profile_cards` row, and `cover.webp` while the card is full (has `cv`, Show my profile on); never between a blocked pair. The saved card marks uploads with `ia`/`ca` (no links stored, they expire); the reader's app makes one-hour links in one `createSignedUrls` call. Covered by `supabase/tests/shared_profile_media.sql`.
- **Blocks and reports** (`20261104130000`): `public.user_blocks` (blocker, blocked, the name and colour the blocked person had, created_at; at most 100 per learner). Learners read and delete their own rows; `public.block_user(uuid, name, color)` adds one. The app sends its list to the games Lobby on every connect, which hides each pair from each other; the Worker never reads the table. `private.user_reports` (reporter, target, reason `spam|rude|unsafe|other`, place `profile|chat|party`, the message as the reporter saw it) is owner-only; `public.report_user()` adds one, at most 20 per reporter per day. Neither has foreign keys on the report, so deleting an account doesn't erase what was reported. `export_my_data` includes `blocked_people`. Covered by `supabase/tests/blocks_and_reports.sql`. Since `20261106120000` reports also keep `message_id`, `target_name` and `target_photo` (`public.submit_report`, used by the server; `report_user` stays for older apps). Since `20261105120000`, `private.delete_old_reports()` (cron `delete-old-reports`, daily 19:10 UTC) removes reports older than 12 months, and the sign-up and token hooks refuse with `google_only:` instead of `school_beta_only:` once `public_open` is true (`private.refusal_message()`).

- All `user_*` tables have RLS enabled; folders/cards permit member reads and card writes only for owners/editors; `anon` has no privileges on them (revoked per table in `20260827` and again for the user tables in `20261007120000`, which also stopped default privileges from granting `anon` on future tables/functions), `authenticated` lacks TRUNCATE/REFERENCES/TRIGGER, and the user RPCs are not executable by `anon`/`PUBLIC`. Collaboration RPCs check the existing school-beta gate and use `SECURITY DEFINER` with an empty search path and qualified names; execute is revoked from PUBLIC/anon.
- Removed over time: reference content tables (`dictionary`, `character_breakdowns_v2`, `book_vocabulary`, `mnemonics`) and `search_dictionary` (2026-10-03); `user_daily_progress` + `upsert_daily_progress` (nothing read them; XP/streaks were removed), `user_profiles.learned_cards` (legacy array mirror) and `user_profiles.last_activity` (never applied to client state) (2026-10-06); `user_learned_cards`, `append_learned_cards`, `replace_learned_cards` (folded into `user_card_progress.learned_at`) and `user_profiles.email` / `full_name` / `avatar_url` (auth PII duplicates) (2026-10-07); earlier cleanup (2026-08-27): `global_dictionary`, `character_breakdowns` (v1), `historical_dictionary`, `personal_vocabulary` + `personal_vocab_folders`, `user_progress`, `mnemonic_generation_queue`.
- Synced preferences were moved out of auth `user_metadata` into `user_profiles.settings` (20261005 backfills, 20261006 strips them from `user_metadata`).

---

## 🔄 Sync paths

`useCloudSyncFetch` pulls with **one** `get_sync_state` call (plus `since` for incremental pulls); `useCloudSyncSave` writes deltas: `upsert_card_progress` (changed cards, each carrying `learned_at` when learned) and a `save_profile_settings` call when settings changed (refused when another device saved since; the device then pulls, merges and saves again, at most three tries before the usual retry). Card RPC errors propagate (no direct-upsert fallback), so the changes stay dirty and retry.

**Pull checkpoint.** The sync slice persists `syncCheckpoint = { userId, cursor, srs, learned?, favorites? }`: the last pull's server cursor plus the SRS state known to be on the server (the upload-delta baseline; without it the first save after a cold load would re-upload every card outside the incremental pull). `favorites` is the saved-words list last known to be on the server, the starting point `mergeFavorites` uses so words saved or removed offline survive a cold start; a checkpoint from before it existed keeps the words of both lists once. Cleared on sign-out and account switch (absent means a full pull); a reset-epoch wipe clears everything except `favorites`.

**Learned.** `learnedCards: string[]` stays the store shape; only `srsRowMapping.ts` maps it to `learned_at` (`rowsToProgress` on pull, `srsDataToUpsert(…, learned)` on push). A card uploads when its SRS fields change, and a pass always changes them, so the flag rides with that record. Rows without `next_review_date` give a learned id and no SRSData.

**Conflicts (last write wins by review time).** `SRSData.lastReviewedAt` ↔ `reviewed_at` (mapped only in `srsRowMapping.ts`). The server keeps the newer review per card; on pull, `mergePulledSrsData` keeps the local card when its `lastReviewedAt` is strictly newer than the cloud row's (it then differs from the baseline, so the next save re-pushes it), otherwise takes the cloud row.

**Reset epoch.** `reset_user_learning_progress` stamps `progress_reset_at`; the resetting device records it (`progressResetSeen[userId]`, persisted in the learning slice). On every pull `applyProgressResetEpoch` wipes local progress from before an epoch newer than the stored one (cards reviewed after it survive), refetches in full if the pull was incremental, then merges. Folders are written directly (and only) by `flashcardService` (create/delete) and mirrored into the store by the caller; `get_sync_state` is the only read path (`userService.getFolders` re-reads them after a failed delete), and guest folders are uploaded once via `importFolders` on first sign-in.

## 🚚 Fetch Paths (reference content)

Client code never talks to the database for reference content — it goes through `src/services/` which resolve **pack-first** from static packs (`public/data/...`) cached in IndexedDB (`staticContentService`, keyed by manifest version with stale-version pruning):

- dictionary lookups → `public/data/dictionary/` shards
- character breakdowns → `public/data/breakdowns/` shards
- course vocabulary → `public/data/vocabulary/` book packs
- course examples → `public/data/course-examples/`
- memory hooks → `public/data/memory-hooks/` book packs
- parts index (breakdown "Sound family" + "Appears in" cards) → `public/data/relations/parts.json`, `parents` (part → characters built from it, sound-alikes first with `=` `~` `≈` grade marks) + `phonetic` (character → its sound part); learner pool = course ∪ levels, no pinyin/meaning/level in the pack — `npm run relations:build`
- character pronunciation (Taiwan-first readings: course reading, then CC-CEDICT "Taiwan pr.", variants `~`, other readings with an example word) → `public/data/pronunciation/pronunciation.json` (`npm run pronunciation:build`; then `relations:build`, whose sound grades use every reading)
- TOCFL character/word levels (TBCL 1–7 scale; HSK gap fill) → `public/data/levels/levels.json`, schema v2 (`npm run levels:build`)
- stroke data → `public/data/strokes/small/`, 1024 small shards (CDN fallback); the older 256 shards beside them serve app versions from before 2026-12-18 until removed

In-memory caches (`src/utils/cache.ts`) dedupe repeated lookups; `requestTiming` instruments data calls.

## 🚀 Applying the 2026-10 migrations (order matters)

Verified locally with `supabase db reset` (all migrations replay on a fresh Postgres) plus a signup and client-RPC run against the local stack.

0. `20261007120000` (hardening, abuse limits, `reviewed_at` LWW, reset epoch, server-stamped `updated_at`) is additive and backwards compatible in both directions: apply it before or after the client that sends `reviewed_at` / reads `progress_reset_at` (until it is applied the client simply gets no LWW protection and no reset epoch). Existing rows are untouched (constraints are `NOT VALID`; `reviewed_at` is backfilled from `last_updated`).
0a. `20261031120000_close_write_gaps` (not yet applied): drops the dashboard-only anonymous upload policy on `vocabulary-audio`, revokes direct `user_card_progress` writes (the RPC is the only write path), makes `upsert_card_progress` ignore saves reviewed before `progress_reset_at`, and clears `settings.grammarProgress` on reset. Backward compatible with the live client; staging first. `supabase/tests/fsrs_review_history.sql` covers it.
0b. `20261007130000` (`delete_my_account`, `export_my_data`) is purely additive (two new functions); apply it before shipping the client that shows the Settings "Account" section, otherwise those buttons surface an error.
1. `20261004` (signup trigger + FK cascade) and `20261005` (additive: `settings`, `get_sync_state`) — safe any time; apply `20261005` **before** deploying the client.
2. Deploy the client that calls `get_sync_state`.
3. `20261006` (contract: drops the legacy array, `last_activity`, daily progress, strips `user_metadata`) — only after old tabs/PWAs have updated; an old client reads the dropped columns.
4. `20261007140000` (`learned_at`, `user_learned_cards` + its RPCs dropped, profile PII columns dropped) is **not** compatible with the previous client in either direction (the old client calls the dropped RPCs and reads `get_sync_state().learned`): ship it together with the matching client; an old open tab/PWA errors on save until it updates. It aborts (rolling back) if any learned card would be left without `learned_at`. Verified locally by restoring a production backup onto the previous schema and applying it; one row predating the NOT VALID SRS CHECK (interval out of range) is clamped because Postgres re-checks that constraint on UPDATE.

## Review history and daily planning

`user_review_events` stores immutable observations: `(user_id, event_id)` primary key, `card_id`, client `reviewed_at`, server `created_at`, and a bounded JSON payload containing source/session, recall quality, active answer time and whether scheduling advanced. Since `20261101120100` the payload no longer stores `before`/`after` card snapshots (nothing read them; they were most of each row): `append_review_events` drops them from whatever a client sends, and `get_sync_state` drops them from rows stored earlier. The account export still returns stored rows in full. An owner/server-time index supports incremental pulls. Owner SELECT policy and the restrictive school-beta policy apply; since `20261106120000` clients have no INSERT grant either (only `append_review_events` writes). Account deletion cascades, progress reset clears history, and account export includes it.

The device persists the upload outbox separately from history; retries acknowledge exact event IDs. Daily plans and lesson batches are account-scoped local state. A daily plan survives closing/reloading and is reconstructed from synced daily attempts on another device; its active timer excludes background time. Scheduled recall uses FSRS at 90% target retention. Immediate quizzes and optional tricky-word replays remain observations without an extra interval advance. Small lesson batches share their pinned words with the following quiz.


## Profile media storage (migration pending owner application)

`20261018120000_profile_media.sql` adds the private `profile-media` bucket (WebP only,
10 MiB maximum per object). It is not applied by this change. SELECT / INSERT /
UPDATE / DELETE policies on `storage.objects` require the first folder to equal
`auth.uid()`; UPDATE checks both the existing and replacement row. Objects use
`<uid>/avatar.webp` and `<uid>/cover.webp`. The browser resizes avatars to a 256px
centre-crop and covers to at most 1600px wide before uploading. Display uses
one-hour signed URLs, held in memory and refreshed after 50 minutes. No public
URLs or signed URLs are persisted in profile settings. Older rows default to an
empty display name (auth-name fallback), blue initials, ink cover, and no uploads.
Account deletion removes both photos through the Storage API before calling
`delete_my_account` (SQL cannot delete Storage files); failures never block
deletion. `scripts/dev/purgeOrphanProfileMedia.ts` (service-role key, dry run by
default, `--apply` to delete) removes photo folders whose account is gone.

## Inactive account cleanup

`20261023120000_inactive_account_cleanup.sql` enables `pg_cron` and schedules
`delete-inactive-accounts` daily at 19:00 UTC (03:00 Taiwan). It deletes, at most
500 per run, auth users whose newest activity is older than 12 months, cascading
to every user table (Terms §5, Privacy §6). Activity = newest of account creation,
last sign-in, `auth.sessions.updated_at` (token refresh), `user_profiles.updated_at`,
`user_card_progress.last_updated` and `user_review_events.created_at`. Emails in
`private.beta_owner_emails` or `private.full_course_access_emails` are exempt.
Dry run: `select * from private.inactive_accounts();`. Both functions are private
and not executable by `anon`/`authenticated`. No warning email is sent yet (no
custom SMTP). Run the orphan-photo script after cleanups.

## Live folder collaboration (migrations `20261027120000`–`20261028120001`)

Collaboration is available only to beta-approved accounts. The existing signup,
token and PostgREST gates and restrictive `school_beta_access` policies remain
unchanged; the same restrictive policy applies to `folder_members`.

- `folder_members`: `(folder_id, user_id)` primary key, cascading FKs to
  `user_folders` and `auth.users`, `role` (`owner`/`editor`/`viewer`), `created_at`, and a
  user-ID index. Existing folders receive an owner membership; new folders get
  one through `user_folders_add_owner` / `add_folder_owner()`.
- `user_folders.invite_code`: unique nullable URL-safe code, 10–16 characters.
  Members **may read and re-share** this link. Only the owner can create,
  rotate or clear it. Folder ownership cannot be transferred.
- `private.my_folder_ids()` is a stable definer helper returning the current
  caller's memberships. Policy scalar subqueries evaluate it once per statement
  and avoid recursive membership/folder RLS.
- `folder_members_select_member` lets members list their folder's membership
  rows. `folder_members_delete_non_owner` lets viewers/editors leave and owners remove
  non-owners. Owners cannot leave; clients have no INSERT/UPDATE grant.
- The eight old `Users can … their own folders/flashcards` policies are replaced
  with `user_folders_{select_member,insert_owner,update_owner,delete_owner}` and
  `user_flashcards_{select_member,insert_member,update_member,delete_member}`.
  Members read shared folders; owners/editors may add/edit/delete cards; folder metadata
  and deletion remain owner-only. Membership is required even for creator-owned cards inside a folder; leaving
  or removal revokes live card reads and writes, including privileged exports.
- `user_flashcards.folder_id` now uses **ON DELETE CASCADE**: deleting a folder
  deletes every card in it for everyone. `protect_flashcard_creator()` forbids
  changing a card's creator and allows only that creator to move it.
- `enforce_folder_member_cap()` serializes membership inserts on the folder row
  and caps membership at 20, including the owner. `enforce_folder_card_cap()`
  serializes inserts and moves into a folder and caps cards at 2000. Existing
  per-creator 5000-card limits stay in place. Corresponding triggers:
  `folder_members_cap`, `user_flashcards_folder_cap`,
  `user_flashcards_protect_creator`, `user_folders_protect_owner`.
- Authenticated-only definer RPCs with empty search paths and explicit beta
  checks: `create_folder_invite(uuid)` rotates/returns a 12-character code;
  `clear_folder_invite(uuid)` revokes it; `get_folder_invite(text)` returns name,
  colour, owner display name, card/member counts and membership status;
  `join_folder(text)` joins idempotently as a viewer; `set_folder_member_role`
  allows owners to grant/revoke edit access; `remove_folder_member(uuid,uuid)`
  removes a non-owner; `list_folder_members(uuid)` returns member profile names
  and avatar palette colours to members only.
- `get_sync_state(timestamptz)` retains its SRS/profile/cursor JSON contract,
  includes member folders with additive `role`, `ownerId`, `memberCount`,
  `inviteCode` fields. Flashcards are fetched separately under RLS: full pulls
  on focus, folder-only pulls on opening a shared folder (30-second success
  throttle). Concurrent pulls for the same scope share one request; failed pulls
  remain retryable. Membership role changes do not reload card content.
  `export_my_data()` is explicitly replaced with the same own-data-only
  behavior: other creators' cards are never exported.
- No realtime subscriptions. SRS remains per account and card ID. Guest folder
  imports exclude editor/member folders.

Apply the sharing migrations in order with `supabase db push` when provisioning
another database. `20261028120001_folder_access_revocation.sql` adds the
membership checks for live card reads and exports after the original sharing
migration; previously applied migration files are not replayed by a push.
