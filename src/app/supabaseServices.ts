import type { Services } from './services';

// Implemented in M0 once the Supabase project exists (ADR-001 revised spike).
export async function createSupabaseServices(url: string, key: string): Promise<Services> {
  throw new Error(`Supabase backend not implemented yet (${url ? 'url' : ''}${key ? '+key' : ''})`);
}
