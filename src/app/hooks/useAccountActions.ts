import { useCallback } from 'react';
import { authService } from '../../services/authService';
import { removeAllProfileMedia } from '../../services/profileMedia';
import { forgetAllReminders } from '../../services/reminderService';
import { userService } from '../../services/userService';
import { forgetStudyTogether } from '../../features/social';
import { useAppStore } from '../../store/useAppStore';
import { downloadJsonFile } from '../../utils/browser/downloadFile';
import { debugLogger } from '../../utils/debug/debugLogger';
import { forgetSurveyRecords } from '../../utils/survey/surveyRecord';

/** Local calendar date as YYYY-MM-DD (en-CA), so the filename matches the user's day. */
function localDateStamp(): string {
  return new Date().toLocaleDateString('en-CA');
}

/**
 * Account-level actions behind Settings → Account. Both reject on failure so
 * the calling dialog can show the error.
 */
export function useAccountActions() {
  const exportData = useCallback(async () => {
    const data = await userService.exportMyData();
    downloadJsonFile(`rongwaps-data-${localDateStamp()}.json`, data);
  }, []);

  /**
   * Deletes the account server-side, then drops everything cached for it on
   * this device and reloads into the sign-in screen. The reload also
   * discards in-memory sync state that still points at the deleted user.
   */
  const deleteAccount = useCallback(async () => {
    const userId = useAppStore.getState().currentUser?.id;
    if (userId) {
      // Never block deletion on photos; scripts/dev/purgeOrphanProfileMedia.ts sweeps leftovers.
      await removeAllProfileMedia(userId).catch((error) => debugLogger.warn('Auth', 'Profile photo removal failed:', error));
    }
    // Study reminders live on the site's server, not in the database: removed first, while the session still works.
    await forgetAllReminders();
    await userService.deleteMyAccount();
    // Study together keeps class chat lines outside the database. Only after the deletion worked (a failed one keeps
    // everything), over the connection that is still open; never blocks the rest.
    await forgetStudyTogether().catch(() => {});

    try {
      // The user no longer exists server-side; only the local session is left to drop.
      await authService.logout('local');
    } catch (error) {
      debugLogger.warn('Auth', 'Local sign-out after account deletion failed:', error);
    }

    if (userId) forgetSurveyRecords(userId);
    useAppStore.getState().resetAccountScopedState();
    useAppStore.setState({ lastActiveUserId: null, localFlashcards: [], progressResetSeen: {}, currentUser: null });
    await useAppStore.persist.clearStorage();
    window.location.replace('/');
  }, []);

  return { exportData, deleteAccount };
}
