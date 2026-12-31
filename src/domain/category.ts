import { z } from 'zod';
import { newId, nowIso } from './item';

/** CAT-2: 10 muted hues for category dots (UI-3). */
export const CATEGORY_COLORS = [
  '#8c6d5a', '#5f8a6e', '#6b7fa8', '#a07a9c', '#b08a4a',
  '#5b8f95', '#9a6464', '#7d8a4f', '#7a6fa3', '#8a8a8a',
] as const;

export const CategorySchema = z.object({
  id: z.string().min(1),
  ownerId: z.string().min(1),
  name: z.string().min(1).max(60),
  color: z.enum(CATEGORY_COLORS),
  archived: z.boolean(),
  memberIds: z.array(z.string()),
  order: z.number(),
  updatedAt: z.string(),
});
export type Category = z.infer<typeof CategorySchema>;

export const DEFAULT_CATEGORY_NAMES = ['Adhoc', 'Work', 'Personal', 'Chores', 'Wishlist'] as const;

export function createCategory(ownerId: string, name: string, color: string, order = 0): Category {
  return CategorySchema.parse({ id: newId(), ownerId, name: name.trim(), color, archived: false, memberIds: [], order, updatedAt: nowIso() });
}

/** CAT-1: `label` lets the caller translate the default names into the user's language. */
export function defaultCategories(ownerId: string, label: (n: (typeof DEFAULT_CATEGORY_NAMES)[number]) => string = (n) => n): Category[] {
  return DEFAULT_CATEGORY_NAMES.map((n, i) => createCategory(ownerId, label(n), CATEGORY_COLORS[i]!, i));
}

export const renameCategory = (c: Category, name: string) => CategorySchema.parse({ ...c, name: name.trim(), updatedAt: nowIso() });
export const recolorCategory = (c: Category, color: string) => CategorySchema.parse({ ...c, color, updatedAt: nowIso() });
export const archiveCategory = (c: Category, archived = true) => ({ ...c, archived, updatedAt: nowIso() });
