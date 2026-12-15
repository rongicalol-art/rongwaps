import assert from 'node:assert/strict';
import test from 'node:test';
import { handle } from '../../server/app';
import { resetAuthState } from '../../server/auth';
import type { Context } from '../../server/env';
import {
  DEVICE_LIMIT, KEEP_MS, LATE_MS, RETRY_MS, memoryStore, nextEventAt, parseDevice, parsePlan, registerDevice, removeDevices,
  sendDue, updatePlan, type ReminderMessage, type StoredDevice,
} from '../../server/reminders/schedule';
import { resetLocalReminders } from '../../server/reminders/store';
import { encryptPayload, fromBase64Url, importVapid, isPushEndpoint, toBase64Url, vapidAuthorization } from '../../server/reminders/webPush';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 11, 7, 4);

/** A browser's side of a subscription: its key pair and auth secret, as PushSubscription.toJSON() reports them. */
async function browser(endpoint = 'https://fcm.googleapis.com/fcm/send/abc123') {
  const keys = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair;
  const auth = crypto.getRandomValues(new Uint8Array(16));
  const p256dh = toBase64Url(await crypto.subtle.exportKey('raw', keys.publicKey));
  return { keys, device: { endpoint, p256dh, auth: toBase64Url(auth) }, json: { endpoint, expirationTime: null, keys: { p256dh, auth: toBase64Url(auth) } } };
}

/** The receiving side of RFC 8291, written from the RFC, so the sender is checked against it. */
async function decrypt(body: Uint8Array, browserKeys: CryptoKeyPair, auth: Uint8Array): Promise<string> {
  const view = new DataView(body.buffer, body.byteOffset);
  const salt = body.slice(0, 16);
  assert.equal(view.getUint32(16), 4096);
  const idLength = body[20];
  const serverPublic = body.slice(21, 21 + idLength);
  const sealed = body.slice(21 + idLength);
  const browserPublic = new Uint8Array(await crypto.subtle.exportKey('raw', browserKeys.publicKey));
  const serverKey = await crypto.subtle.importKey('raw', serverPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = await crypto.subtle.deriveBits({ name: 'ECDH', public: serverKey }, browserKeys.privateKey, 256);
  const derive = async (s: Uint8Array, secret: BufferSource, info: Uint8Array, bytes: number) => new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt: s, info }, await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']), bytes * 8));
  const text = new TextEncoder();
  const info = new Uint8Array([...text.encode('WebPush: info\0'), ...browserPublic, ...serverPublic]);
  const ikm = await derive(auth, shared, info, 32);
  const key = await derive(salt, ikm, text.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await derive(salt, ikm, text.encode('Content-Encoding: nonce\0'), 12);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce },
    await crypto.subtle.importKey('raw', key, 'AES-GCM', false, ['decrypt']), sealed));
  assert.equal(plain.at(-1), 2, 'one record, ended by the last-record delimiter');
  return new TextDecoder().decode(plain.slice(0, -1));
}

async function vapidKey() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']) as CryptoKeyPair;
  return { secret: JSON.stringify(await crypto.subtle.exportKey('jwk', pair.privateKey)), publicKey: pair.publicKey };
}

test('a message is encrypted so only the subscribing browser can read it', async () => {
  const { keys, device } = await browser();
  const body = await encryptPayload(device, '{"title":"What does 便宜 mean?"}');
  assert.equal(await decrypt(body, keys, fromBase64Url(device.auth)), '{"title":"What does 便宜 mean?"}');
  const other = await browser();
  await assert.rejects(decrypt(body, other.keys, fromBase64Url(device.auth)), 'another browser cannot read it');
  await assert.rejects(encryptPayload({ ...device, auth: 'AAAA' }, 'x'), /malformed/);
});

