import { useCallback, useEffect, useRef, type MutableRefObject } from 'react';
import type { User } from '@supabase/supabase-js';
import type { UserSnapshot } from '../store/slices/authSlice';
import { debugLogger } from '../utils/debug/debugLogger';
import { learnedOnlyDelta } from '../utils/srs/srsRowMapping';
import { useAppStore } from '../store/useAppStore';
import { userService } from '../services/userService';
import {
  checkpointForUser,
  createCloudSyncFingerprint,
  createSingleFlightSaveCoordinator,
  getNextAutoSaveDelay,
  getNextCloudSyncBackoff,
} from '../utils/sync/cloudSyncQueue';
import { knownAfterSave, lessonChoiceToSave } from '../utils/sync/lessonChoiceSync';
import { registerCloudSave } from '../utils/sync/cloudSaveNow';
import { getSelectedLessonIds } from '../utils/lesson/lessonPartSelection';
import {
  buildMetadataPayload,
  computeSrsDelta,
  hasMetadataChanged,
  AUTO_SAVE_TRIGGER_SLICES,
  type CloudSaveSnapshot,
} from '../utils/sync/cloudSyncTransforms';

/** A settings save refused this many times in a row (another device keeps saving) waits for the next retry. */
const SETTINGS_SAVE_ATTEMPTS = 3;

interface SaveCoordinator {
  request: () => Promise<void>;
}

export interface UseCloudSyncSaveOptions {
  currentUser: User | null;
  persistedOwnerRef: MutableRefObject<string | null>;
  lastSyncedSettingsRef: MutableRefObject<Record<string, unknown> | null>;
  hasFetchedForUserRef: MutableRefObject<string | null>;
  /** Pulls and merges the cloud copy; a save runs it first when another device changed the settings. */
  pullRef: MutableRefObject<(() => Promise<boolean>) | null>;
}

