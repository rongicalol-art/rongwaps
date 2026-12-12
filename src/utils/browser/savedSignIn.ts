/**
 * What this browser can tell about sign-in before the sign-in library has downloaded.
 * `index.html` runs the same saved-sign-in test to choose between the prerendered page and the app.
 */

/** True or false when storage can be read; null when it is blocked and nothing is known. */
function readSavedSignIn(): boolean | null {
  try {
    return Object.keys(localStorage).some((key) => /^sb-.+-auth-token$/.test(key));
  } catch {
    return null;
  }
}

/** A sign-in is saved in this browser (it may have expired: the sign-in check still decides). */
export function hasSavedSignIn(): boolean {
  return readSavedSignIn() === true;
}

/**
 * Certainly signed out: nothing saved, and no sign-in arriving in the address (the way back from Google
 * carries it there). False whenever storage cannot be read, so the sign-in check decides as before.
 */
export function isKnownSignedOut(): boolean {
  if (typeof window === 'undefined' || readSavedSignIn() !== false) return false;
  return !/[#?&](access_token|refresh_token|code|error|error_code|error_description)=/.test(`${window.location.search}${window.location.hash}`);
}
