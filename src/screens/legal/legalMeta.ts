import { interfaceLocale } from '../../utils/interfaceText';

/** Shared facts the legal pages state; change them here, not in the prose. */
export const LEGAL_CONTACT_EMAIL = 'rongicalol@gmail.com';

/** ISO date the current Terms and Privacy Policy take effect. */
export const LEGAL_EFFECTIVE_DATE = '2026-12-15';

/**
 * The day friends, private messages and the long class chat turned on (the 2026-11-21 privacy update). It stays put
 * when later privacy updates move LEGAL_EFFECTIVE_DATE; shared/lobby.ts and the database keep the same day.
 */
export const SOCIAL_UPDATE_DATE = '2026-11-21';

export interface LegalUpdate {
  /** The changed pages; Read opens the first, and each links the others. */
  pages: readonly ('terms' | 'privacy')[];
  /** Two short sentences at most (the full text is one tap away): what changes, and what the learner controls. */
  summary: string;
  /** Accounts created from this ISO date accepted the new text at sign-up, so they never see the notice. */
  acceptedFrom?: string;
}

/**
 * A meaningful Terms/Privacy change (Terms §18, Privacy §12). Publish the new
 * text together with a LEGAL_EFFECTIVE_DATE at least 7 days after the deploy
 * and a summary here; signed-in users then see a banner until 30 days after it
 * takes effect. Keep null when nothing meaningful changed.
 */
export const LEGAL_UPDATE: LegalUpdate | null = {
  pages: ['privacy'],
  summary: 'You can turn on an evening study reminder. If you do, we keep that device’s push address and your week of reminders until you turn it off.',
  acceptedFrom: '2026-12-15',
};

/** Shown beside the effective date: accounts made since sign-up opened are bound from sign-up. */
export const LEGAL_NEW_ACCOUNTS_NOTE = 'new accounts from sign-up';

const NOTICE_AFTER_EFFECTIVE_MS = 30 * 24 * 60 * 60 * 1000;

const effectiveAt = (iso: string) => Date.parse(`${iso}T00:00:00+08:00`);

/** Shown until 30 days after the change, and only to accounts made before they accepted it (at sign-up or the date). */
export function isLegalUpdateCurrent(effectiveIso: string, now = Date.now(), accountCreatedAt?: string, acceptedFromIso = effectiveIso): boolean {
  const created = accountCreatedAt ? Date.parse(accountCreatedAt) : Number.NaN;
  if (Number.isFinite(created) && created >= effectiveAt(acceptedFromIso)) return false;
  return now < effectiveAt(effectiveIso) + NOTICE_AFTER_EFFECTIVE_MS;
}

/** "Takes effect November 14, 2026." before the date, "Took effect …" from it. */
export function legalEffectivePhrase(effectiveIso: string, now = Date.now()): string {
  return `${now < effectiveAt(effectiveIso) ? 'Takes' : 'Took'} effect ${formatLegalDate(effectiveIso)}.`;
}

/** "Dec 1": the date in the notice's title, which is in the learner's language. */
export function shortLegalDate(iso: string): string {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString(interfaceLocale('en-US'), { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

/** "October 23, 2026" — the date is a Taiwan calendar date, so no time zone shift. */
export function formatLegalDate(iso: string): string {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
}
