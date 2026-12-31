import { z } from 'zod';

export const STAGES = ['idea', 'curated', 'task', 'scheduled', 'done', 'archived'] as const;
export type Stage = (typeof STAGES)[number];
export type Quadrant = 'Q1' | 'Q2' | 'Q3' | 'Q4';
export type Priority = 1 | 2 | 3 | 4;

export const ChecklistEntrySchema = z.object({
  id: z.string().min(1),
  text: z.string(),
  done: z.boolean(),
});
export type ChecklistEntry = z.infer<typeof ChecklistEntrySchema>;

export const ScheduleSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  start: z.string().regex(/^\d{2}:\d{2}$/).nullable(),
  end: z.string().regex(/^\d{2}:\d{2}$/).nullable(),
});
export type Schedule = z.infer<typeof ScheduleSchema>;

export const ItemSchema = z.object({
  id: z.string().min(1),
  ownerId: z.string().min(1),
  stage: z.enum(STAGES),
  title: z.string().min(1).max(500),
  body: z.string().max(20000),
  checklist: z.array(ChecklistEntrySchema),
  priority: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  urgent: z.boolean().nullable(),
  important: z.boolean().nullable(),
  categoryId: z.string().nullable(),
  schedule: ScheduleSchema.nullable(),
  rrule: z.string().nullable(),
  reminders: z.array(z.number().int().min(0)).max(3),
  memberIds: z.array(z.string()),
  order: z.number(),
  icsUid: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  completedAt: z.string().nullable(),
  updatedBy: z.string().nullable(),
});
export type Item = z.infer<typeof ItemSchema>;

export type IdGen = () => string;
export type Clock = () => string;
export const newId: IdGen = () => crypto.randomUUID();
export const nowIso: Clock = () => new Date().toISOString();

export function createIdea(
  input: { ownerId: string; title: string; body?: string },
  id: IdGen = newId,
  now: Clock = nowIso,
): Item {
  const title = input.title.trim();
  if (!title) throw new Error('title_required');
  const ts = now();
  return ItemSchema.parse({
    id: id(),
    ownerId: input.ownerId,
    stage: 'idea',
    title,
    body: input.body ?? '',
    checklist: [],
    priority: 4,
    urgent: null,
    important: null,
    categoryId: null,
    schedule: null,
    rrule: null,
    reminders: [],
    memberIds: [],
    order: -Date.parse(ts), // newest first by default
    icsUid: null,
    createdAt: ts,
    updatedAt: ts,
    completedAt: null,
    updatedBy: input.ownerId,
  });
}

export function quadrantOf(i: Pick<Item, 'urgent' | 'important'>): Quadrant | null {
  if (i.urgent === null || i.important === null) return null;
  if (i.urgent && i.important) return 'Q1';
  if (i.important) return 'Q2';
  if (i.urgent) return 'Q3';
  return 'Q4';
}

// --- checklist (CAP-3); all functions are pure and return a new item ---
const withChecklist = (item: Item, checklist: ChecklistEntry[]): Item => ({ ...item, checklist });

export function addChecklistEntry(item: Item, text: string, id: IdGen = newId): Item {
  return withChecklist(item, [...item.checklist, { id: id(), text, done: false }]);
}
export function editChecklistEntry(item: Item, entryId: string, text: string): Item {
  return withChecklist(item, item.checklist.map((e) => (e.id === entryId ? { ...e, text } : e)));
}
export function toggleChecklistEntry(item: Item, entryId: string): Item {
  return withChecklist(item, item.checklist.map((e) => (e.id === entryId ? { ...e, done: !e.done } : e)));
}
export function removeChecklistEntry(item: Item, entryId: string): Item {
  return withChecklist(item, item.checklist.filter((e) => e.id !== entryId));
}
export function moveChecklistEntry(item: Item, entryId: string, toIndex: number): Item {
  const list = [...item.checklist];
  const from = list.findIndex((e) => e.id === entryId);
  if (from < 0) return item;
  const [entry] = list.splice(from, 1);
  list.splice(Math.max(0, Math.min(toIndex, list.length)), 0, entry!);
  return withChecklist(item, list);
}
export function checklistProgress(item: Item): { done: number; total: number } {
  return { done: item.checklist.filter((e) => e.done).length, total: item.checklist.length };
}
