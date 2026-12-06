import { isIosDevice, isStandaloneDisplay } from '../utils/browser/pwaInstall';
import type { ReminderMessage } from '../utils/srs/reminderPlan';
import { authService } from './authService';

/**
 * Study reminders through Web Push: this browser's subscription, and the server's copy of the learner's plan
 * (`/api/reminders`, server/reminders/). The service worker shows each message (public/reminder-sw.js).
 */

/**
 * `ready`: can turn on here. `home-screen`: an iPhone or iPad in Safari, where only an app added to the Home Screen
 * may show notifications. `blocked`: notifications are refused for this site. `unsupported`: no Web Push here.
 */
export type ReminderSupport = 'ready' | 'home-screen' | 'blocked' | 'unsupported';

/** Set by `loadReminderSetup`: the server's public key once it answered, false where reminders can't work. */
let setup: { publicKey: string } | false | undefined;

/** Where this answers `unsupported` before `loadReminderSetup` has finished, reminders are simply not offered yet. */
export function reminderSupport(): ReminderSupport {
  if (typeof window === 'undefined') return 'unsupported';
  const pushable = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  if (isIosDevice() && !isStandaloneDisplay()) return 'home-screen';
  if (!pushable || !setup) return 'unsupported';
  return Notification.permission === 'denied' ? 'blocked' : 'ready';
}

/**
 * Finds out once whether reminders can work here: the app's service worker runs (none in development) and the
 * server has its key (none until the owner sets it). Asked on app start, so nobody is asked for notifications that
 * then can't arrive. A network failure is asked again next time.
 */
export async function loadReminderSetup(): Promise<boolean> {
  if (setup !== undefined) return Boolean(setup);
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    setup = false;
    return false;
  }
  const worker = await Promise.race([
    navigator.serviceWorker.ready.then(() => true),
    new Promise<false>((resolve) => { window.setTimeout(() => resolve(false), 10_000); }),
  ]);
  if (!worker) { setup = false; return false; }
  try {
    const response = await fetch('/api/reminders/key', { signal: AbortSignal.timeout(15_000) });
    const body = response.ok ? await response.json() as { publicKey?: unknown } : null;
    if (response.ok || response.status === 503) setup = typeof body?.publicKey === 'string' ? { publicKey: body.publicKey } : false;
  } catch { /* offline: asked again on the next start */ }
  return Boolean(setup);
}

async function api(method: 'POST' | 'DELETE', body: unknown): Promise<{ devices?: number }> {
  const token = await authService.getAccessToken();
  if (!token) throw new Error('Sign in to use reminders.');
  const response = await fetch('/api/reminders', {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`Reminders answered ${response.status}`);
  return response.json() as Promise<{ devices?: number }>;
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4)), (char) => char.charCodeAt(0));
}

/** The app's service worker, or null where none runs (development, a private window that refuses one). */
async function serviceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  return (await navigator.serviceWorker.getRegistration()) ?? null;
}

export type TurnOnResult = 'on' | 'blocked' | 'failed';

/**
 * Asks for permission, subscribes this browser and saves it with the plan. Call it straight from a tap: Safari
 * only asks when the request comes from one, so the permission question is the first thing it does.
 */
export async function turnOnReminders(plan: () => Promise<ReminderMessage[]>): Promise<TurnOnResult> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'failed';
  try {
    const registration = await serviceWorker();
    if (!registration || !setup) return 'failed';
    const { publicKey } = setup;
    const existing = await registration.pushManager.getSubscription();
    // A subscription made with another key (a key change on the server) can't receive ours.
    const sameKey = existing?.options.applicationServerKey
      && new Uint8Array(existing.options.applicationServerKey).join() === keyBytes(publicKey).join();
    if (existing && !sameKey) await existing.unsubscribe();
    const subscription = (sameKey ? existing : null)
      ?? await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
    await api('POST', { device: subscription.toJSON(), plan: await plan() });
    return 'on';
  } catch {
    return 'failed';
  }
}

/** Stops reminders on this browser (Settings, sign-out). Never throws: the server forgets a dead device by itself. */
export async function turnOffReminders(): Promise<void> {
  const subscription = await serviceWorker().then((registration) => registration?.pushManager.getSubscription() ?? null).catch(() => null);
  if (subscription) {
    await api('DELETE', { endpoint: subscription.endpoint }).catch(() => {});
    await subscription.unsubscribe().catch(() => false);
  }
}

/** Removes every device of the learner (the account is being deleted). */
export async function forgetAllReminders(): Promise<void> {
  await api('DELETE', {}).catch(() => {});
  const subscription = await serviceWorker().then((registration) => registration?.pushManager.getSubscription() ?? null).catch(() => null);
  await subscription?.unsubscribe().catch(() => false);
}

/** Whether this browser still holds a subscription (the learner may have reset notifications in the browser). */
export async function hasReminderSubscription(): Promise<boolean> {
  if (reminderSupport() !== 'ready' || Notification.permission !== 'granted') return false;
  const registration = await serviceWorker().catch(() => null);
  return Boolean(await registration?.pushManager.getSubscription().catch(() => null));
}

/** Replaces the learner's plan on the server; returns how many devices remind them (0: nothing was kept). */
export async function sendReminderPlan(plan: ReminderMessage[]): Promise<number> {
  return (await api('POST', { plan })).devices ?? 0;
}
