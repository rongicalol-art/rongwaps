import { validReviewEvent, type ReviewEvent } from '../utils/srs/reviewEvents';
import { debugLogger } from '../utils/debug/debugLogger';
import { getSupabase } from './supabaseClient';
import { SRSData } from '../utils/srs/srsEngine';
import { rowsToProgress, srsDataToUpsert, learnedOnlyUpsert, type CardProgressRow } from '../utils/srs/srsRowMapping';
import type { CloudMetadataPayload } from '../utils/sync/cloudSyncTransforms';
import type { UserFolder } from '../types/models';
import type { Json } from '../types/database';

export type UserFolderRow = UserFolder;

/** Wire shape of the `get_sync_state` RPC (see 20261005 migration). */
interface SyncStateWire {
  cards: CardProgressRow[] | null;
  review_events?: ReviewEvent[] | null;
  /** Only on a full pull from a database with 20261122130000: a summary of the answers not sent one by one. */
  older_reviews?: unknown;
  cursor: string | null;
  profile: {
    updated_at: string | null;
    settings: Record<string, unknown> | null;
    /** Absent until the 20261007 migration is applied. */
    progress_reset_at?: string | null;
  } | null;
  folders: UserFolderRow[] | null;
}

/** Answer of a settings save: `saved` false means another device saved first (see `syncSettings`). */
export interface SettingsSaveResult {
  saved: boolean;
  /** The server's stamp: the new one when saved, the current one when refused. */
  updatedAt: string | null;
}

export interface UserSyncState {
  reviewEvents: ReviewEvent[];
  /** The server's summary of older answers (full pulls only); undefined from an older database. */
  olderReviews?: unknown;
  srsData: Record<string, SRSData>;
  learnedCards: string[];
  /** Synced preferences from `user_profiles.settings`; empty for a new account. */
  settings: Record<string, unknown>;
  folders: UserFolderRow[];
  /** Profile `updated_at`: last time settings were written from any device. */
  lastUpdated?: string;
  /** Epoch of the last server-side progress reset; undefined if never reset. */
  progressResetAt?: string;
  /**
   * True when the pull returned card rows. Lets the caller merge even when
   * the profile's updated_at is older — card updates don't touch it.
   */
  hasDelta: boolean;
  /**
   * Newest `last_updated` among the returned cards — a server-derived
   * watermark for incremental pulls. Undefined when no rows were returned.
   */
  cursor?: string;
}

/**
 * Incremental pulls restart slightly before the cursor. A row stamped before
 * the cursor can still become visible after a pull (its transaction committed
 * late), and re-sending the last couple of seconds is cheap and idempotent for the
 * merge.
 */
const PULL_OVERLAP_MS = 2_000;

/**
 * A full pull carries this many days of answers one by one; the device keeps 120 (REVIEW_KEEP_MS) and folds the
 * few days between into its archive itself, so the server's summary and the device's never count the same answer.
 */
const FULL_PULL_RECENT_DAYS = 125;

/** Largest array the card RPC accepts per call (enforced server-side). */
const RPC_BATCH_SIZE = 500;

/** A `since` past every row, so a pull returns only the profile. */
const PROFILE_ONLY_SINCE = '9999-01-01T00:00:00.000Z';

function overlapWindowStart(cursorIso: string): string {
  const cursorMs = new Date(cursorIso).getTime();
  return Number.isNaN(cursorMs) ? cursorIso : new Date(cursorMs - PULL_OVERLAP_MS).toISOString();
}

