import type { Context } from '../env';
import { json, PRIVATE, readJson } from '../respond';
import { parseDevice, parsePlan } from './schedule';
import { reminderStore, vapidFor } from './store';

const NOT_SET_UP = 'Reminders aren’t available right now.';

/** GET /api/reminders/key: the public key a browser subscribes with. */
export async function reminderKey({ env, report }: Context): Promise<Response> {
  try {
    const vapid = await vapidFor(env);
    return vapid ? json({ publicKey: vapid.publicKey }, 200, { 'Cache-Control': 'public, max-age=3600' }) : json({ error: NOT_SET_UP }, 503, PRIVATE);
  } catch (error: unknown) {
    report(error, 'reminder-key');
    return json({ error: NOT_SET_UP }, 503, PRIVATE);
  }
}

/**
 * POST /api/reminders: `{ device?, plan }`. With `device` this browser starts reminding the learner; without, the
 * learner's plan is replaced (after studying, or on opening the app), which does nothing when no device reminds them.
 */
export async function saveReminders(context: Context, request: Request, user: { userId: string }): Promise<Response> {
  const body = await readJson(request) as { device?: unknown; plan?: unknown } | null;
  const plan = parsePlan(body?.plan, Date.now());
  const device = body?.device === undefined ? undefined : parseDevice(body.device);
  if (!plan || device === null) return json({ error: 'Invalid reminder.' }, 400, PRIVATE);
  try {
    if (device && !await vapidFor(context.env)) return json({ error: NOT_SET_UP }, 503, PRIVATE);
    const devices = await reminderStore(context.env, device
      ? { op: 'register', userId: user.userId, device, plan }
      : { op: 'plan', userId: user.userId, plan });
    return json({ ok: true, devices }, 200, PRIVATE);
  } catch (error: unknown) {
    context.report(error, 'reminders-save');
    return json({ error: NOT_SET_UP }, 503, PRIVATE);
  }
}

/** DELETE /api/reminders: `{ endpoint? }`, one browser, or every device of the learner (sign-out, account deleted). */
export async function deleteReminders(context: Context, request: Request, user: { userId: string }): Promise<Response> {
  const body = await readJson(request) as { endpoint?: unknown } | null;
  const endpoint = typeof body?.endpoint === 'string' ? body.endpoint : undefined;
  try {
    await reminderStore(context.env, { op: 'remove', userId: user.userId, endpoint });
    return json({ ok: true }, 200, PRIVATE);
  } catch (error: unknown) {
    context.report(error, 'reminders-delete');
    return json({ error: NOT_SET_UP }, 503, PRIVATE);
  }
}
