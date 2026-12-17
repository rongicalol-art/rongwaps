import { turnOffReminders } from '../services/reminderService';
import { useSyncExternalStore, useState, useCallback } from 'react';
import type { User } from '@supabase/supabase-js';
import { authService } from '../services/authService';
import { getSupabase } from '../services/supabaseClient';
import { useAppStore, UserSnapshot } from '../store/useAppStore';
import { saveToCloudNow } from '../utils/sync/cloudSaveNow';
import { isKnownSignedOut } from '../utils/browser/savedSignIn';

let globalUser: User | null = null;
let globalHasFullCourseAccess = false;
let globalNeedsAgeCheck = false;
// A visitor with no saved sign-in is signed out for certain, so the landing page and its sign-in button
// do not wait for the sign-in library to download and say so. Everyone else waits for the check.
let globalIsLoading = !isKnownSignedOut();
const listeners = new Set<() => void>();

// Safety net: if Supabase never responds, stop blocking the app 3s after its library is ready.
// The library downloads alongside the first screen (asked for here, at start-up), so a slow
// download does not count against the 3s and cannot flash the signed-out screen. A download that
// stalls outright stops blocking after 15s; the sign-in check still answers when it arrives.
let loadingTimeout: ReturnType<typeof setTimeout> | undefined;
function stopBlocking() {
  if (globalIsLoading) {
    globalIsLoading = false;
    listeners.forEach(listener => listener());
  }
}
const stalledDownloadTimeout = setTimeout(stopBlocking, 15_000);
void getSupabase().catch(() => {}).finally(() => {
  clearTimeout(stalledDownloadTimeout);
  loadingTimeout = setTimeout(stopBlocking, 3000);
});

function userToSnapshot(user: User | null): UserSnapshot | null {
  if (!user) return null;
  return {
    id: user.id,
    email: user.email,
    fullName: user.user_metadata?.full_name || user.user_metadata?.name,
    avatarUrl: user.user_metadata?.avatar_url || user.user_metadata?.picture,
    createdAt: user.created_at,
  };
}

let unsubscribeAuth: (() => void) | null = null;

function subscribe(callback: () => void) {
  listeners.add(callback);

  if (listeners.size === 1 && !unsubscribeAuth) {
    unsubscribeAuth = authService.onAuthStateChanged((user, hasFullCourseAccess, ageOk = true) => {
      clearTimeout(loadingTimeout);
      clearTimeout(stalledDownloadTimeout);
      const snapshot = userToSnapshot(user);
      const previous = useAppStore.getState().currentUser;
      // The sign-in library announces the same session again on every return to the tab and token refresh,
      // each time as a new object. Keep the objects we have unless the account or what we show of it changed,
      // so sync and the screens that depend on the user are not restarted for nothing.
      const sameUser = Boolean(globalUser && snapshot && previous && globalUser.id === snapshot.id
        && JSON.stringify(previous) === JSON.stringify(snapshot));
      if (!sameUser) globalUser = user;
      globalHasFullCourseAccess = Boolean(user && hasFullCourseAccess);
      globalNeedsAgeCheck = Boolean(user && !ageOk);
      globalIsLoading = false;
      if (!sameUser) useAppStore.getState().setCurrentUser(snapshot);
      listeners.forEach(listener => listener());
    });
  }

  return () => {
    listeners.delete(callback);
    if (listeners.size === 0 && unsubscribeAuth) {
      unsubscribeAuth();
      unsubscribeAuth = null;
    }
  };
}

export function useAuth() {
  const currentUser = useSyncExternalStore(subscribe, () => globalUser, () => globalUser);
  const hasFullCourseAccess = useSyncExternalStore(subscribe, () => globalHasFullCourseAccess, () => globalHasFullCourseAccess);
  const initialLoading = useSyncExternalStore(subscribe, () => globalIsLoading, () => globalIsLoading);
  /** A public account signed in but not past the age step: the app shows the age step instead of the workspace. */
  const needsAgeCheck = useSyncExternalStore(subscribe, () => globalNeedsAgeCheck, () => globalNeedsAgeCheck);
  const [isAuthActionLoading, setIsAuthActionLoading] = useState(false);

  const loginWithGoogle = useCallback(async () => {
    setIsAuthActionLoading(true);
    try {
      await authService.loginWithGoogle();
    } finally {
      setIsAuthActionLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    setIsAuthActionLoading(true);
    try {
      await saveToCloudNow();
      // Reminders belong to the account: this device stops getting them (needs the session, so before signing out).
      await turnOffReminders();
      await authService.logout();
      // The next sign-in starts from a full pull; the baseline is not trusted across sessions.
      useAppStore.getState().setSyncCheckpoint(null);
    } finally {
      setIsAuthActionLoading(false);
    }
  }, []);

  return {
    currentUser,
    hasFullCourseAccess,
    needsAgeCheck,
    isLoading: initialLoading,
    isAuthActionLoading,
    loginWithGoogle,
    logout,
  };
}
