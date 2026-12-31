import type { SupabaseClient } from '@supabase/supabase-js';
import { NetworkError, type Collections, type Kind, type RemoteStorage } from './Storage';

type PgError = { message: string; code?: string } | null;

function check(error: PgError) {
  if (!error) return;
  if (/fetch|network/i.test(error.message)) throw new NetworkError();
  throw new Error(error.message);
}

/** Production storage: Supabase Postgres + RLS (ADR-001 B). Rows hold the domain object as `doc`. */
export class SupabaseAdapter implements RemoteStorage {
  constructor(private sb: SupabaseClient, private userId: string) {}

  async list<K extends Kind>(kind: K): Promise<Collections[K][]> {
    const { data, error } = await this.sb.from(kind).select('doc');
    check(error);
    return (data ?? []).map((r) => r.doc as Collections[K]);
  }

  async put<K extends Kind>(kind: K, doc: Collections[K]) {
    const row: Record<string, unknown> = { id: doc.id, owner_id: doc.ownerId, doc };
    if (kind === 'items') row.category_id = (doc as Collections['items']).categoryId;
    const { error } = await this.sb.from(kind).upsert(row);
    check(error);
  }

  async delete(kind: Kind, id: string) {
    const { error } = await this.sb.from(kind).delete().eq('id', id);
    check(error);
  }

  subscribe(onChange: () => void) {
    const channel = this.sb.channel(`changes:${this.userId}`);
    for (const table of ['items', 'categories', 'shares']) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => onChange());
    }
    channel.subscribe();
    return () => void this.sb.removeChannel(channel);
  }
}
