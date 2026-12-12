import { prefetchTabScreen } from './components/tabScreenRegistry';
import { tabFromPathname } from './routes';

export const loadAppShell = () => import('./AppShell');

/** The same test `index.html` uses to hide the prerendered page: this browser holds a saved sign-in. */
function hasSavedSignIn(): boolean {
  try {
    return Object.keys(localStorage).some((key) => /^sb-.+-auth-token$/.test(key));
  } catch {
    return false; // Storage is blocked: the sign-in check decides, as before.
  }
}

let warmed = false;

/**
 * A returning learner gets the workspace next, so its code downloads alongside the sign-in check
 * instead of after it. Before this, the sign-in library, the shell and the first tab were found
 * one at a time, each only once the one before had arrived: three round trips on a slow connection.
 * A visitor without a saved sign-in downloads nothing extra.
 */
export function warmWorkspace(pathname: string): void {
  if (warmed || !hasSavedSignIn()) return;
  warmed = true;
  // A failed download here is not an error yet: the screen asks again when it is really needed.
  void loadAppShell().catch(() => {});
  // A bare address usually opens Learn (the tab the learner left on is not known this early).
  void prefetchTabScreen(tabFromPathname(pathname) ?? 'path').catch(() => {});
}
