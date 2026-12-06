import type { Env } from '../env';
import { memoryStore, nextEventAt, registerDevice, removeDevices, sendDue, updatePlan, type Deliver, type PlanOptions, type PlanResult, type ReminderKV, type ReminderMessage } from './schedule';
import { importVapid, sendPush, type PushDevice, type Vapid } from './webPush';

/** Who push services contact about our messages (RFC 8292): the site, not a person's address. */
export const VAPID_SUBJECT = 'https://ronsmandarin.com';
/** A reminder waits this long for a phone that is off, then is dropped. */
const PUSH_TTL_SECONDS = 4 * 3600;

export type ReminderCommand =
  | { op: 'register'; userId: string; device: PushDevice; plan: ReminderMessage[]; options: PlanOptions }
  | { op: 'plan'; userId: string; plan: ReminderMessage[]; options: PlanOptions & { endpoint?: string } }
  | { op: 'remove'; userId: string; endpoint?: string };

/** Carries out one command. */
async function apply(kv: ReminderKV, command: ReminderCommand, now: number): Promise<PlanResult> {
  if (command.op === 'register') return { devices: await registerDevice(kv, command.userId, command.device, command.plan, now, command.options), saved: true };
  if (command.op === 'plan') return updatePlan(kv, command.userId, command.plan, now, command.options);
  await removeDevices(kv, command.userId, command.endpoint);
  return { devices: 0, saved: true };
}

// Only a settled key is kept between requests (a pending import would make one request wait on another's work).
let vapidCache: { secret: string; vapid: Vapid } | null = null;
export async function vapidFor(env: Env): Promise<Vapid | null> {
  const secret = env.VAPID_PRIVATE_KEY;
  if (!secret) return null;
  if (vapidCache?.secret !== secret) vapidCache = { secret, vapid: await importVapid(secret, VAPID_SUBJECT) };
  return vapidCache.vapid;
}

function deliverWith(vapid: Vapid | null): Deliver {
  // Without a key nothing can be sent; due messages are dropped rather than retried forever.
  if (!vapid) return async () => 0;
  return (device, payload) => sendPush(device, payload, vapid, { ttl: PUSH_TTL_SECONDS, topic: 'study-reminder' });
}

/** The parts of Durable Object storage used here. */
interface DurableStorage extends ReminderKV {
  getAlarm(): Promise<number | null>;
  setAlarm(at: number): Promise<void>;
  deleteAlarm(): Promise<void>;
}

/**
 * The one Durable Object that keeps every learner's reminders (server/wrangler.jsonc → durable_objects) and wakes
 * itself with an alarm when the next message is due. The site's server reaches it through `reminderStore`.
 */
export class ReminderStore {
  constructor(private readonly state: { storage: DurableStorage }, private readonly env: Env) {}

  async fetch(request: Request): Promise<Response> {
    const result = await apply(this.state.storage, await request.json() as ReminderCommand, Date.now());
    await this.wakeFor();
    return Response.json(result);
  }

  async alarm(): Promise<void> {
    const { storage } = this.state;
    let vapid: Vapid | null = null;
    try { vapid = await vapidFor(this.env); } catch (error) { console.error('VAPID key unusable:', error); }
    const { more } = await sendDue(storage, Date.now(), deliverWith(vapid));
    if (more) await storage.setAlarm(Date.now() + 1000);
    else await this.wakeFor(true);
  }

  /** The alarm is set for the next event; `replace` after a run, otherwise only ever moved earlier. */
  private async wakeFor(replace = false): Promise<void> {
    const { storage } = this.state;
    const next = await nextEventAt(storage);
    const current = await storage.getAlarm();
    if (next === null) { if (current !== null) await storage.deleteAlarm(); return; }
    if (replace || current === null || next < current) await storage.setAlarm(next);
  }
}

// `npm run dev` and tests have no Durable Object: one in-memory store for this process, swept by `sendLocalReminders`.
let localStore: ReminderKV | null = null;
const local = () => (localStore ??= memoryStore());

/** Sends what is due in the in-memory store (the development server runs this every minute). */
export async function sendLocalReminders(env: Env, now = Date.now()): Promise<number> {
  return (await sendDue(local(), now, deliverWith(await vapidFor(env)))).sent;
}

/** Tests start from an empty store. */
export function resetLocalReminders(): void { localStore = null; }

/** Runs a command in the learner-wide store: the Durable Object on Cloudflare, memory elsewhere. */
export async function reminderStore(env: Env, command: ReminderCommand): Promise<PlanResult> {
  if (!env.REMINDERS) return apply(local(), command, Date.now());
  const stub = env.REMINDERS.get(env.REMINDERS.idFromName('reminders'));
  const response = await stub.fetch('https://reminders.internal/', { method: 'POST', body: JSON.stringify(command) });
  if (!response.ok) throw new Error(`Reminder store answered ${response.status}`);
  return await response.json() as PlanResult;
}
