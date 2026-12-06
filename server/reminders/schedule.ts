import { fromBase64Url, isPushEndpoint, type PushDevice } from './webPush';

/**
 * Study reminders: who gets one, when, and what it says. The learner's own app writes the plan (it knows the due
 * words, the streak and the time zone), so the server only keeps it and sends each message on time. A plan holds
 * at most one message a day for the next week; studying sends a new plan that starts tomorrow.
 *
 * Kept in a key-value store (the ReminderStore Durable Object; a Map in development and tests):
 *   u:<user>             the learner's devices and plan
 *   n:<time>:<user>      the learner's next event, so the due ones are read in time order
 *   e:<endpoint>         which learner a device belongs to (a browser that signs in to another account moves)
 */

export interface ReminderMessage {
  /** When to send (ms since 1970). */
  at: number;
  title: string;
  body: string;
}

export interface StoredDevice extends PushDevice { addedAt: number }

interface Account {
  devices: StoredDevice[];
  plan: ReminderMessage[];
  /** The last plan from any of the learner's apps. */
  updatedAt: number;
  /** The time of this learner's `n:` key. */
  next: number;
}

/** The part of Durable Object storage this uses; `memoryStore` stands in for it. */
export interface ReminderKV {
  get<T = unknown>(key: string): Promise<T | undefined>;
  put<T>(key: string, value: T): Promise<void>;
  delete(key: string): Promise<boolean>;
  list<T = unknown>(options: { prefix?: string; end?: string; limit?: number }): Promise<Map<string, T>>;
}

export const PLAN_DAYS = 7;
const DAY_MS = 24 * 3_600_000;
/** Two messages never come closer than this, whatever the app sends: at most one a day. */
const MIN_GAP_MS = 20 * 3_600_000;
/** A learner's devices, newest kept. */
export const DEVICE_LIMIT = 5;
/** Devices are forgotten this long after the learner's apps last sent a plan (no study, no app opened). */
export const KEEP_MS = 30 * DAY_MS;
/** A message the server could not send within this long after its time is dropped, not sent late at night. */
export const LATE_MS = 3 * 3_600_000;
/** Messages per run: Cloudflare's free plan allows 50 outside calls per run. */
export const SENDS_PER_RUN = 40;

const MAX_TITLE = 80;
const MAX_BODY = 160;

const pad = (at: number) => String(Math.max(0, Math.floor(at))).padStart(15, '0');
const nextKey = (at: number, userId: string) => `n:${pad(at)}:${userId}`;

/** A device as the browser's PushSubscription.toJSON() gives it; null when it is not one we can send to. */
export function parseDevice(value: unknown): PushDevice | null {
  if (!value || typeof value !== 'object') return null;
  const { endpoint, keys } = value as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  if (typeof endpoint !== 'string' || endpoint.length > 1000 || !isPushEndpoint(endpoint)) return null;
  const p256dh = keys?.p256dh, auth = keys?.auth;
  if (typeof p256dh !== 'string' || typeof auth !== 'string' || !/^[\w-]+=*$/.test(p256dh) || !/^[\w-]+=*$/.test(auth)) return null;
  try {
    const point = fromBase64Url(p256dh);
    if (point.length !== 65 || point[0] !== 4 || fromBase64Url(auth).length !== 16) return null;
  } catch {
    return null;
  }
  return { endpoint, p256dh, auth };
}

const cleanText = (value: unknown, max: number) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** The app's plan, kept to what the rules allow: the coming week, in time order, one message a day at most. */
export function parsePlan(value: unknown, now: number): ReminderMessage[] | null {
  if (!Array.isArray(value) || value.length > PLAN_DAYS) return null;
  const messages: ReminderMessage[] = [];
  for (const item of value as Array<Record<string, unknown>>) {
    if (!item || typeof item !== 'object') return null;
    const at = Number(item.at);
    const title = cleanText(item.title, MAX_TITLE);
    const body = cleanText(item.body, MAX_BODY);
    if (!Number.isSafeInteger(at) || !title) return null;
    if (at > now && at <= now + (PLAN_DAYS + 1) * DAY_MS) messages.push({ at, title, body });
  }
  messages.sort((a, b) => a.at - b.at);
  const kept: ReminderMessage[] = [];
  for (const message of messages) if (!kept.length || message.at - kept[kept.length - 1].at >= MIN_GAP_MS) kept.push(message);
  return kept;
}

async function save(kv: ReminderKV, userId: string, account: Account, previous?: Account): Promise<void> {
  if (previous) await kv.delete(nextKey(previous.next, userId));
  if (account.devices.length === 0) {
    await kv.delete(`u:${userId}`);
    return;
  }
  account.next = account.plan[0]?.at ?? account.updatedAt + KEEP_MS;
  await kv.put(`u:${userId}`, account);
  await kv.put(nextKey(account.next, userId), userId);
}

async function forgetDevices(kv: ReminderKV, userId: string, devices: readonly StoredDevice[]): Promise<void> {
  for (const device of devices) {
    if (await kv.get<string>(`e:${device.endpoint}`) === userId) await kv.delete(`e:${device.endpoint}`);
  }
}

