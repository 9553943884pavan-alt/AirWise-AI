import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { fetchPublicConfig } from './api';
import type { PublicConfig } from './types';

let supabaseInstance: SupabaseClient | null = null;
let initPromise: Promise<SupabaseClient | null> | null = null;

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export async function getSupabaseClient(): Promise<SupabaseClient | null> {
  if (supabaseInstance) {
    return supabaseInstance;
  }

  if (!initPromise) {
    initPromise = (async () => {
      try {
        const config: PublicConfig = await fetchPublicConfig();
        if (
          !config.supabase_url ||
          !config.supabase_publishable_key ||
          !isValidHttpUrl(config.supabase_url) ||
          config.supabase_url.includes('placeholder')
        ) {
          return null;
        }
        supabaseInstance = createClient(
          config.supabase_url,
          config.supabase_publishable_key,
          {
            auth: {
              persistSession: true,
              autoRefreshToken: true,
              detectSessionInUrl: true,
            },
          },
        );
        return supabaseInstance;
      } catch {
        return null;
      }
    })();
  }

  return initPromise;
}

export function getCachedSupabaseClient(): SupabaseClient | null {
  return supabaseInstance;
}

export async function safeSignOut(): Promise<void> {
  const client = await getSupabaseClient();
  if (!client) return;

  try {
    const { error } = await client.auth.signOut();
    if (error) {
      await client.auth.signOut({ scope: 'local' });
    }
  } catch {
    try {
      await client.auth.signOut({ scope: 'local' });
    } catch {
      // Local fallback already attempted
    }
  }
}

export function resetSupabaseForTests(): void {
  supabaseInstance = null;
  initPromise = null;
}
