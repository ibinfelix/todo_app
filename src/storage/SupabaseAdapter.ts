import type { SupabaseClient } from '@supabase/supabase-js';
import { NetworkError, type Collections, type Kind, type RemoteStorage } from './Storage';
import type { Item } from '../domain/item';
import type { Category } from '../domain/category';
import type { Share } from '../domain/sharing';

interface ShareRow { id: string; target_type: Share['targetType']; target_id: string; inviter_id: string; invitee_id: string; created_at: string }
const fromShareRow = (r: ShareRow): Share => ({
  id: r.id, targetType: r.target_type, targetId: r.target_id, inviterId: r.inviter_id, inviteeId: r.invitee_id, createdAt: r.created_at,
});
const toShareRow = (s: Share) => ({ id: s.id, target_type: s.targetType, target_id: s.targetId, inviter_id: s.inviterId, invitee_id: s.inviteeId });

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
    if (kind === 'shares') {
      const { data, error } = await this.sb.from('shares').select('id, target_type, target_id, inviter_id, invitee_id, created_at');
      check(error);
      return (data ?? []).map((r) => fromShareRow(r as ShareRow)) as Collections[K][];
    }
    const { data, error } = await this.sb.from(kind).select('doc');
    check(error);
    return (data ?? []).map((r) => r.doc as Collections[K]);
  }

  async put<K extends Kind>(kind: K, doc: Collections[K]) {
    if (kind === 'shares') {
      const { error } = await this.sb.from('shares').insert(toShareRow(doc as Share));
      check(error);
      return;
    }
    const d = doc as Item | Category;
    const changes: Record<string, unknown> = { id: d.id, doc: d }; // owner_id is immutable (items_guard)
    if (kind === 'items') changes.category_id = (d as Item).categoryId;
    // Update first, insert only when no row exists: an upsert would apply the INSERT policy
    // (owner only) even to a member's edit of a shared row.
    const upd = await this.sb.from(kind).update(changes).eq('id', d.id).select('id');
    check(upd.error);
    if (upd.data && upd.data.length > 0) return;
    const ins = await this.sb.from(kind).insert({ ...changes, owner_id: d.ownerId });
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
