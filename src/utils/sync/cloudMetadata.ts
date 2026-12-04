import { normalizeProfileSettings, PROFILE_PERSISTED_KEYS, type ProfileSettings } from '../../store/slices/profileSlice';
import type { LessonPartSelectionMap } from '../../types/models';
import { lessonsToPartSelection } from '../lesson/lessonPartSelection';
import { GRAMMAR_PROGRESS_PERSISTED_KEYS } from '../../store/slices/grammarProgressSlice';
import type { GrammarProgress } from './cloudSyncTransforms';

/**
 * Owner of the "apply pulled cloud metadata to local state" rules.
 *
 * Metadata (favorites, selection) is only overwritten
 * from the cloud when the cloud is at least as new as local state, or on an
 * account switch — a plain card-delta pull must not clobber local changes
 * that are still inside the debounced save window. Account switches are
 * authoritative: missing cloud fields fall back to fresh-account defaults
 * instead of leaking the previous user's local values.
 *
 * Active tab and session resume points are device-local and no longer synced;
 * keys left in older profile rows are ignored.
 */

export type CharacterPreference = 'traditional' | 'simplified';

export interface CloudMetadataLocalState {
  activeBookId: number;
  selectedLessonParts: LessonPartSelectionMap;
  /** With `base`: saved words are merged, not replaced (see mergeFavorites). */
  favorites?: string[];
}

/**
 * Saved words from another device, merged with this device's unsaved changes. `base` is the list both started
 * from (the last copy known to be on the server): words this device added since stay, words it removed stay
 * removed, and everything else follows the cloud. An empty base keeps every word from both lists; without a
 * base the cloud list simply wins.
 */
export function mergeFavorites(base: string[] | null, local: string[] | undefined, cloud: string[]): string[] {
  if (!base || !local) return cloud;
  const before = new Set(base);
  const mine = new Set(local);
  const theirs = new Set(cloud);
  const removedHere = base.filter((id) => !mine.has(id));
  const addedHere = local.filter((id) => !before.has(id) && !theirs.has(id));
  if (!removedHere.length && !addedHere.length) return cloud;
  const gone = new Set(removedHere);
  return [...cloud.filter((id) => !gone.has(id)), ...addedHere];
}

export interface CloudMetadataPatch extends Partial<ProfileSettings> {
  favorites?: string[];
  activeBookId?: number;
  characterPreference?: CharacterPreference;
  selectedLessonParts?: LessonPartSelectionMap;
  selectedBooks?: number[];
}

export function stringArray(value: unknown): string[] | null {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
    ? value
    : null;
}

export function numberArray(value: unknown): number[] | null {
  return Array.isArray(value) && value.every((item) => typeof item === 'number')
    ? value
    : null;
}

/**
 * The next book id: cloud wins when present, account switches reset to book
 * 1, otherwise local state stands.
 */
function nextActiveBookId(
  metadata: Record<string, unknown>,
  local: CloudMetadataLocalState,
  isAccountSwitch: boolean,
): number {
  if (typeof metadata.activeBookId === 'number') return metadata.activeBookId;
  return isAccountSwitch ? 1 : local.activeBookId;
}

export function resolveCloudMetadataPatch(
  metadata: Record<string, unknown>,
  local: CloudMetadataLocalState,
  options: { isAccountSwitch: boolean; favoritesBase?: string[] | null },
): CloudMetadataPatch {
  const { isAccountSwitch } = options;
  const patch: CloudMetadataPatch = {};
  const profile = normalizeProfileSettings(metadata);
  for (const key of PROFILE_PERSISTED_KEYS) {
    if (isAccountSwitch || key in metadata) Object.assign(patch, { [key]: profile[key] });
  }

  const favorites = stringArray(metadata.favorites);
  if (favorites || isAccountSwitch) {
    patch.favorites = favorites && !isAccountSwitch
      ? mergeFavorites(options.favoritesBase ?? null, local.favorites, favorites)
      : favorites ?? [];
  }

  const activeBookId = nextActiveBookId(metadata, local, isAccountSwitch);
  if (activeBookId !== local.activeBookId) {
    patch.activeBookId = activeBookId;
  }

  if (isAccountSwitch) {
    patch.characterPreference = 'traditional';
  }

  const lessons = numberArray(metadata.selectedLessons);
  if (lessons || isAccountSwitch) {
    // Cloud lesson selections arrive as the legacy flat list; they convert
    // into the canonical per-book parts map for the active book (the only
    // book the derived lesson list ever applies to). Replacing this book's
    // entries matches the previous wholesale replace of the flat array.
    const otherBooks = Object.fromEntries(
      Object.entries(local.selectedLessonParts)
        .filter(([key]) => !key.startsWith(`${activeBookId}:`)),
    );
    patch.selectedLessonParts = {
      ...otherBooks,
      ...lessonsToPartSelection(activeBookId, lessons ?? []),
    };
  }

  const selectedBooks = numberArray(metadata.selectedBooks);
  if (selectedBooks || isAccountSwitch) {
    patch.selectedBooks = selectedBooks ?? [];
  }

  return patch;
}

/**
 * Grammar completion only grows (a full reset clears it via the reset epoch),
 * so it merges as a union on every pull, whichever side is newer: no device
 * loses completion that another device, or a save it never saw, recorded.
 * Returns only the keys that gain ids.
 */
export function mergeGrammarProgress(
  metadata: Record<string, unknown>,
  local: GrammarProgress,
): Partial<GrammarProgress> {
  const cloud = metadata.grammarProgress && typeof metadata.grammarProgress === 'object'
    ? metadata.grammarProgress as Record<string, unknown>
    : {};
  const patch: Partial<GrammarProgress> = {};
  for (const key of GRAMMAR_PROGRESS_PERSISTED_KEYS) {
    const known = new Set(local[key]);
    const added = (stringArray(cloud[key]) ?? []).filter((id) => !known.has(id));
    if (added.length > 0) patch[key] = [...local[key], ...new Set(added)];
  }
  return patch;
}

/**
 * Guest -> account migration: an account that has never stored folders
 * server-side adopts the pre-login local list — but only when that list was
 * never synced to any account on this device, so a stale server-derived list
 * can never be uploaded as if it were guest data.
 */
export function resolveGuestFolderMigration<T extends { id: string }>(input: {
  isAccountSwitch: boolean;
  prePullFolders: T[];
  prePullFolderOwner: string | null;
  serverFolders: T[];
}): T[] {
  const { isAccountSwitch, prePullFolders, prePullFolderOwner, serverFolders } = input;
  if (
    !isAccountSwitch
    || serverFolders.length > 0
    || prePullFolders.length === 0
    || prePullFolderOwner !== null
  ) {
    return [];
  }

  return prePullFolders;
}
