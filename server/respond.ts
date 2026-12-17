import type { Env } from './env';

/** Sent on every response. Files Cloudflare serves without running the server get the same list from dist/_headers. */
export function securityHeaders(env: Pick<Env, 'APP_ENV'>): Record<string, string> {
  return {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Frame-Options': 'DENY',
    ...(env.APP_ENV === 'staging' ? { 'X-Robots-Tag': 'noindex, nofollow, noarchive' } : {}),
    ...(env.APP_ENV === 'production' || env.APP_ENV === 'staging' ? { 'Strict-Transport-Security': 'max-age=31536000' } : {}),
    // Pictures load only from the site itself, Google profile photos and the project's file storage. A classmate's
    // saved card can then never make this app fetch a picture from anywhere else (see save_profile_card).
    ...(env.APP_ENV === 'production' || env.APP_ENV === 'staging'
      ? { 'Content-Security-Policy': "img-src 'self' data: blob: https://*.googleusercontent.com https://*.supabase.co" } : {}),
  };
}

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers } });
}

/** Answers that depend on who asks are never stored, by the browser or anything in between. */
export const PRIVATE = { 'Cache-Control': 'private, no-store', Vary: 'Authorization' };

export const tooManyRequests = (headers: Record<string, string> = {}) =>
  json({ error: 'Too many requests. Try again later.' }, 429, { 'Retry-After': '5', ...headers });

/**
 * A JSON body up to `maxBytes`; null when it is missing, too large or not JSON. The body is read as it streams in and
 * dropped once it passes the limit, so a request without (or lying about) Content-Length can't make us hold more.
 */
export async function readJson(request: Request, maxBytes = 16 * 1024): Promise<unknown> {
  if (Number(request.headers.get('content-length') ?? 0) > maxBytes || !request.body) return null;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) { await reader.cancel().catch(() => {}); return null; }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
  } catch { return null; }
}
