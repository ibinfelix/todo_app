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
    const changes: Record<string, unknown> = { id: doc.id, doc }; // owner_id is immutable (items_guard)
    if (kind === 'items') changes.category_id = (doc as Collections['items']).categoryId;
    // Update first, insert only when no row exists: an upsert would apply the INSERT policy
    // (owner only) even to a member's edit of a shared row.
    const upd = await this.sb.from(kind).update(changes).eq('id', doc.id).select('id');
    check(upd.error);
    if (upd.data && upd.data.length > 0) return;
    const ins = await this.sb.from(kind).insert({ ...changes, owner_id: doc.ownerId });
    check(ins.error);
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