test('the push service sees our signed VAPID token for its own origin', async () => {
  const { secret, publicKey } = await vapidKey();
  const vapid = await importVapid(secret, 'https://ronsmandarin.com');
  assert.equal(vapid.publicKey, toBase64Url(await crypto.subtle.exportKey('raw', publicKey)));
  const header = await vapidAuthorization('https://web.push.apple.com/QGuGx-abc', vapid, NOW);
  const [, token, k] = /^vapid t=([^,]+), k=(.+)$/.exec(header)!;
  assert.equal(k, vapid.publicKey);
  const [head, body, signature] = token.split('.');
  const claims = JSON.parse(new TextDecoder().decode(fromBase64Url(body))) as { aud: string; exp: number; sub: string };
  assert.deepEqual(claims, { aud: 'https://web.push.apple.com', exp: NOW / 1000 + 12 * 3600, sub: 'https://ronsmandarin.com' });
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, publicKey, fromBase64Url(signature), new TextEncoder().encode(`${head}.${body}`)));
  await assert.rejects(importVapid('{"kty":"EC","crv":"P-256"}', 'x'), /not a P-256 private key/);
});

test('only real push services are accepted as a device', async () => {
  const { json } = await browser();
  assert.deepEqual(parseDevice(json), { endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth });
  for (const endpoint of ['https://web.push.apple.com/abc', 'https://updates.push.services.mozilla.com/wpush/v2/abc', 'https://wns2-par02p.notify.windows.com/w/?token=abc']) {
    assert.ok(isPushEndpoint(endpoint), endpoint);
  }
  for (const endpoint of ['http://fcm.googleapis.com/x', 'https://fcm.googleapis.com:8443/x', 'https://evil.test/x', 'https://fcm.googleapis.com.evil.test/x', 'https://user@fcm.googleapis.com/x']) {
    assert.equal(parseDevice({ ...json, endpoint }), null, endpoint);
  }
  assert.equal(parseDevice({ ...json, keys: { ...json.keys, auth: 'AAAA' } }), null);
  assert.equal(parseDevice({ ...json, keys: { p256dh: json.keys.auth, auth: json.keys.auth } }), null);
  assert.equal(parseDevice(null), null);
});

test('a plan keeps one message a day for the coming week', () => {
  const at = (hours: number) => NOW + hours * HOUR;
  const plan = parsePlan([
    { at: at(30), title: ' Keep  your 5-day streak ', body: 'One short review keeps it going.' },
    { at: at(6), title: 'What does 便宜 mean?', body: 'Your 8 review words are ready.' },
    { at: at(-1), title: 'Already past', body: '' },
    { at: at(20), title: 'Too close to the one before', body: '' },
    { at: at(9 * 24), title: 'Too far ahead', body: '' },
  ], NOW);
  assert.deepEqual(plan, [
    { at: at(6), title: 'What does 便宜 mean?', body: 'Your 8 review words are ready.' },
    { at: at(30), title: 'Keep your 5-day streak', body: 'One short review keeps it going.' },
  ]);
  assert.equal(parsePlan('nope', NOW), null);
  assert.equal(parsePlan(Array.from({ length: 8 }, (_, i) => ({ at: at(24 * i + 1), title: 'x', body: '' })), NOW), null);
  assert.equal(parsePlan([{ at: at(1), title: '', body: '' }], NOW), null, 'every message has a title');
  assert.equal(parsePlan([{ at: at(1), title: 'x'.repeat(200), body: '' }], NOW)?.[0].title.length, 80);
});

