import type { Context } from '../env';
import { json, PRIVATE, readJson } from '../respond';
import { getUser } from '../supabase';
import { isUsableKey, parseDevice, parsePlan } from './schedule';
import { reminderStore, vapidFor } from './store';

const NOT_SET_UP = 'Reminders aren’t available right now.';
const INVALID = () => json({ error: 'Invalid reminder.' }, 400, PRIVATE);

/** GET /api/reminders/key: the public key a browser subscribes with. Checked on every use, so a new key reaches browsers at once. */
export async function reminderKey({ env, report }: Context): Promise<Response> {
  try {
    const vapid = await vapidFor(env);
    return vapid ? json({ publicKey: vapid.publicKey }, 200, { 'Cache-Control': 'no-cache' }) : json({ error: NOT_SET_UP }, 503, PRIVATE);
  } catch (error: unknown) {
    report(error, 'reminder-key');
    return json({ error: NOT_SET_UP }, 503, PRIVATE);
  }
}

const isObject = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const optionalEndpoint = (value: unknown) => (value === undefined ? undefined : typeof value === 'string' && value.length <= 1000 ? value : null);

/**
 * POST /api/reminders: `{ device?, plan, hour?, writtenAt?, endpoint? }`. With `device` this browser starts reminding
 * the learner at `hour`; without, the learner's plan is replaced (after studying, or on opening the app). The answer
 * says how many devices remind the learner, whether the plan was kept, and the learner's hour when it was refused for
 * being written for another. Starting a device asks Supabase that the account still exists: a session stays valid for up
 * to an hour after the account is deleted, and a second phone must not start reminding a deleted account again.
 */
export async function saveReminders(context: Context, request: Request, user: { userId: string; token: string }): Promise<Response> {
  const body = await readJson(request);
  if (!isObject(body)) return INVALID();
  const now = Date.now();
  const plan = parsePlan(body.plan, now);
  const device = body.device === undefined ? undefined : parseDevice(body.device);
  const endpoint = optionalEndpoint(body.endpoint);
  const hour = body.hour === undefined ? undefined : Number.isInteger(body.hour) && Number(body.hour) >= 0 && Number(body.hour) <= 23 ? Number(body.hour) : null;
  const writtenAt = body.writtenAt === undefined ? now : Number.isSafeInteger(body.writtenAt) ? Number(body.writtenAt) : null;
  if (!plan || device === null || endpoint === null || hour === null || writtenAt === null) return INVALID();
  if (device && !await isUsableKey(device)) return INVALID();
  try {
    if (device && !await vapidFor(context.env)) return json({ error: NOT_SET_UP }, 503, PRIVATE);
    if (device && (await getUser(context.env, user.token))?.id !== user.userId) return json({ error: 'Unauthorized' }, 401, PRIVATE);
    const result = await reminderStore(context.env, device
      ? { op: 'register', userId: user.userId, device, plan, options: { writtenAt, hour } }
      : { op: 'plan', userId: user.userId, plan, options: { writtenAt, hour, endpoint } });
    return json({ ok: true, ...result }, 200, PRIVATE);
  } catch (error: unknown) {
    context.report(error, 'reminders-save');
    return json({ error: NOT_SET_UP }, 503, PRIVATE);
  }
}

/**
 * POST /api/reminders/remove: `{ endpoint }` turns that browser off (whichever account it reminds), `{}` every device
 * of the learner (the account is being deleted). Anything else is refused, never read as "everything". (Not DELETE:
 * a DELETE request's body doesn't always reach the server.)
 */
export async function deleteReminders(context: Context, request: Request, user: { userId: string }): Promise<Response> {
  const body = await readJson(request);
  const endpoint = isObject(body) ? optionalEndpoint(body.endpoint) : null;
  if (endpoint === null) return INVALID();
  try {
    await reminderStore(context.env, { op: 'remove', userId: user.userId, endpoint });
    return json({ ok: true }, 200, PRIVATE);
  } catch (error: unknown) {
    context.report(error, 'reminders-delete');
    return json({ error: NOT_SET_UP }, 503, PRIVATE);
  }
}
