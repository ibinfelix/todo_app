import { createClient } from '@supabase/supabase-js';
import { SupabaseAuthProvider } from '../auth/SupabaseAuthProvider';
import { SupabaseAdapter } from '../storage/SupabaseAdapter';
import type { Services } from './services';

export async function createSupabaseServices(url: string, anonKey: string): Promise<Services> {
  const sb = createClient(url, anonKey, { auth: { persistSession: true, storageKey: 'todo-matrix-auth' } });
  return {
    mode: 'supabase',
    auth: new SupabaseAuthProvider(sb),
    remoteFor: (s) => new SupabaseAdapter(sb, s.userId),
  };
}