const message = (at: number, title = 'What does 便宜 mean?'): ReminderMessage => ({ at, title, body: 'Your 8 review words are ready.' });
const fakeDevice = (n: number): StoredDevice => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${n}`, p256dh: 'p', auth: 'a', addedAt: 0 });
const at = (writtenAt: number, hour = 20) => ({ writtenAt, hour });
const register = (kv: ReturnType<typeof memoryStore>, user: string, n: number, plan: ReminderMessage[], when = NOW, hour = 20) => registerDevice(kv, user, fakeDevice(n), plan, when, at(when, hour));

test('each message is sent once, on time, to every device of the learner', async () => {
  const kv = memoryStore();
  const sent: Array<[string, string]> = [];
  const deliver = async (device: StoredDevice, payload: string) => { sent.push([device.endpoint, payload]); return 201; };
  await register(kv, 'mia', 1, [message(NOW + HOUR), message(NOW + DAY + HOUR, 'Keep your 5-day streak')]);
  assert.equal(await register(kv, 'mia', 2, [message(NOW + HOUR), message(NOW + DAY + HOUR, 'Keep your 5-day streak')]), 2);
  assert.equal(await nextEventAt(kv), NOW + HOUR);

  assert.deepEqual(await sendDue(kv, NOW + HOUR - 1, deliver), { sent: 0, more: false });
  assert.deepEqual(await sendDue(kv, NOW + HOUR, deliver), { sent: 2, more: false });
  assert.deepEqual(sent.map(([endpoint]) => endpoint), [fakeDevice(1).endpoint, fakeDevice(2).endpoint]);
  assert.deepEqual(JSON.parse(sent[0][1]), { title: 'What does 便宜 mean?', body: 'Your 8 review words are ready.', url: '/?review=daily' });
  assert.deepEqual(await sendDue(kv, NOW + HOUR + 60_000, deliver), { sent: 0, more: false }, 'never twice');
  assert.equal(await nextEventAt(kv), NOW + DAY + HOUR);

  // Studying sends a plan that starts tomorrow: today's message is gone.
  assert.deepEqual(await updatePlan(kv, 'mia', [message(NOW + 2 * DAY + HOUR)], NOW + DAY, at(NOW + DAY)), { devices: 2, saved: true });
  assert.equal((await sendDue(kv, NOW + DAY + HOUR, deliver)).sent, 0);
  assert.deepEqual(await updatePlan(kv, 'nobody', [message(NOW + HOUR)], NOW, at(NOW)), { devices: 0, saved: false }, 'a learner without devices keeps no plan');
});

test('an older plan never replaces a newer one; other devices write for the hour the learner chose', async () => {
  const kv = memoryStore();
  await register(kv, 'mia', 1, [message(NOW + HOUR)], NOW, 21);
  assert.deepEqual(await updatePlan(kv, 'mia', [message(NOW + 2 * HOUR)], NOW, at(NOW - 1, 21)), { devices: 1, saved: false }, 'written before the stored one');
  assert.deepEqual(await updatePlan(kv, 'mia', [message(NOW + 2 * HOUR)], NOW, at(NOW + 5, 20)), { devices: 1, saved: false, hour: 21 }, 'a laptop at 8 pm asks again for 9 pm');
  assert.deepEqual(await updatePlan(kv, 'mia', [message(NOW + 3 * HOUR)], NOW, at(NOW + 6, 21)), { devices: 1, saved: true });
  assert.deepEqual(await updatePlan(kv, 'mia', [message(NOW + 4 * HOUR)], NOW, { writtenAt: NOW + 7, hour: 19, endpoint: fakeDevice(1).endpoint }), { devices: 1, saved: true }, 'the reminding phone moves the hour');
  assert.deepEqual(await updatePlan(kv, 'mia', [message(NOW + 4 * HOUR)], NOW, at(NOW + 8, 21)), { devices: 1, saved: false, hour: 19 });
});

test('a late run drops old messages instead of sending a pile at once', async () => {
  const kv = memoryStore();
  let sent = 0;
  await register(kv, 'mia', 1, [message(NOW + HOUR), message(NOW + DAY + HOUR)]);
  await sendDue(kv, NOW + DAY + HOUR + LATE_MS + 1, async () => { sent += 1; return 201; });
  assert.equal(sent, 0);
  assert.equal(await nextEventAt(kv), NOW + KEEP_MS, 'with the plan used up, the next event is the clean-up');
});

test('a push service that fails for a moment gets one more try, only for the device that failed', async () => {
  const kv = memoryStore();
  const sent: string[] = [];
  await register(kv, 'mia', 1, [message(NOW + HOUR)]);
  await register(kv, 'mia', 2, [message(NOW + HOUR)]);
  await sendDue(kv, NOW + HOUR, async (device) => { sent.push(device.endpoint); return device.endpoint.endsWith('/1') ? 503 : 201; });
  assert.equal(await nextEventAt(kv), NOW + HOUR + RETRY_MS);
  await sendDue(kv, NOW + HOUR + RETRY_MS, async (device) => { sent.push(device.endpoint); return 500; });
  assert.deepEqual(sent.map((endpoint) => endpoint.split('/').pop()), ['1', '2', '1'], 'one retry, then it stops');
  assert.equal(await nextEventAt(kv), NOW + KEEP_MS);
});

test('a new plan drops a failed message waiting for its second try (the learner may have studied since)', async () => {
  const kv = memoryStore();
  const sent: string[] = [];
  await register(kv, 'mia', 1, [message(NOW + HOUR), message(NOW + DAY + HOUR)]);
  await sendDue(kv, NOW + HOUR, async () => 503);
  assert.equal(await nextEventAt(kv), NOW + HOUR + RETRY_MS);
  // Five minutes later the learner studies, and the app sends a plan that starts tomorrow.
  assert.equal((await updatePlan(kv, 'mia', [message(NOW + DAY + HOUR)], NOW + HOUR + 5 * 60_000, at(NOW + HOUR + 5 * 60_000))).saved, true);
  await sendDue(kv, NOW + HOUR + RETRY_MS, async (device) => { sent.push(device.endpoint); return 201; });
  assert.deepEqual(sent, [], 'no second try of tonight\'s message');
  assert.equal(await nextEventAt(kv), NOW + DAY + HOUR);

  // The same while the failing send is still in flight: the new plan lands first, so no retry is kept.
  const racing = memoryStore();
  await register(racing, 'mia', 1, [message(NOW + HOUR), message(NOW + DAY + HOUR)]);
  await sendDue(racing, NOW + HOUR, async () => {
    await updatePlan(racing, 'mia', [message(NOW + DAY + HOUR)], NOW + HOUR, at(NOW + HOUR + 1));
    return 503;
  });
  assert.equal(await nextEventAt(racing), NOW + DAY + HOUR);
});

test('a device turned off while a run is sending gets nothing', async () => {
  const kv = memoryStore();
  const sent: string[] = [];
  await register(kv, 'mia', 1, [message(NOW + HOUR)]);
  await register(kv, 'leo', 2, [message(NOW + HOUR)]);
  await sendDue(kv, NOW + HOUR, async (device) => {
    sent.push(device.endpoint);
    // Leo's comes first (learners due at the same time go in name order); Mia turns hers off meanwhile.
    if (device.endpoint.endsWith('/2')) await removeDevices(kv, 'mia', fakeDevice(1).endpoint);
    return 201;
  });
  assert.deepEqual(sent, [fakeDevice(2).endpoint]);
});

test('a device the push service has forgotten is removed; quiet learners are forgotten after a month', async () => {
  const kv = memoryStore();
  await register(kv, 'mia', 1, [message(NOW + HOUR)]);
  await register(kv, 'mia', 2, [message(NOW + HOUR)]);
  await sendDue(kv, NOW + HOUR, async (device) => (device.endpoint.endsWith('/1') ? 410 : 201));
  assert.deepEqual(await updatePlan(kv, 'mia', [], NOW + HOUR, at(NOW + HOUR)), { devices: 1, saved: true });
  assert.equal(await nextEventAt(kv), NOW + HOUR + KEEP_MS);
  await sendDue(kv, NOW + HOUR + KEEP_MS, async () => 201);
  assert.equal(await nextEventAt(kv), null);
  assert.equal(await kv.get('u:mia'), undefined);
  assert.equal((await kv.list({ prefix: 'e:' })).size, 0);
});

test('a browser belongs to the last account that turned reminders on and may always turn itself off; devices are capped', async () => {
  const kv = memoryStore();
  await register(kv, 'mia', 1, [message(NOW + HOUR)]);
  await register(kv, 'leo', 1, [message(NOW + 2 * HOUR)]);
  assert.equal(await kv.get('u:mia'), undefined, 'Mia has no device left');
  for (let n = 2; n <= DEVICE_LIMIT + 2; n += 1) await register(kv, 'leo', n, [message(NOW + 2 * HOUR)]);
  const leo = await kv.get<{ devices: StoredDevice[] }>('u:leo');
  assert.deepEqual(leo?.devices.map((device) => device.endpoint.split('/').pop()), ['3', '4', '5', '6', '7']);
  assert.equal(await kv.get(`e:${fakeDevice(1).endpoint}`), undefined);
  await removeDevices(kv, 'mia', fakeDevice(7).endpoint);
  assert.equal((await kv.get<{ devices: StoredDevice[] }>('u:leo'))?.devices.length, DEVICE_LIMIT - 1, 'Mia signed in on Leo’s old browser turns it off');
  await removeDevices(kv, 'leo');
  assert.equal(await nextEventAt(kv), null);
});

test('a run sends at most 40 messages and asks to run again', async () => {
  const kv = memoryStore();
  for (let n = 0; n < 45; n += 1) await register(kv, `learner-${n}`, n, [message(NOW + HOUR)]);
  let sent = 0;
  const deliver = async () => { sent += 1; return 201; };
  assert.deepEqual(await sendDue(kv, NOW + HOUR, deliver), { sent: 40, more: true });
  assert.deepEqual(await sendDue(kv, NOW + HOUR + 1000, deliver), { sent: 5, more: false });
  assert.equal(sent, 45);
});

test('the API: a public key, then signed-in learners save and remove their own reminders', async (t) => {
  resetAuthState();
  resetLocalReminders();
  const SUPABASE = 'https://database.test';
  const env: Context['env'] = { SUPABASE_URL: SUPABASE, SUPABASE_ANON_KEY: 'fixture-anon' };
  const context: Context = { env, report: () => {} };
  const call = (method: string, path: string, body?: unknown, token = 'legacy-mia') => handle(new Request(`https://app.test${path}`, {
    method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, ...(body !== undefined ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {}),
  }), context);
  t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const token = new Headers(init?.headers).get('authorization')?.slice(7);
    if (url === `${SUPABASE}/auth/v1/user`) return token?.startsWith('legacy-') ? Response.json({ id: token.slice(7) }) : Response.json({}, { status: 401 });
    if (url === `${SUPABASE}/rest/v1/rpc/has_beta_access`) return Response.json(true);
    throw new Error(`unexpected fetch ${url}`);
  });

  assert.equal((await call('GET', '/api/reminders/key')).status, 503, 'off until the key is set');
  const { json } = await browser();
  const plan = [{ at: Date.now() + HOUR, title: 'What does 便宜 mean?', body: 'Your 8 review words are ready.' }];
  assert.equal((await call('POST', '/api/reminders', { device: json, plan, hour: 20 })).status, 503);

  env.VAPID_PRIVATE_KEY = (await vapidKey()).secret;
  const key = await call('GET', '/api/reminders/key');
  assert.equal(key.status, 200);
  assert.equal(key.headers.get('cache-control'), 'no-cache', 'a new key reaches browsers at once');
  assert.equal(fromBase64Url(((await key.json()) as { publicKey: string }).publicKey).length, 65);

  assert.equal((await call('POST', '/api/reminders', { device: json, plan }, 'nope')).status, 401);
  for (const bad of [
    { device: { ...json, endpoint: 'https://evil.test/x' }, plan },
    { device: { ...json, keys: { ...json.keys, p256dh: `BA${'A'.repeat(85)}` } }, plan }, // the right size, not a point on the curve
    { plan: 'soon' }, { plan: [{ at: null, title: 'x', body: '' }] }, { plan, hour: 25 }, { plan, writtenAt: 'now' }, { plan, endpoint: 7 },
  ]) assert.equal((await call('POST', '/api/reminders', bad)).status, 400, JSON.stringify(bad).slice(0, 80));
  assert.equal((await call('POST', '/api/reminders', 'not json')).status, 400);
  assert.equal((await call('POST', '/api/reminders', `{"plan":[],"pad":"${'x'.repeat(20_000)}"}`)).status, 400, 'too large');
  assert.deepEqual(await (await call('POST', '/api/reminders', { plan, hour: 20 })).json(), { ok: true, devices: 0, saved: false });
  assert.deepEqual(await (await call('POST', '/api/reminders', { device: json, plan, hour: 20 })).json(), { ok: true, devices: 1, saved: true });
  assert.deepEqual(await (await call('POST', '/api/reminders', { plan, hour: 20 }, 'legacy-leo')).json(), { ok: true, devices: 0, saved: false }, 'only your own');
  assert.deepEqual(await (await call('POST', '/api/reminders', { plan, hour: 20 })).json(), { ok: true, devices: 1, saved: true });
  for (const bad of ['not json', { endpoint: 7 }, [json.endpoint]]) {
    assert.equal((await call('POST', '/api/reminders/remove', bad)).status, 400, 'a broken request is never read as "remove everything"');
  }
  assert.deepEqual(await (await call('POST', '/api/reminders', { plan, hour: 20 })).json(), { ok: true, devices: 1, saved: true });
  assert.equal((await call('POST', '/api/reminders/remove', { endpoint: json.endpoint })).status, 200);
  assert.deepEqual(await (await call('POST', '/api/reminders', { plan, hour: 20 })).json(), { ok: true, devices: 0, saved: false });
});

