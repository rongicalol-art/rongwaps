import { createContext, useContext, type ReactNode } from 'react';

/**
 * The study-together button (faces, with the unread chat bubble) that every app header carries. The app shell
 * provides it once; `StickyWorkspaceHeader` and the full-screen `ScreenHeader` variants place it themselves, so no
 * screen adds its own copy and a new screen gets it without asking. Widgets can't import features, hence a slot.
 */
const HeaderSocialContext = createContext<ReactNode>(null);

export const HeaderSocialProvider = HeaderSocialContext.Provider;

/** The header's social button: `slot` replaces it (a node) or hides it (`false`); otherwise the app's, when `byDefault`. */
export function useHeaderSocial(slot: ReactNode | false | undefined, byDefault: boolean): ReactNode {
  const app = useContext(HeaderSocialContext);
  if (slot === false) return null;
  return slot ?? (byDefault ? app : null);
}
