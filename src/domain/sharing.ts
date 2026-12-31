import { z } from 'zod';
import { newId, nowIso, type ChecklistEntry, type Item } from './item';
import type { Category } from './category';

/** SHR-1/SHR-2: an invite of one user to an item or a whole category list. */
export const ShareSchema = z.object({
  id: z.string(),
  targetType: z.enum(['item', 'category']),
  targetId: z.string(),
  inviterId: z.string(),
  inviteeId: z.string(),
  createdAt: z.string(),
});
export type Share = z.infer<typeof ShareSchema>;

export class SharingError extends Error {
  constructor(public code: 'not_owner' | 'self' | 'unknown_user' | 'forbidden' | 'already_member') {
    super(code);
  }
}

/** SHR-3: delete, invite, revoke and re-categorise are owner-only. */
export function assertOwner(doc: { ownerId: string }, actorId: string) {
  if (doc.ownerId !== actorId) throw new SharingError('not_owner');
}

export function createShare(a: {
  targetType: Share['targetType'];
  target: Item | Category;
  actorId: string;
  inviteeId: string | null;
  existing?: Share[];
}): Share {
  assertOwner(a.target, a.actorId);
  if (!a.inviteeId) throw new SharingError('unknown_user');
  if (a.inviteeId === a.target.ownerId) throw new SharingError('self');
  if (a.existing?.some((s) => s.targetType === a.targetType && s.targetId === a.target.id && s.inviteeId === a.inviteeId)) {
    throw new SharingError('already_member');
  }
  return { id: newId(), targetType: a.targetType, targetId: a.target.id, inviterId: a.actorId, inviteeId: a.inviteeId, createdAt: nowIso() };
}

export interface AccessCtx { shares: Share[]; categories: Category[] }

const sharedWith = (ctx: AccessCtx, type: Share['targetType'], id: string, userId: string) =>
  ctx.shares.some((s) => s.targetType === type && s.targetId === id && s.inviteeId === userId);

export function canAccessCategory(c: Category, userId: string, ctx: AccessCtx) {
  return c.ownerId === userId || sharedWith(ctx, 'category', c.id, userId);
}

export function canAccessItem(i: Item, userId: string, ctx: AccessCtx) {
  if (i.ownerId === userId || sharedWith(ctx, 'item', i.id, userId)) return true;
  if (!i.categoryId) return false;
  const c = ctx.categories.find((x) => x.id === i.categoryId);
  return !!c && canAccessCategory(c, userId, ctx);
}

/** SHR-5: members are derived from shares (never trusted from the stored document). */
export function withMembers(items: Item[], categories: Category[], shares: Share[]) {
  const invitees = (type: Share['targetType'], id: string) => shares.filter((s) => s.targetType === type && s.targetId === id).map((s) => s.inviteeId);
  const cats = categories.map((c) => ({ ...c, memberIds: invitees('category', c.id) }));
  const catMembers = new Map(cats.map((c) => [c.id, c.memberIds]));
  return {
    categories: cats,
    items: items.map((i) => ({
      ...i,
      memberIds: [...new Set([...invitees('item', i.id), ...(i.categoryId ? (catMembers.get(i.categoryId) ?? []) : [])])],
    })),
  };
}

type WriteKind = 'items' | 'categories' | 'shares';
type WriteDoc = Item | Category | Share;

/**
 * Write rules, the same as the database policies (supabase/migrations): used by the device-local
 * backends so that development and tests behave like production.
 */
export function checkWrite(kind: WriteKind, doc: WriteDoc, existing: WriteDoc | undefined, userId: string, ctx: AccessCtx & { items?: Item[] }) {
  if (kind === 'shares') {
    const s = doc as Share;
    const target = s.targetType === 'item' ? ctx.items?.find((i) => i.id === s.targetId) : ctx.categories.find((c) => c.id === s.targetId);
    if (!target || target.ownerId !== userId || s.inviterId !== userId) throw new SharingError('not_owner');
    return;
  }
  if (kind === 'categories') {
    if (((existing ?? doc) as Category).ownerId !== userId || (doc as Category).ownerId !== userId) throw new SharingError('not_owner');
    return;
  }
  const next = doc as Item;
  const prev = existing as Item | undefined;
  if (!prev) {
    if (next.ownerId !== userId) throw new SharingError('not_owner');
    return;
  }
  if (!canAccessItem(prev, userId, ctx)) throw new SharingError('forbidden');
  if (next.ownerId !== prev.ownerId) throw new SharingError('not_owner');
  if (next.categoryId !== prev.categoryId && prev.ownerId !== userId) throw new SharingError('not_owner');
}

export function checkDelete(kind: WriteKind, existing: WriteDoc, userId: string, ctx: AccessCtx & { items?: Item[] }) {
  if (kind === 'shares') {
    const s = existing as Share;
    const target = s.targetType === 'item' ? ctx.items?.find((i) => i.id === s.targetId) : ctx.categories.find((c) => c.id === s.targetId);
    if (!target || target.ownerId !== userId) throw new SharingError('not_owner');
    return;
  }
  assertOwner(existing as Item | Category, userId);
}

/** SHR-6: three-way merge of checklist entries by id (base = what the local editor started from). */
export function mergeChecklist(base: ChecklistEntry[], local: ChecklistEntry[], remote: ChecklistEntry[]): ChecklistEntry[] {
  const baseIds = new Set(base.map((e) => e.id));
  const localIds = new Set(local.map((e) => e.id));
  const remoteById = new Map(remote.map((e) => [e.id, e]));
  const baseById = new Map(base.map((e) => [e.id, e]));
  const out: ChecklistEntry[] = [];
  for (const e of local) {
    const r = remoteById.get(e.id);
    const b = baseById.get(e.id);
    if (baseIds.has(e.id) && !r) {
      // deleted remotely: keep only if edited locally
      if (b && JSON.stringify(b) !== JSON.stringify(e)) out.push(e);
      continue;
    }
    const localChanged = !b || JSON.stringify(b) !== JSON.stringify(e);
    out.push(localChanged || !r ? e : r);
  }
  for (const r of remote) {
    if (localIds.has(r.id)) continue;
    if (baseIds.has(r.id)) continue; // deleted locally
    out.push(r); // added remotely
  }
  return out;
}