/** Removes one device (or all of the learner's). */
export async function removeDevices(kv: ReminderKV, userId: string, endpoint?: string): Promise<void> {
  const account = await kv.get<Account>(`u:${userId}`);
  if (!account) return;
  const gone = account.devices.filter((device) => !endpoint || device.endpoint === endpoint);
  if (gone.length === 0) return;
  await forgetDevices(kv, userId, gone);
  await save(kv, userId, { ...account, devices: account.devices.filter((device) => !gone.includes(device)) }, account);
}

/** This browser now reminds this learner. Returns how many devices the learner has. */
export async function registerDevice(kv: ReminderKV, userId: string, device: PushDevice, plan: ReminderMessage[], now: number): Promise<number> {
  const owner = await kv.get<string>(`e:${device.endpoint}`);
  if (owner && owner !== userId) await removeDevices(kv, owner, device.endpoint);
  const previous = await kv.get<Account>(`u:${userId}`);
  const devices = [...(previous?.devices ?? []).filter((known) => known.endpoint !== device.endpoint), { ...device, addedAt: now }];
  const dropped = devices.splice(0, Math.max(0, devices.length - DEVICE_LIMIT));
  await forgetDevices(kv, userId, dropped);
  await kv.put(`e:${device.endpoint}`, userId);
  await save(kv, userId, { devices, plan, updatedAt: now, next: 0 }, previous);
  return devices.length;
}

/** A new plan from any of the learner's apps (after studying, or on opening the app). Ignored without devices. */
export async function updatePlan(kv: ReminderKV, userId: string, plan: ReminderMessage[], now: number): Promise<number> {
  const previous = await kv.get<Account>(`u:${userId}`);
  if (!previous) return 0;
  await save(kv, userId, { ...previous, plan, updatedAt: now }, previous);
  return previous.devices.length;
}

/** When the store next has something to do; null when it holds nothing. */
export async function nextEventAt(kv: ReminderKV): Promise<number | null> {
  const [key] = (await kv.list<string>({ prefix: 'n:', limit: 1 })).keys();
  return key ? Number(key.slice(2, 17)) : null;
}

export type Deliver = (device: StoredDevice, payload: string) => Promise<number>;

/** The message as the app's service worker reads it (public/reminder-sw.js). */
export function reminderPayload(message: ReminderMessage): string {
  return JSON.stringify({ title: message.title, body: message.body, url: '/?review=daily' });
}

/**
 * Sends what is due and forgets learners whose apps went quiet. Each learner's state is saved before anything is
 * sent, so a message is never sent twice. Returns whether more is due right now (the run stopped at its limit).
 */
export async function sendDue(kv: ReminderKV, now: number, deliver: Deliver): Promise<{ sent: number; more: boolean }> {
  const due = await kv.list<string>({ prefix: 'n:', end: `n:${pad(now + 1)}`, limit: SENDS_PER_RUN });
  const jobs: Array<{ userId: string; devices: StoredDevice[]; message: ReminderMessage }> = [];
  let budget = SENDS_PER_RUN;
  let more = false;
  for (const [key, userId] of due) {
    const account = await kv.get<Account>(`u:${userId}`);
    if (!account || nextKey(account.next, userId) !== key) { await kv.delete(key); continue; }
    if (account.plan.length === 0) {
      // Nothing planned since KEEP_MS: the learner stopped using the app, so their devices are forgotten.
      await forgetDevices(kv, userId, account.devices);
      await save(kv, userId, { ...account, devices: [] }, account);
      continue;
    }
    if (account.devices.length > budget) { more = true; break; }
    const ready = account.plan.filter((message) => message.at <= now);
    await save(kv, userId, { ...account, plan: account.plan.filter((message) => message.at > now) }, account);
    // Only the latest one, and not hours late: never a pile of old reminders at once.
    const message = ready.at(-1);
    if (message && now - message.at <= LATE_MS) {
      jobs.push({ userId, devices: account.devices, message });
      budget -= account.devices.length;
    }
  }
  let sent = 0;
  for (const { userId, devices, message } of jobs) {
    const payload = reminderPayload(message);
    const results = await Promise.all(devices.map((device) => deliver(device, payload).catch(() => 0)));
    for (const [index, status] of results.entries()) {
      if (status >= 200 && status < 300) sent += 1;
      // The browser unsubscribed, or the learner turned notifications off: that device is gone for good.
      else if (status === 404 || status === 410) await removeDevices(kv, userId, devices[index].endpoint);
    }
  }
  return { sent, more: more || due.size === SENDS_PER_RUN };
}

/** In-memory store for `npm run dev` and tests (Cloudflare uses the Durable Object's storage). */
export function memoryStore(): ReminderKV {
  const data = new Map<string, unknown>();
  return {
    async get<T>(key: string) { return data.get(key) as T | undefined; },
    async put(key, value) { data.set(key, structuredClone(value)); },
    async delete(key) { return data.delete(key); },
    async list<T>({ prefix = '', end, limit = Infinity }: { prefix?: string; end?: string; limit?: number }) {
      const keys = [...data.keys()].filter((key) => key.startsWith(prefix) && (end === undefined || key < end)).sort().slice(0, limit);
      return new Map(keys.map((key) => [key, data.get(key) as T]));
    },
  };
}
