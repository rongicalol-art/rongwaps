/**
 * Makes the study reminders' signing key (VAPID, a P-256 key pair) and stores the private half as the Worker
 * secret VAPID_PRIVATE_KEY. The key goes straight from this script into Cloudflare: it is never printed or saved.
 *
 *   npm run reminders:keys -- staging              rons-mandarin-staging
 *   npm run reminders:keys -- production           rons-mandarin (the live site)
 *   npm run reminders:keys -- production --replace a new key: every device must turn reminders on again
 *
 * Needs a `wrangler login` (or CLOUDFLARE_API_TOKEN) that can edit the Worker.
 */
import { execFileSync } from 'node:child_process';
import { webcrypto } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const CONFIGS = { staging: 'server/wrangler.staging.jsonc', production: 'server/wrangler.jsonc' } as const;
const WRANGLER = fileURLToPath(new URL('../../node_modules/.bin/wrangler', import.meta.url));
const NAME = 'VAPID_PRIVATE_KEY';

async function main([target, flag]: string[]) {
  const config = CONFIGS[target as keyof typeof CONFIGS];
  if (!config) throw new Error('say which site: staging or production');
  const env = { ...process.env, WRANGLER_SEND_METRICS: 'false' };
  const existing = JSON.parse(execFileSync(WRANGLER, ['secret', 'list', '--config', config, '--format', 'json'], { encoding: 'utf8', env })) as Array<{ name: string }>;
  if (existing.some((secret) => secret.name === NAME) && flag !== '--replace') {
    console.log(`${NAME} is already set on ${target}: nothing changed. A new key stops every device's reminders until it is turned on again (--replace).`);
    return;
  }
  const pair = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const { kty, crv, x, y, d } = await webcrypto.subtle.exportKey('jwk', pair.privateKey);
  execFileSync(WRANGLER, ['secret', 'put', NAME, '--config', config], { input: JSON.stringify({ kty, crv, x, y, d }), stdio: ['pipe', 'inherit', 'inherit'], env });
  console.log(`Study reminders' key set on ${target}. Reminders work from the next deploy, or at once if the site is already deployed.`);
}

main(process.argv.slice(2)).catch((error: unknown) => {
  console.error(`reminders:keys: ${error instanceof Error ? error.message.split('\n')[0] : String(error)}`);
  process.exit(1);
});
