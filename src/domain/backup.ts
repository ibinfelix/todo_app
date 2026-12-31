import { z } from 'zod';
import { ItemSchema, type Item } from './item';
import { CategorySchema, type Category } from './category';
import { ShareSchema, type Share } from './sharing';

/** DAT-1/DAT-2: the user's own data as JSON. Contains no credentials. */
const BackupSchema = z.object({
  app: z.literal('todo-matrix'),
  version: z.literal(1),
  exportedAt: z.string(),
  items: z.array(ItemSchema),
  categories: z.array(CategorySchema),
  shares: z.array(ShareSchema).default([]),
});

export function exportJson(d: { userId: string; items: Item[]; categories: Category[]; shares?: Share[]; now?: string }): string {
  return JSON.stringify(
    {
      app: 'todo-matrix',
      version: 1,
      exportedAt: d.now ?? new Date().toISOString(),
      items: d.items.filter((i) => i.ownerId === d.userId),
      categories: d.categories.filter((c) => c.ownerId === d.userId),
      shares: (d.shares ?? []).filter((s) => s.inviterId === d.userId),
    },
    null,
    2,
  );
}

export function importJson(
  text: string,
  ctx: { userId: string; existingIds: Set<string> },
): { items: Item[]; categories: Category[]; shares: Share[] } {
  const data = BackupSchema.parse(JSON.parse(text));
  const items = data.items.filter((i) => !ctx.existingIds.has(i.id)).map((i) => ({ ...i, ownerId: ctx.userId, memberIds: [] }));
  const categories = data.categories.filter((c) => !ctx.existingIds.has(c.id)).map((c) => ({ ...c, ownerId: ctx.userId, memberIds: [] }));
  const restored = new Set([...items, ...categories].map((d) => d.id));
  const shares = data.shares
    .filter((s) => restored.has(s.targetId) && s.inviteeId !== ctx.userId && !ctx.existingIds.has(s.id))
    .map((s) => ({ ...s, inviterId: ctx.userId }));
  return { items, categories, shares };
}
