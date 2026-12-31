import type { AuthProvider, Session } from '../auth/AuthProvider';
import { LocalAuthProvider } from '../auth/LocalAuthProvider';
import { IndexedDBAdapter } from '../storage/IndexedDBAdapter';
import type { RemoteStorage } from '../storage/Storage';

export interface Services {
  mode: 'local' | 'supabase';
  auth: AuthProvider;
  remoteFor(session: Session): RemoteStorage;
}

/** Picks the backend: Supabase when configured (ADR-001), otherwise device-local. */
export async function createServices(): Promise<Services> {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  if (url && key && import.meta.env.MODE !== 'e2e') {
    const { createSupabaseServices } = await import('./supabaseServices');
    return createSupabaseServices(url, key);
  }
  return {
    mode: 'local',
    auth: new LocalAuthProvider(),
    remoteFor: (s) => new IndexedDBAdapter(s.userId),
  };
}
