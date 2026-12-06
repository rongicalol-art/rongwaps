import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../types/database';
import { logFallback } from './errors';

function getEnv(key: string): string | undefined {
  const viteValue = import.meta.env?.[key];
  return (typeof viteValue === 'string' ? viteValue : undefined)
    || (typeof process !== 'undefined' ? process.env?.[key] : undefined);
}

function isPlaceholder(value: string): boolean {
  return value.trim() === '' || value.startsWith('your_') || value.includes('MY_');
}

function isValidSupabaseUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch (error) {
    // Intentional validation failure: malformed URL string returns false
    return logFallback('Supabase', 'Malformed Supabase URL rejected', error, false);
  }
}

export function isSupabaseConfigured(): boolean {
  const url = getEnv('VITE_SUPABASE_URL') || '';
  const key = getEnv('VITE_SUPABASE_ANON_KEY') || '';
  return !isPlaceholder(url) && !isPlaceholder(key) && isValidSupabaseUrl(url);
}

let clientPromise: Promise<SupabaseClient<Database>> | null = null;

/**
 * The one Supabase client, created on first use. The library (~230 kB) is not part of the first
 * load: it downloads while the first screen draws (the sign-in check asks for it at start-up), and
 * the service worker keeps it for offline starts (see shellPrecachePlugin in vite.config.ts).
 */
export function getSupabase(): Promise<SupabaseClient<Database>> {
  if (!clientPromise) {
    clientPromise = (async () => {
      if (!isSupabaseConfigured()) throw new Error('Supabase environment variables are missing or invalid');
      const url = getEnv('VITE_SUPABASE_URL')!;
      const key = getEnv('VITE_SUPABASE_ANON_KEY')!;
      const { createClient } = await import('@supabase/supabase-js');
      return createClient<Database>(url, key);
    })();
    // A failed download (offline, new build) may succeed on the next call.
    clientPromise.catch(() => { clientPromise = null; });
  }
  return clientPromise;
}
