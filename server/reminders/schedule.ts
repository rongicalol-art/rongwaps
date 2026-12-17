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
 *
 * The Durable Object delivers no other request while one waits only on its own storage, so each change below runs
 * whole; only sending (a call to a push service) lets other requests in, and sending re-reads what it needs.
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
  /** When the app wrote the stored plan: an older plan arriving late never replaces it. */
  writtenAt?: number;
  /** The evening hour the learner chose on a device with reminders on. Other devices' plans must use it. */
  hour?: number;
  /** One more try, ten minutes later, for devices whose push service failed for a moment. */
  retry?: { at: number; message: ReminderMessage; endpoints: string[] };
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
/** A push service that failed for a moment gets one more try this much later. */
export const RETRY_MS = 10 * 60_000;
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

/** Whether the browser's key is a real P-256 point (a well-formed but made-up key would fail at every send). */
export async function isUsableKey(device: PushDevice): Promise<boolean> {
  try {
    await crypto.subtle.importKey('raw', new Uint8Array(fromBase64Url(device.p256dh)), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
    return true;
  } catch {
    return false;
  }
}

const cleanText = (value: unknown, max: number) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** The app's plan, kept to what the rules allow: the coming week, in time order, one message a day at most. */
export function parsePlan(value: unknown, now: number): ReminderMessage[] | null {
  if (!Array.isArray(value) || value.length > PLAN_DAYS) return null;
  const messages: ReminderMessage[] = [];
  for (const item of value as Array<Record<string, unknown>>) {
    if (!item || typeof item !== 'object' || typeof item.at !== 'number') return null;
    const { at } = item;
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

/** Writes the account and its new `n:` key before removing the old key, so a stop halfway never loses the schedule. */
async function save(kv: ReminderKV, userId: string, account: Account, previous?: Account): Promise<void> {
  const oldKey = previous ? nextKey(previous.next, userId) : null;
  if (account.devices.length === 0) {
    await kv.delete(`u:${userId}`);
    if (oldKey) await kv.delete(oldKey);
    return;
  }
  const events = [account.plan[0]?.at, account.retry?.at].filter((at): at is number => at !== undefined);
  account.next = events.length ? Math.min(...events) : account.updatedAt + KEEP_MS;
  const key = nextKey(account.next, userId);
  await kv.put(`u:${userId}`, account);
  await kv.put(key, userId);
  if (oldKey && oldKey !== key) await kv.delete(oldKey);
}

async function forgetDevices(kv: ReminderKV, userId: string, devices: readonly StoredDevice[]): Promise<void> {
  for (const device of devices) {
    if (await kv.get<string>(`e:${device.endpoint}`) === userId) await kv.delete(`e:${device.endpoint}`);
  }
}

async function removeFrom(kv: ReminderKV, userId: string, endpoint?: string): Promise<void> {
  const account = await kv.get<Account>(`u:${userId}`);
  if (!account) return;
  const gone = account.devices.filter((device) => !endpoint || device.endpoint === endpoint);
  if (gone.length === 0) return;
  await forgetDevices(kv, userId, gone);
  await save(kv, userId, { ...account, devices: account.devices.filter((device) => !gone.includes(device)) }, account);
}

/**
 * Removes one device, from whichever learner it belongs to (only that browser knows its address, so it may always
 * turn itself off, even after another account signed in there), or every device of the learner.
 */
export async function removeDevices(kv: ReminderKV, userId: string, endpoint?: string): Promise<void> {
  if (!endpoint) return removeFrom(kv, userId);
  const owner = await kv.get<string>(`e:${endpoint}`);
  await removeFrom(kv, owner ?? userId, endpoint);
}

export interface PlanOptions {
  /** When the app wrote the plan (ms). */
  writtenAt: number;
  /** The evening hour the plan was written for. */
  hour?: number;
}

/** This browser now reminds this learner, at `hour`. Returns how many devices the learner has. */
export async function registerDevice(kv: ReminderKV, userId: string, device: PushDevice, plan: ReminderMessage[], now: number, options: PlanOptions): Promise<number> {
  const owner = await kv.get<string>(`e:${device.endpoint}`);
  if (owner && owner !== userId) await removeFrom(kv, owner, device.endpoint);
  const previous = await kv.get<Account>(`u:${userId}`);
  const devices = [...(previous?.devices ?? []).filter((known) => known.endpoint !== device.endpoint), { ...device, addedAt: now }];
  const dropped = devices.splice(0, Math.max(0, devices.length - DEVICE_LIMIT));
  await forgetDevices(kv, userId, dropped);
  await kv.put(`e:${device.endpoint}`, userId);
  await save(kv, userId, { devices, plan, updatedAt: now, writtenAt: options.writtenAt, hour: options.hour ?? previous?.hour, retry: undefined, next: 0 }, previous);
  return devices.length;
}

export interface PlanResult {
  /** How many devices remind the learner (0: nothing was kept). */
  devices: number;
  /** Whether this plan replaced the stored one. */
  saved: boolean;
  /** The learner's chosen hour, when the plan was refused for being written for another one. */
  hour?: number;
}

/**
 * A new plan from any of the learner's apps (after studying, or on opening the app). Ignored without devices, when an
 * older plan arrives after a newer one, and when an app without reminders wrote it for another hour than the
 * learner chose (the answer then says which, so that app writes it again). `endpoint` is the sending browser's own
 * device, if it has one: its hour becomes the learner's.
 */
export async function updatePlan(kv: ReminderKV, userId: string, plan: ReminderMessage[], now: number, options: PlanOptions & { endpoint?: string }): Promise<PlanResult> {
  const previous = await kv.get<Account>(`u:${userId}`);
  if (!previous) return { devices: 0, saved: false };
  const devices = previous.devices.length;
  if (options.writtenAt < (previous.writtenAt ?? 0)) return { devices, saved: false };
  const ownDevice = Boolean(options.endpoint && previous.devices.some((device) => device.endpoint === options.endpoint));
  if (!ownDevice && previous.hour !== undefined && options.hour !== previous.hour) return { devices, saved: false, hour: previous.hour };
  // A new plan knows more than a failed send waiting for its second try (the learner may have studied since).
  await save(kv, userId, { ...previous, plan, updatedAt: now, writtenAt: options.writtenAt, hour: ownDevice ? options.hour ?? previous.hour : previous.hour, retry: undefined }, previous);
  return { devices, saved: true };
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

type Job = { userId: string; endpoints: string[]; message: ReminderMessage; retry: boolean; writtenAt?: number };

/**
 * Sends what is due and forgets learners whose apps went quiet. A learner's state is saved before anything is sent,
 * so a message is never sent twice; a push service that fails for a moment gets one more try ten minutes later.
 * Returns whether more is due right now (the run stopped at its limit).
 */
export async function sendDue(kv: ReminderKV, now: number, deliver: Deliver): Promise<{ sent: number; more: boolean }> {
  const due = await kv.list<string>({ prefix: 'n:', end: `n:${pad(now + 1)}`, limit: SENDS_PER_RUN });
  const jobs: Job[] = [];
  let budget = SENDS_PER_RUN;
  let more = false;
  for (const [key, userId] of due) {
    const account = await kv.get<Account>(`u:${userId}`);
    if (!account || nextKey(account.next, userId) !== key) { await kv.delete(key); continue; }
    const retry = account.retry && account.retry.at <= now ? account.retry : undefined;
    const ready = account.plan.filter((message) => message.at <= now);
    if (!retry && ready.length === 0) {
      // Nothing planned since KEEP_MS: the learner stopped using the app, so their devices are forgotten.
      await forgetDevices(kv, userId, account.devices);
      await save(kv, userId, { ...account, devices: [] }, account);
      continue;
    }
    if (account.devices.length > budget) { more = true; break; }
    await save(kv, userId, { ...account, plan: account.plan.filter((message) => message.at > now), retry: retry ? undefined : account.retry }, account);
    // Only the latest one, and not hours late: never a pile of old reminders at once.
    const message = ready.at(-1);
    if (message && now - message.at <= LATE_MS) {
      jobs.push({ userId, endpoints: account.devices.map((device) => device.endpoint), message, retry: false, writtenAt: account.writtenAt });
      budget -= account.devices.length;
    } else if (retry) {
      jobs.push({ userId, endpoints: retry.endpoints, message: retry.message, retry: true });
      budget -= retry.endpoints.length;
    }
  }
  let sent = 0;
  for (const job of jobs) {
    // Read again just before sending: a device turned off while this run was sending to others gets nothing.
    const current = await kv.get<Account>(`u:${job.userId}`);
    const devices = (current?.devices ?? []).filter((device) => job.endpoints.includes(device.endpoint));
    const payload = reminderPayload(job.message);
    const results = await Promise.all(devices.map((device) => deliver(device, payload).catch(() => 0)));
    const failed: string[] = [];
    for (const [index, status] of results.entries()) {
      if (status >= 200 && status < 300) sent += 1;
      // The browser unsubscribed, or the learner turned notifications off: that device is gone for good.
      else if (status === 404 || status === 410) await removeFrom(kv, job.userId, devices[index].endpoint);
      else failed.push(devices[index].endpoint);
    }
    if (failed.length && !job.retry && now + RETRY_MS - job.message.at <= LATE_MS) {
      const latest = await kv.get<Account>(`u:${job.userId}`);
      // Not when a new plan arrived while this one was sending: it knows more (the learner may have studied).
      if (latest && latest.writtenAt === job.writtenAt) await save(kv, job.userId, { ...latest, retry: { at: now + RETRY_MS, message: job.message, endpoints: failed } }, latest);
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
