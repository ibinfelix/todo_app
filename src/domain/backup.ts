import { z } from 'zod';
import { ItemSchema, type Item } from './item';
import { CategorySchema, type Category } from './category';

/** DAT-1/DAT-2: the user's own data as JSON. Contains no credentials. */
const BackupSchema = z.object({
  app: z.literal('todo-matrix'),
  version: z.literal(1),
  exportedAt: z.string(),
  items: z.array(ItemSchema),
  categories: z.array(CategorySchema),
});

export function exportJson(d: { userId: string; items: Item[]; categories: Category[]; now?: string }): string {
  return JSON.stringify(
    {
      app: 'todo-matrix',
      version: 1,
      exportedAt: d.now ?? new Date().toISOString(),
      items: d.items.filter((i) => i.ownerId === d.userId),
      categories: d.categories.filter((c) => c.ownerId === d.userId),
    },
    null,
    2,
  );
}

export function importJson(text: string, ctx: { userId: string; existingIds: Set<string> }): { items: Item[]; categories: Category[] } {
  const data = BackupSchema.parse(JSON.parse(text));
  return {
    items: data.items.filter((i) => !ctx.existingIds.has(i.id)).map((i) => ({ ...i, ownerId: ctx.userId, memberIds: [] })),
    categories: data.categories.filter((c) => !ctx.existingIds.has(c.id)).map((c) => ({ ...c, ownerId: ctx.userId, memberIds: [] })),
  };
}
