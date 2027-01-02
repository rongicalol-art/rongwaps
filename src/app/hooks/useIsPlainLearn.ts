import { useLocation } from 'react-router';
import { useAppStore } from '../../store/useAppStore';

/** The Learn screen with nothing over it: the only place a pop-up may open by itself. `isBusy`: something of the shell's is open. */
export function useIsPlainLearn(isBusy: boolean): boolean {
  const { pathname } = useLocation();
  const isLessonWindowOpen = useAppStore((state) => state.isLessonWindowOpen);
  const isSocialOpen = useAppStore((state) => state.socialPanel !== null);
  // A folder invite or a classmate's challenge brought them here: that comes first.
  const isLinkOpen = /^\/(join|c)\//.test(pathname);
  return !isBusy && !isLessonWindowOpen && !isSocialOpen && !isLinkOpen;
}
