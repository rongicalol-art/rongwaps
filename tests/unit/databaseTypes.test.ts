import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Database } from '../../src/types/database';

/**
 * Drift guard for the hand-maintained `Database` type.
 *
 * `src/types/database.ts` is written by hand (there is no linked Supabase
 * project to run `supabase gen types` against here), so it can silently fall
 * behind the schema. `supabase/migrations/*.sql` is the source of truth; this
 * test derives the live table/function sets from those files and asserts both
 * they and the `Database` type agree with the literal lists below. Adding a
 * table or function to the schema therefore fails here — and fails the
 * typecheck too, because the compile-time assertions underneath reject a list
 * that does not match `Database`.
 */

const MIGRATIONS_DIR = resolve(process.cwd(), 'supabase', 'migrations');

/** Tables the migrations leave in `public` (post-drops). Keep in sync with the migrations. */
const EXPECTED_TABLES = [
  'challenges',
  'direct_messages',
  'direct_reads',
  'folder_members',
  'friend_adds',
  'profile_cards',
  'usernames',
  'user_blocks',
  'user_card_progress',
  'user_flashcards',
  'user_folders',
  'user_profiles',
  'user_review_days',
  'user_review_events',
] as const;

/** Functions the migrations leave in `public` (post-drops, overloads collapsed by name). */
const EXPECTED_FUNCTIONS = [
  'enforce_folder_member_cap', 'add_folder_owner', 'protect_folder_owner',
  'protect_flashcard_creator', 'enforce_folder_card_cap',
  'create_folder_invite', 'clear_folder_invite', 'get_folder_invite',
  'join_folder',
  'set_folder_member_role',
  'remove_folder_member', 'list_folder_members',
  'report_user', 'submit_report',
  'friend_people', 'add_friend', 'remove_friend', 'direct_inbox', 'send_direct_message', 'mark_direct_read', 'save_profile_card',
  'claim_username', 'set_username', 'set_findable', 'find_classmates',
  'create_challenge', 'challenge_card', 'accept_challenge_friend', 'record_lesson_test_answers', 'survey_due', 'submit_survey', 'take_speech_allowance', 'save_profile_settings',
  'append_review_events',
  'block_user',
  'confirm_age',
  'delete_my_account',
  'enforce_user_flashcard_cap',
  'export_my_data',
  'get_sync_state', 'get_sync_state_recent',
  'handle_new_user',
  'has_beta_access',
  'has_full_course_access',
  'require_school_beta_access',
  'reset_user_learning_progress',
  'submit_feedback',
  'touch_user_profile_updated_at',
  'upsert_card_progress',
] as const;

// Compile-time half: the literal lists must be exactly the Database keys, so a
// type edit without a list edit (or vice versa) is a type error, not just a
// runtime failure.
type DatabaseTable = keyof Database['public']['Tables'];
type DatabaseFunction = keyof Database['public']['Functions'];
type MissingTable = Exclude<(typeof EXPECTED_TABLES)[number], DatabaseTable>;
type ExtraTable = Exclude<DatabaseTable, (typeof EXPECTED_TABLES)[number]>;
type MissingFunction = Exclude<(typeof EXPECTED_FUNCTIONS)[number], DatabaseFunction>;
type ExtraFunction = Exclude<DatabaseFunction, (typeof EXPECTED_FUNCTIONS)[number]>;
const tablesMatchDatabase: [MissingTable, ExtraTable] extends [never, never] ? true : never = true;
const functionsMatchDatabase: [MissingFunction, ExtraFunction] extends [never, never] ? true : never = true;
void tablesMatchDatabase;
void functionsMatchDatabase;

/**
 * Table clauses sit between the verb and the object (`CREATE TABLE IF NOT
 * EXISTS`, `CREATE OR REPLACE FUNCTION`, `DROP TABLE IF EXISTS`).
 */
const MIGRATION_STATEMENTS: Record<
  `${'CREATE' | 'DROP'} ${'TABLE' | 'FUNCTION'}`,
  RegExp
> = {
  'CREATE TABLE': /\bCREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?/gi,
  'DROP TABLE': /\bDROP\s+TABLE\s+(?:IF\s+EXISTS\s+)?/gi,
  'CREATE FUNCTION': /\bCREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+/gi,
  'DROP FUNCTION': /\bDROP\s+FUNCTION\s+(?:IF\s+EXISTS\s+)?/gi,
};

const PUBLIC_OBJECT = /^(?:"public"|public)\.(?:"([a-z_0-9]+)"|([a-z_0-9]+))/i;

/** Names of `public` objects a migration file creates or drops. */
function migrationObjects(
  sql: string,
  verb: 'CREATE' | 'DROP',
  object: 'TABLE' | 'FUNCTION',
): Set<string> {
  const statement = MIGRATION_STATEMENTS[`${verb} ${object}`];
  const names = new Set<string>();
  for (const head of sql.matchAll(statement)) {
    const rest = sql.slice(head.index + head[0].length);
    const target = PUBLIC_OBJECT.exec(rest);
    PUBLIC_OBJECT.lastIndex = 0;
    if (target) names.add((target[1] ?? target[2]).toLowerCase());
  }
  return names;
}

/** Replays every migration in filename order and returns the surviving public objects. */
function livePublicObjects(object: 'TABLE' | 'FUNCTION'): Set<string> {
  const files = readdirSync(MIGRATIONS_DIR).filter((name) => name.endsWith('.sql')).sort();
  const live = new Set<string>();
  for (const file of files) {
    const sql = readFileSync(resolve(MIGRATIONS_DIR, file), 'utf8');
    for (const name of migrationObjects(sql, 'CREATE', object)) live.add(name);
    for (const name of migrationObjects(sql, 'DROP', object)) live.delete(name);
  }
  return live;
}

function assertLiveSetMatches(expected: readonly string[], object: 'TABLE' | 'FUNCTION'): void {
  const live = livePublicObjects(object);
  const expectedList = [...expected].sort();
  const liveList = [...live].sort();
  const missing = expectedList.filter((name) => !live.has(name));
  const stale = liveList.filter((name) => !expected.includes(name));
  assert.deepEqual(
    { missing, stale },
    { missing: [], stale: [] },
    `Database ${object === 'TABLE' ? 'Tables' : 'Functions'} drifted from supabase/migrations ` +
      `(update src/types/database.ts, the EXPECTED list here, and docs/DATABASE_SCHEMA.md together)`,
  );
  assert.deepEqual(liveList, expectedList);
}

test('Database tables match the tables the migrations leave in public', () => {
  assertLiveSetMatches(EXPECTED_TABLES, 'TABLE');
});

test('private schema objects cannot be mistaken for a later public object', () => {
  assert.equal(migrationObjects('create table private.owners (email text); create function public.access_check() returns boolean;', 'CREATE', 'TABLE').size, 0);
});

test('Database functions match the functions the migrations leave in public', () => {
  assertLiveSetMatches(EXPECTED_FUNCTIONS, 'FUNCTION');
});