export const userService = {
  // Pin each sync operation to its starting account, even if Auth switches
  // sessions while a request or a multi-batch upload is in flight.
  getSyncAuthorization: async (userId: string): Promise<string> => {
    const supabase = await getSupabase();
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    if (data.session?.user.id !== userId) throw new Error('Account changed during sync.');
    return `Bearer ${data.session.access_token}`;
  },
  syncReviewEvents: async (events: ReviewEvent[], authorization: string) => {
    const supabase = await getSupabase();
    for (let i = 0; i < events.length; i += RPC_BATCH_SIZE) {
      const { error } = await supabase.rpc('append_review_events', { p_events: events.slice(i, i + RPC_BATCH_SIZE) as unknown as Json })
        .setHeader('Authorization', authorization);
      if (error) throw error;
    }
  },
  // Everything the sync layer needs in one round trip: card rows (learned
  // flags included), profile settings and folders. Pass { since } to fetch
  // only card rows at/after that ISO timestamp (bounded incremental pull);
  // omit for a full pull.
  getSyncState: async (options?: { since?: string; authorization?: string }): Promise<UserSyncState> => {
    const supabase = await getSupabase();
    const run = (recent: boolean) => {
      const p_since = options?.since ? overlapWindowStart(options.since) : null;
      // A full pull asks for recent answers in full and a summary of the rest.
      const request = recent
        ? supabase.rpc('get_sync_state_recent', { p_since, p_recent_days: FULL_PULL_RECENT_DAYS })
        : supabase.rpc('get_sync_state', { p_since });
      if (options?.authorization) request.setHeader('Authorization', options.authorization);
      return request;
    };
    let { data, error } = await run(!options?.since);
    // A database from before 20261122130000 does not have that function: ask the old way (it returns everything).
    if (error?.code === 'PGRST202' && !options?.since) ({ data, error } = await run(false));
    if (error) {
      debugLogger.error('Supabase', 'Error fetching sync state:', error);
      throw error;
    }

    const wire = data as unknown as SyncStateWire;
    const cards = wire.cards ?? [];
    const { srsData, learnedCards } = rowsToProgress(cards);

    return {
      srsData,
      learnedCards,
      reviewEvents: (wire.review_events ?? []).filter(validReviewEvent),
      olderReviews: wire.older_reviews ?? undefined,
      settings: wire.profile?.settings ?? {},
      folders: wire.folders ?? [],
      lastUpdated: wire.profile?.updated_at ?? undefined,
      progressResetAt: wire.profile?.progress_reset_at ?? undefined,
      hasDelta: cards.length > 0 || (wire.review_events?.length ?? 0) > 0,
      cursor: wire.cursor ?? undefined,
    };
  },

  // Save granular card progress through the batch RPC (server fills user_id
  // and last_updated from the JWT; last write wins by review time). Cards in
  // `learnedCards` carry `learned_at`. Errors propagate: the caller keeps the
  // changes dirty and retries.
  /** `learnedOnly`: cards whose learned mark changed without their schedule (see `learnedOnlyUpsert`). */
  syncCardProgress: async (srsData: Record<string, SRSData>, learnedCards: string[], authorization: string, learnedOnly: string[] = []) => {
    const learned = new Set(learnedCards);
    const upserts = [
      ...Object.entries(srsData).map(([cardId, data]) => srsDataToUpsert(data, cardId, learned.has(cardId))),
      ...learnedOnly.map(cardId => learnedOnlyUpsert(cardId)),
    ];
    const supabase = await getSupabase();
    for (let i = 0; i < upserts.length; i += RPC_BATCH_SIZE) {
      const { error } = await supabase.rpc('upsert_card_progress', {
        p_records: upserts.slice(i, i + RPC_BATCH_SIZE),
      }).setHeader('Authorization', authorization);
      if (error) {
        debugLogger.error('Supabase', 'upsert_card_progress failed:', error);
        throw error;
      }
    }
  },

  // Persist the synced preferences on the profile row (not auth user_metadata, which is embedded in every access
  // token), but only while the row is still the copy this device last saw (`expectedUpdatedAt`, the server stamp from
  // its last pull or save). Settings are one object, so a write based on an older copy would erase what another
  // device saved since. Not saved: the answer carries the server's current stamp; the caller pulls, merges, retries.
  syncSettings: async (
    settings: CloudMetadataPayload,
    expectedUpdatedAt: string | null,
    authorization: string,
  ): Promise<SettingsSaveResult> => {
    const supabase = await getSupabase();
    const { data, error } = await supabase
      .rpc('save_profile_settings', { p_settings: settings as unknown as Json, p_expected_updated_at: expectedUpdatedAt })
      .setHeader('Authorization', authorization);
    if (error) {
      debugLogger.error('Supabase', 'Error syncing settings:', error);
      throw error;
    }
    return { saved: data?.saved === true, updatedAt: typeof data?.updated_at === 'string' ? data.updated_at : null };
  },

  // Delete only learning progress. Saved words, custom folders, and custom cards
  // deliberately remain intact. Resolves to the reset epoch the server stamped
  // (null if it cannot be read back — the next pull then applies it instead).
  resetLearningProgress: async (userId: string): Promise<string | null> => {
    const authorization = await userService.getSyncAuthorization(userId);
    const supabase = await getSupabase();
    const { error } = await supabase.rpc('reset_user_learning_progress').setHeader('Authorization', authorization);
    if (error) {
      debugLogger.error('Supabase', 'Learning progress reset failed:', error);
      throw error;
    }
    try {
      return await userService.getProgressResetAt(authorization);
    } catch (readError) {
      debugLogger.warn('Supabase', 'Could not read back the progress reset epoch:', readError);
      return null;
    }
  },

  // The server's current reset epoch (profile-only pull). The resetting device
  // records it so it does not wipe its own fresh state on the next pull.
  getProgressResetAt: async (authorization?: string): Promise<string | null> => {
    const state = await userService.getSyncState({ since: PROFILE_ONLY_SINCE, authorization });
    return state.progressResetAt ?? null;
  },

  // The server's current folder list (profile-only pull; no card rows).
  getFolders: async (): Promise<UserFolderRow[]> =>
    (await userService.getSyncState({ since: PROFILE_ONLY_SINCE })).folders,

  // Everything stored about the signed-in user (profile, folders, custom
  // cards, SRS progress incl. learned flags) as one JSON object for download.
  exportMyData: async (): Promise<Json> => {
    const supabase = await getSupabase();
    const { data, error } = await supabase.rpc('export_my_data');
    if (error) {
      debugLogger.error('Supabase', 'exportMyData failed:', error);
      throw error;
    }
    return data;
  },

  // Permanently deletes the signed-in user's account and, by cascade, all
  // their rows. The caller must sign out locally afterwards.
  deleteMyAccount: async (): Promise<void> => {
    const supabase = await getSupabase();
    const { error } = await supabase.rpc('delete_my_account');
    if (error) {
      debugLogger.error('Supabase', 'deleteMyAccount failed:', error);
      throw error;
    }
  },
};
