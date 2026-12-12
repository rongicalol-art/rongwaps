import assert from 'node:assert/strict';
import test from 'node:test';
import { hasSavedSignIn, isKnownSignedOut } from '../../src/utils/browser/savedSignIn';

type Scope = { window?: unknown; localStorage?: unknown };

/** Runs `check` in a browser-like scope with these storage keys and this address. */
function withBrowser(keys: string[] | 'blocked', address: { search?: string; hash?: string }, check: () => void) {
  const scope = globalThis as unknown as Scope;
  const before = { window: scope.window, localStorage: scope.localStorage };
  const storage = keys === 'blocked'
    ? new Proxy({}, { ownKeys: () => { throw new Error('storage is blocked'); } })
    : Object.fromEntries(keys.map((key) => [key, 'x']));
  scope.localStorage = storage;
  scope.window = { location: { search: address.search ?? '', hash: address.hash ?? '' } };
  try {
    check();
  } finally {
    scope.window = before.window;
    scope.localStorage = before.localStorage;
  }
}

test('saved sign-in: a new visitor is known to be signed out', () => {
  withBrowser(['rw-appearance'], {}, () => {
    assert.equal(hasSavedSignIn(), false);
    assert.equal(isKnownSignedOut(), true);
  });
});

test('saved sign-in: a returning learner waits for the sign-in check', () => {
  withBrowser(['sb-abcdefgh-auth-token'], {}, () => {
    assert.equal(hasSavedSignIn(), true);
    assert.equal(isKnownSignedOut(), false);
  });
});

test('saved sign-in: coming back from Google is not signed out, whichever way the sign-in arrives', () => {
  withBrowser([], { hash: '#access_token=abc&refresh_token=def' }, () => assert.equal(isKnownSignedOut(), false));
  withBrowser([], { search: '?code=abc' }, () => assert.equal(isKnownSignedOut(), false));
  withBrowser([], { search: '?error=access_denied&error_description=x' }, () => assert.equal(isKnownSignedOut(), false));
  // A sign-in half done (only the code check is saved) is still not a saved sign-in.
  withBrowser(['sb-abcdefgh-auth-token-code-verifier'], {}, () => assert.equal(hasSavedSignIn(), false));
});

test('saved sign-in: ordinary addresses do not look like a sign-in', () => {
  withBrowser([], { search: '?activity=quiz&lesson=3' }, () => assert.equal(isKnownSignedOut(), true));
  withBrowser([], { search: '?barcode=1' }, () => assert.equal(isKnownSignedOut(), true));
});

test('saved sign-in: blocked storage means nothing is known', () => {
  withBrowser('blocked', {}, () => {
    assert.equal(hasSavedSignIn(), false);
    assert.equal(isKnownSignedOut(), false);
  });
});
