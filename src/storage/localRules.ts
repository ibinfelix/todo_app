import { canAccessCategory, canAccessItem, checkDelete, checkWrite } from '../domain/sharing';
import type { Collections, Kind } from './Storage';

/** A device-local backend's full data set (Memory / IndexedDB adapters). */
export type Snapshot = { [K in Kind]: Collections[K][] };

/** Row visibility, as the production RLS policies define it (SHR-7). */
export function visible<K extends Kind>(kind: K, snap: Snapshot, userId: string): Collections[K][] {
  const ctx = { shares: snap.shares, categories: snap.categories };
  if (kind === 'items') return snap.items.filter((i) => canAccessItem(i, userId, ctx)) as Collections[K][];
  if (kind === 'categories') return snap.categories.filter((c) => canAccessCategory(c, userId, ctx)) as Collections[K][];
  return snap.shares.filter((s) => {
    if (s.inviterId === userId || s.inviteeId === userId) return true;
    const target = s.targetType === 'item' ? snap.items.find((i) => i.id === s.targetId) : snap.categories.find((c) => c.id === s.targetId);
    return target?.ownerId === userId;
  }) as Collections[K][];
}

export function assertPut<K extends Kind>(kind: K, doc: Collections[K], snap: Snapshot, userId: string) {
  const existing = (snap[kind] as { id: string }[]).find((d) => d.id === doc.id) as Collections[K] | undefined;
  checkWrite(kind, doc, existing, userId, { shares: snap.shares, categories: snap.categories, items: snap.items });
}

export function assertDelete(kind: Kind, id: string, snap: Snapshot, userId: string): boolean {
  const existing = (snap[kind] as { id: string }[]).find((d) => d.id === id) as Collections[Kind] | undefined;
  if (!existing) return false;
  checkDelete(kind, existing, userId, { shares: snap.shares, categories: snap.categories, items: snap.items });
  return true;
}