export function useCloudSyncSave({
  currentUser,
  persistedOwnerRef,
  lastSyncedSettingsRef,
  hasFetchedForUserRef,
  pullRef,
}: UseCloudSyncSaveOptions) {
  const coordinatorRef = useRef<SaveCoordinator | null>(null);
  const performSaveRef = useRef<(snapshot: CloudSaveSnapshot, owner: UserSnapshot) => Promise<void>>(async () => {});
  const syncTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveBackoffMsRef = useRef(0);
  const autoSaveDirtySinceRef = useRef<number | null>(null);

  const performSave = useCallback(async (snapshot: CloudSaveSnapshot, owner: UserSnapshot) => {
    const { store, userId, deltaSrsData } = snapshot;
    const coordinator = coordinatorRef.current;
    const isCurrent = () => coordinatorRef.current === coordinator && coordinator !== null
      && useAppStore.getState().currentUser === owner && persistedOwnerRef.current === userId;
    if (!isCurrent()) return;
    const authorization = await userService.getSyncAuthorization(userId);
    if (!isCurrent()) return;
    await userService.syncReviewEvents(store.pendingReviewEvents, authorization);
    if (!isCurrent()) return;
    useAppStore.getState().acknowledgeReviewEvents(store.pendingReviewEvents.map(event => event.id));
    const learnedOnly = learnedOnlyDelta(store.learnedCards, checkpointForUser(store.syncCheckpoint, userId)?.learned, deltaSrsData);
    await userService.syncCardProgress(deltaSrsData, store.learnedCards, authorization, learnedOnly);
    if (!isCurrent()) return;
    // Re-read: a pull may have advanced the checkpoint while this save ran.
    const checkpoint = checkpointForUser(useAppStore.getState().syncCheckpoint, userId);
    if (checkpoint) {
      useAppStore.getState().setSyncCheckpoint({
        ...checkpoint,
        srs: { ...checkpoint.srs, ...deltaSrsData },
        learned: [...new Set([...(checkpoint.learned ?? []), ...store.learnedCards])],
      });
    }

    const payload = (state: typeof store) => ({
      ...buildMetadataPayload(state),
      ...lessonChoiceToSave(state, checkpointForUser(state.syncCheckpoint, userId)),
    });
    let settings = payload(store);
    // Settings are stored as one object, so the server takes a copy only while nobody saved since this device last
    // looked. Refused: pull and merge the other device's copy (saved words, progress), then upload the merged result.
    for (let attempt = 1; hasMetadataChanged(lastSyncedSettingsRef.current, settings); attempt += 1) {
      const seenAt = useAppStore.getState().lastCloudUpdate;
      const result = await userService.syncSettings(settings, seenAt, authorization);
      if (!isCurrent()) return;
      if (!result.saved) {
        if (attempt >= SETTINGS_SAVE_ATTEMPTS) throw new Error('Settings keep changing on another device; retrying later.');
        // The pull merges only a copy newer than the one this device last saw. A server copy that is not newer but
        // still different (a restored backup) is merged too: forget the stamp so the pull treats it as new.
        if (seenAt && result.updatedAt && Date.parse(result.updatedAt) <= Date.parse(seenAt)) {
          useAppStore.getState().setLastCloudUpdate(null);
        }
        if (!await pullRef.current?.() || !isCurrent()) throw new Error('Settings changed on another device; retrying after a pull.');
        settings = payload(useAppStore.getState());
        continue;
      }
      // A pull that ran while this answer was on its way already saw a newer copy: don't move back to this one.
      const pulledAt = useAppStore.getState().lastCloudUpdate;
      if (result.updatedAt && pulledAt && Date.parse(result.updatedAt) < Date.parse(pulledAt)) return;
      lastSyncedSettingsRef.current = settings;
      const synced = checkpointForUser(useAppStore.getState().syncCheckpoint, userId);
      if (synced) useAppStore.getState().setSyncCheckpoint({
        ...synced,
        favorites: settings.favorites,
        ...knownAfterSave(settings, synced),
      });
      // Server time, never this device's clock: the pull compares it with the
      // profile's (server-stamped) updated_at to decide whose settings are newer.
      if (result.updatedAt) useAppStore.getState().setLastCloudUpdate(result.updatedAt);
      return;
    }
  }, [lastSyncedSettingsRef, persistedOwnerRef, pullRef]);

  performSaveRef.current = performSave;

  useEffect(() => {
    saveBackoffMsRef.current = 0;
    autoSaveDirtySinceRef.current = null;
    const owner = useAppStore.getState().currentUser;
    if (!currentUser || owner?.id !== currentUser.id) {
      coordinatorRef.current = null;
      autoSaveDirtySinceRef.current = null;
      return;
    }

    const userId = currentUser.id;
    const coordinator = createSingleFlightSaveCoordinator(
      () => {
        if (coordinatorRef.current !== coordinator || hasFetchedForUserRef.current !== userId
          || useAppStore.getState().currentUser !== owner) return null;
        const store = useAppStore.getState();
        return {
          fingerprint: createCloudSyncFingerprint(userId, {
            ...store,
            selectedLessons: getSelectedLessonIds(store.selectedLessonParts, store.activeBookId),
          }),
          value: {
            userId,
            store,
            deltaSrsData: computeSrsDelta(
              checkpointForUser(store.syncCheckpoint, userId)?.srs ?? null,
              store.srsData,
            ),
          },
        };
      },
      (snapshot) => performSaveRef.current(snapshot, owner),
    );
    coordinatorRef.current = coordinator;
    return () => {
      coordinatorRef.current = null;
      if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
    };
  }, [currentUser, hasFetchedForUserRef]);

  const requestSave = useCallback(async function save() {
    const owner = useAppStore.getState().currentUser;
    const coordinator = coordinatorRef.current;
    if (!currentUser || owner?.id !== currentUser.id || !coordinator
      || hasFetchedForUserRef.current !== currentUser.id) return;
    const isCurrent = () => useAppStore.getState().currentUser === owner && coordinatorRef.current === coordinator;
    const { setSyncStatus, setSyncError } = useAppStore.getState();
    setSyncStatus('syncing');
    try {
      await coordinator.request();
      if (!isCurrent()) return;
      saveBackoffMsRef.current = 0;
      autoSaveDirtySinceRef.current = null;
      setSyncStatus('success');
      setSyncError(null);
    } catch (error: unknown) {
      if (!isCurrent()) return;
      saveBackoffMsRef.current = getNextCloudSyncBackoff(saveBackoffMsRef.current, error);
      setSyncStatus('error');
      setSyncError("Couldn't save to the cloud. Your work is safe on this device — we'll retry.");
      if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
      syncTimeoutRef.current = setTimeout(() => {
        if (isCurrent()) void save().catch((retryError: unknown) => {
          debugLogger.error('Sync', 'Cloud save retry failed:', retryError);
        });
      }, saveBackoffMsRef.current);
      throw error;
    }
  }, [currentUser, hasFetchedForUserRef]);

  // Sign-out uploads unsaved changes first (useAuth): once signed out they could only wait on this device.
  useEffect(() => {
    if (!currentUser) return;
    registerCloudSave(requestSave);
    return () => registerCloudSave(null);
  }, [currentUser, requestSave]);

  useEffect(() => {
    if (!currentUser) return;
    const requestBestEffortSave = () => {
      void requestSave().catch((error: unknown) => {
        debugLogger.error('Sync', 'Background cloud save failed:', error);
      });
    };
    const handleVisibility = () => {
      if (document.visibilityState !== 'visible') requestBestEffortSave();
    };

    window.addEventListener('blur', requestBestEffortSave);
    window.addEventListener('pagehide', requestBestEffortSave);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('blur', requestBestEffortSave);
      window.removeEventListener('pagehide', requestBestEffortSave);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [currentUser, requestSave]);

  useEffect(() => {
    if (!currentUser) return;

    const scheduleDebouncedSave = () => {
      if (hasFetchedForUserRef.current !== currentUser.id) return;
      if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);

      const nowMs = Date.now();
      if (autoSaveDirtySinceRef.current == null) autoSaveDirtySinceRef.current = nowMs;

      syncTimeoutRef.current = setTimeout(() => {
        void requestSave().catch((error: unknown) => {
          debugLogger.error('Sync', 'Auto-save failed:', error);
        });
      }, getNextAutoSaveDelay({
        dirtySinceMs: autoSaveDirtySinceRef.current,
        nowMs,
        backoffMs: saveBackoffMsRef.current,
      }));
    };

    scheduleDebouncedSave();

    const unsubscribe = useAppStore.subscribe((state, previousState) => {
      for (const slice of AUTO_SAVE_TRIGGER_SLICES) {
        if (state[slice] !== previousState[slice]) {
          scheduleDebouncedSave();
          return;
        }
      }
    });

    return () => {
      unsubscribe();
      if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
    };
  }, [currentUser, hasFetchedForUserRef, requestSave]);

  return { requestSave };
}