test('a deleted account, still signed in on another phone, cannot start reminders again', async (t) => {
  resetAuthState();
  resetLocalReminders();
  const SUPABASE = 'https://database.test';
  const env: Context['env'] = { SUPABASE_URL: SUPABASE, SUPABASE_ANON_KEY: 'fixture-anon', VAPID_PRIVATE_KEY: (await vapidKey()).secret };
  const context: Context = { env, report: () => {} };
  let deleted = false;
  t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url === `${SUPABASE}/auth/v1/user`) return deleted ? Response.json({}, { status: 403 }) : Response.json({ id: 'mia' });
    if (url === `${SUPABASE}/rest/v1/rpc/has_beta_access`) return Response.json(true);
    throw new Error(`unexpected fetch ${url}`);
  });
  const call = (body: unknown) => handle(new Request('https://app.test/api/reminders', {
    method: 'POST', headers: { Authorization: 'Bearer legacy-mia', 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  }), context);
  const { json } = await browser();
  const plan = [{ at: Date.now() + HOUR, title: 'Keep your 5-day streak', body: 'One short review keeps it going.' }];
  assert.deepEqual(await (await call({ plan, hour: 20 })).json(), { ok: true, devices: 0, saved: false }, 'the session is checked once and trusted for a while');
  deleted = true;
  assert.equal((await call({ device: json, plan, hour: 20 })).status, 401);
  assert.deepEqual(await (await call({ plan, hour: 20 })).json(), { ok: true, devices: 0, saved: false }, 'nothing was stored');
});

test('a broken signing key never shows any of itself in the error', async () => {
  await assert.rejects(importVapid('Bx8kQ2Zp-SECRETSECRET', 'mailto:x@example.test'), (error: Error) => !error.message.includes('Bx8k') && /P-256/.test(error.message));
});
