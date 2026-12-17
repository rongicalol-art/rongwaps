import type { ReminderMessage } from '../types/reminders';
import { isIosDevice, isStandaloneDisplay } from '../utils/browser/pwaInstall';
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

/** The server's public key once it answered (`loadReminderSetup`); null where this browser has no Web Push at all. */
let setup: { publicKey: string } | null | undefined;

/** Where this answers `unsupported` before `loadReminderSetup` has succeeded, reminders are simply not offered yet. */
export function reminderSupport(): ReminderSupport {
  if (typeof window === 'undefined') return 'unsupported';
  const pushable = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  if (isIosDevice() && !isStandaloneDisplay()) return 'home-screen';
  if (!pushable || !setup) return 'unsupported';
  return Notification.permission === 'denied' ? 'blocked' : 'ready';
}

/**
 * Whether reminders can work here: the app's service worker runs (none in development) and the server has its key
 * (none until the owner sets it). Asked on app start, so nobody is asked for notifications that then can't arrive.
 * Only a browser without Web Push is settled for good; anything else is asked again on the next call.
 */
export async function loadReminderSetup(): Promise<boolean> {
  if (setup !== undefined) return Boolean(setup);
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    setup = null;
    return false;
  }
  const worker = await Promise.race([
    navigator.serviceWorker.ready.then(() => true),
    new Promise<false>((resolve) => { window.setTimeout(() => resolve(false), 10_000); }),
  ]);
  if (!worker) return false;
  try {
    const response = await fetch('/api/reminders/key', { signal: AbortSignal.timeout(15_000) });
    const body = response.ok ? await response.json() as { publicKey?: unknown } : null;
    if (typeof body?.publicKey === 'string') setup = { publicKey: body.publicKey };
  } catch { /* offline: asked again next time */ }
  return Boolean(setup);
}

export interface PlanAnswer {
  /** How many devices remind the learner (0: nothing was kept). */
  devices: number;
  /** Whether the plan replaced the stored one. */
  saved: boolean;
  /** The learner's evening hour, when the plan was refused for being written for another. */
  hour?: number;
}

async function post(path: '/api/reminders' | '/api/reminders/remove', body: unknown): Promise<PlanAnswer> {
  const token = await authService.getAccessToken();
  if (!token) throw new Error('Sign in to use reminders.');
  const response = await fetch(path, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`Reminders answered ${response.status}`);
  const answer = await response.json() as Partial<PlanAnswer>;
  return { devices: answer.devices ?? 0, saved: answer.saved === true, ...(typeof answer.hour === 'number' ? { hour: answer.hour } : {}) };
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

/** This browser's subscription, if it has one. */
async function subscription(): Promise<PushSubscription | null> {
  return serviceWorker().then((registration) => registration?.pushManager.getSubscription() ?? null).catch(() => null);
}

/**
 * A subscription made with another key (the server's key was replaced) can't receive our messages. A browser that
 * doesn't say which key it used is taken at its word.
 */
function madeWithCurrentKey(current: PushSubscription): boolean {
  const key = current.options?.applicationServerKey;
  if (!setup) return false;
  return !key || new Uint8Array(key).join() === keyBytes(setup.publicKey).join();
}

/** What a plan says about itself: when the app wrote it and for which evening hour. */
export interface PlanDraft {
  plan: ReminderMessage[];
  hour: number;
  writtenAt: number;
}

/** `dismissed`: the learner closed the permission question without answering (the browser may ask again later). */
export type TurnOnResult = 'on' | 'blocked' | 'dismissed' | 'failed';

/**
 * Asks for permission, subscribes this browser and saves it with the plan. Call it straight from a tap: Safari
 * only asks when the request comes from one, so the permission question is the first thing it does. If saving
 * fails (the server may still have kept it), this browser is turned off again, so "failed" means nothing is sent.
 */
export async function turnOnReminders(draft: () => Promise<PlanDraft>): Promise<TurnOnResult> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'dismissed';
  let made: PushSubscription | null = null;
  try {
    const registration = await serviceWorker();
    if (!registration || !setup) return 'failed';
    const existing = await registration.pushManager.getSubscription();
    if (existing && !madeWithCurrentKey(existing)) await existing.unsubscribe();
    made = existing && madeWithCurrentKey(existing) ? existing
      : await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(setup.publicKey) });
    const { plan, hour, writtenAt } = await draft();
    await post('/api/reminders', { device: made.toJSON(), plan, hour, writtenAt });
    return 'on';
  } catch {
    if (made) await turnOffReminders();
    return 'failed';
  }
}

/** Stops reminders on this browser (Settings, sign-out, another account here). Never throws. */
export async function turnOffReminders(): Promise<void> {
  const current = await subscription();
  if (!current) return;
  await post('/api/reminders/remove', { endpoint: current.endpoint }).catch(() => {});
  await current.unsubscribe().catch(() => false);
}

/** Removes every device of the learner (the account is being deleted). Throws if the server couldn't, so deletion waits. */
export async function forgetAllReminders(): Promise<void> {
  try {
    await post('/api/reminders/remove', {});
  } catch {
    throw new Error('Couldn’t remove your study reminders. Check your connection and try again.');
  }
  await (await subscription())?.unsubscribe().catch(() => false);
}

/** This browser's subscription address when it can still receive our messages; null otherwise. */
export async function activeReminderEndpoint(): Promise<string | null> {
  if (reminderSupport() !== 'ready' || Notification.permission !== 'granted') return null;
  const current = await subscription();
  return current && madeWithCurrentKey(current) ? current.endpoint : null;
}

/** Whether this browser holds a subscription at all (made by any account or key). */
export async function hasAnySubscription(): Promise<boolean> {
  return Boolean(await subscription());
}

/** Replaces the learner's plan; `endpoint` is this browser's own device when it reminds them. */
export async function sendReminderPlan(draft: PlanDraft, endpoint: string | null): Promise<PlanAnswer> {
  return post('/api/reminders', { ...draft, ...(endpoint ? { endpoint } : {}) });
}

/** Saves this browser's existing subscription again (the server forgot it after a quiet month). */
export async function registerAgain(draft: PlanDraft): Promise<boolean> {
  const current = await subscription();
  if (!current || !madeWithCurrentKey(current)) return false;
  return (await post('/api/reminders', { device: current.toJSON(), ...draft })).devices > 0;
}
