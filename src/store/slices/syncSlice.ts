import type { SRSData } from '../../utils/srs/srsEngine';

/**
 * Where the last successful pull for one user left off: the server cursor and
 * the SRS state known to be on the server (the upload delta baseline). Both
 * are persisted — a cursor without its baseline would make the first save
 * after a cold load re-upload every card that was not part of the incremental
 * pull. Scoped to a user so another account never inherits it.
 */
export interface SyncCheckpoint {
  userId: string;
  cursor: string | null;
  srs: Record<string, SRSData>;
  /** Cards the server is known to hold as learned. Absent on checkpoints from older versions: the next save then sends every learned mark once. */
  learned?: string[];
  /**
   * The saved-words list last known to be on the server: the starting point for merging saved words (see
   * `mergeFavorites`), kept so words saved or removed offline survive a cold start. Absent on checkpoints from
   * older versions and for accounts whose settings were never saved.
   */
  favorites?: string[];
  /** The lesson choice last known to be on the server, so a pull can tell another device's new choice from this device's own old one (see `lessonChoiceSync`). */
  lessonChoice?: LessonChoice;
  /** Another device's newer choice, kept until the practice open here closes. */
  waitingLessonChoice?: LessonChoice;
}

/** What the account stores of the lessons being studied: the book and its lesson numbers. The parts stay on the device. */
export interface LessonChoice {
  activeBookId: number;
  selectedLessons: number[];
}

export interface SyncState {
  lastCloudUpdate: string | null;
  setLastCloudUpdate: (ts: string | null) => void;
  syncStatus: 'idle' | 'syncing' | 'error' | 'success';
  setSyncStatus: (status: SyncState['syncStatus']) => void;
  syncError: string | null;
  setSyncError: (error: string | null) => void;
  syncCheckpoint: SyncCheckpoint | null;
  setSyncCheckpoint: (checkpoint: SyncCheckpoint | null) => void;
  /**
   * The last write of this store to the device (IndexedDB) failed: private
   * mode, storage full or evicted. Progress lives only in memory until a
   * write succeeds again. Runtime-only and device-scoped: never persisted and
   * not reset on account switch. Owned by `useAppStore`'s persist writer.
   */
  localSaveFailed: boolean;
}

/** Cloud-sync status values, for consumers that render the sync surface. */
export type SyncStatus = SyncState['syncStatus'];

type SetState = (partial: Partial<SyncState> | ((state: SyncState) => Partial<SyncState>)) => void;

export function createSyncSlice(set: SetState): SyncState {
  return {
    lastCloudUpdate: null,
    setLastCloudUpdate: (ts) => set({ lastCloudUpdate: ts }),
    syncStatus: 'idle',
    setSyncStatus: (status) => set({ syncStatus: status }),
    syncError: null,
    setSyncError: (error) => set({ syncError: error }),
    syncCheckpoint: null,
    setSyncCheckpoint: (checkpoint) => set({ syncCheckpoint: checkpoint }),
    localSaveFailed: false,
  };
}

/** Persisted slices owned by this domain. */
export const SYNC_PERSISTED_KEYS = ['syncCheckpoint'] as const;

/** Keys this domain clears when the signed-in account changes. */
export const SYNC_ACCOUNT_SWITCH_DEFAULTS = {
  lastCloudUpdate: null,
  // Sync status and its user-facing message describe the previous account's
  // last attempt; the new account must not inherit its error banner.
  syncStatus: 'idle',
  syncError: null,
  // The pull cursor and upload baseline belong to the previous account.
  syncCheckpoint: null,
};
