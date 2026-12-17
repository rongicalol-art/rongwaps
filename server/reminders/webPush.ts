/**
 * Web Push on WebCrypto alone (runs in Cloudflare Workers, Node and tests): the message is encrypted for the one
 * browser that subscribed (RFC 8291, aes128gcm), so the push service (Apple, Google, Mozilla, Microsoft) carries it
 * without being able to read it, and the request is signed with our VAPID key (RFC 8292).
 */

export interface PushDevice {
  endpoint: string;
  /** The browser's public key (P-256, uncompressed, base64url). */
  p256dh: string;
  /** The browser's 16-byte auth secret (base64url). */
  auth: string;
}

export interface Vapid {
  /** Our public key (P-256, uncompressed, base64url): the browser subscribes with it. */
  publicKey: string;
  privateKey: CryptoKey;
  /** Who to contact about our pushes (RFC 8292 `sub`): a mailto: or https: address. */
  subject: string;
}

const text = new TextEncoder();

export function fromBase64Url(value: string): Uint8Array {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
  const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

export function toBase64Url(bytes: Uint8Array | ArrayBuffer): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = '';
  for (const byte of view) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function concat(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) { out.set(part, offset); offset += part.length; }
  return out;
}

/** The private key is a P-256 JWK (the Worker secret VAPID_PRIVATE_KEY, made by `npm run reminders:keys`). */
export async function importVapid(privateJwk: string, subject: string): Promise<Vapid> {
  let jwk: JsonWebKey;
  // Never let the parse error through: its message quotes the secret's first characters (and reaches Sentry).
  try { jwk = JSON.parse(privateJwk) as JsonWebKey; } catch { throw new Error('VAPID_PRIVATE_KEY is not a P-256 private key (JWK)'); }
  if (jwk.kty !== 'EC' || jwk.crv !== 'P-256' || !jwk.x || !jwk.y || !jwk.d) throw new Error('VAPID_PRIVATE_KEY is not a P-256 private key');
  const privateKey = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y, d: jwk.d }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  return { publicKey: toBase64Url(concat(new Uint8Array([4]), fromBase64Url(jwk.x), fromBase64Url(jwk.y))), privateKey, subject };
}

/** The Authorization header: a short-lived ES256 token for the push service's own origin. */
export async function vapidAuthorization(endpoint: string, vapid: Vapid, now = Date.now()): Promise<string> {
  const head = toBase64Url(text.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const body = toBase64Url(text.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: vapid.subject })));
  // WebCrypto signs ECDSA as raw r‖s, which is exactly JWT's ES256 form.
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, vapid.privateKey, text.encode(`${head}.${body}`));
  return `vapid t=${head}.${body}.${toBase64Url(signature)}, k=${vapid.publicKey}`;
}

async function hkdf(salt: Uint8Array, secret: Uint8Array, info: Uint8Array, bytes: number): Promise<Uint8Array<ArrayBuffer>> {
  const key = await crypto.subtle.importKey('raw', concat(secret), 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: concat(salt), info: concat(info) }, key, bytes * 8));
}

/** Record size written in the header: our messages are one small record. */
const RECORD_SIZE = 4096;
/** Room for the header, the padding delimiter and the tag inside one record. */
export const MAX_PAYLOAD_BYTES = 3000;

/**
 * The encrypted body for one browser (RFC 8291 §3-4): a fresh key pair and salt per message, one record ending in
 * the 0x02 delimiter. `salt` and `serverKeys` are only passed by tests.
 */
export async function encryptPayload(device: PushDevice, payload: string, salt: Uint8Array<ArrayBuffer> = crypto.getRandomValues(new Uint8Array(16)), serverKeys?: CryptoKeyPair): Promise<Uint8Array<ArrayBuffer>> {
  const plain = text.encode(payload);
  if (plain.length > MAX_PAYLOAD_BYTES) throw new Error('Push message too long');
  const browserPublic = concat(fromBase64Url(device.p256dh));
  const authSecret = concat(fromBase64Url(device.auth));
  if (browserPublic.length !== 65 || browserPublic[0] !== 4 || authSecret.length !== 16) throw new Error('Push keys are malformed');

  const keys = serverKeys ?? await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair;
  const serverPublic = new Uint8Array(await crypto.subtle.exportKey('raw', keys.publicKey));
  const browserKey = await crypto.subtle.importKey('raw', browserPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: browserKey }, keys.privateKey, 256));

  const ikm = await hkdf(authSecret, shared, concat(text.encode('WebPush: info\0'), browserPublic, serverPublic), 32);
  const contentKey = await hkdf(salt, ikm, text.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, text.encode('Content-Encoding: nonce\0'), 12);

  const aes = await crypto.subtle.importKey('raw', contentKey, 'AES-GCM', false, ['encrypt']);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, concat(plain, new Uint8Array([2]))));
  const header = new Uint8Array(21);
  new DataView(header.buffer).setUint32(16, RECORD_SIZE);
  header.set(salt, 0);
  header[20] = serverPublic.length;
  return concat(header, serverPublic, sealed);
}

/**
 * Push services we send to. Anything else is refused, so a learner's app can't make our server call an address of
 * its choosing.
 */
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/, // Chrome, Edge on Android, Samsung Internet
  /^updates\.push\.services\.mozilla\.com$/, // Firefox
  /^web\.push\.apple\.com$/, // Safari and Home Screen apps on iPhone, iPad and Mac
  /^[a-z0-9-]+\.notify\.windows\.com$/, // Edge on Windows
];

export function isPushEndpoint(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    return url.protocol === 'https:' && !url.port && !url.username && PUSH_HOSTS.some((host) => host.test(url.hostname));
  } catch {
    return false;
  }
}

export interface PushOptions {
  /** Seconds the push service keeps trying a phone that is off. */
  ttl: number;
  /** A newer message with the same topic replaces one still waiting. */
  topic?: string;
}

/**
 * Sends one message. Returns the push service's status: 201 (or 200-202) delivered or queued, 404/410 the
 * subscription is gone for good, anything else a failure worth trying another day.
 */
export async function sendPush(device: PushDevice, payload: string, vapid: Vapid, options: PushOptions): Promise<number> {
  if (!isPushEndpoint(device.endpoint)) return 410;
  // Keys that can't be used now never can: the device is treated as gone.
  const body = await encryptPayload(device, payload).catch(() => null);
  if (!body) return 410;
  const response = await fetch(device.endpoint, {
    method: 'POST',
    headers: {
      Authorization: await vapidAuthorization(device.endpoint, vapid),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: String(options.ttl),
      Urgency: 'normal',
      ...(options.topic ? { Topic: options.topic } : {}),
    },
    body,
    signal: AbortSignal.timeout(10_000),
  });
  await response.body?.cancel().catch(() => {});
  return response.status;
}
