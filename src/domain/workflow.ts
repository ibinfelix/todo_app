import { ItemSchema, nowIso, type Clock, type Item, type Priority, type Quadrant, type Stage } from './item';

/** CUR-5: idea/curated -> task; later stages unchanged. */
export function promote(item: Item): Item {
  return item.stage === 'idea' || item.stage === 'curated' ? { ...item, stage: 'task' } : item;
}

/** CUR-6/SCH-7: explicit stage change; done records completedAt. */
export function setStage(item: Item, stage: Stage, now: Clock = nowIso): Item {
  return { ...item, stage, completedAt: stage === 'done' ? now() : null };
}

export function setPriority(item: Item, priority: Priority): Item {
  return ItemSchema.parse({ ...item, priority });
}

export function archive(item: Item): Item {
  return { ...item, stage: 'archived' };
}

const FLAGS: Record<Quadrant, [boolean, boolean]> = { Q1: [true, true], Q2: [false, true], Q3: [true, false], Q4: [false, false] };

/** PRI-2: dropping on a quadrant sets urgent/important; null = Unsorted. */
export function moveToQuadrant(item: Item, q: Quadrant | null): Item {
  const [urgent, important] = q ? FLAGS[q] : [null, null];
  return { ...promote(item), urgent, important };
}

/** A sort key strictly between two neighbours (fractional ordering). */
export function orderBetween(before: number | undefined, after: number | undefined): number {
  if (before === undefined && after === undefined) return 0;
  if (before === undefined) return after! - 1;
  if (after === undefined) return before + 1;
  return (before + after) / 2;
}

/** PRI-3/CUR-6: new order value for `id` when moved to `toIndex` within `list` (sorted by order). */
export function reorderedValue(list: Item[], id: string, toIndex: number): number {
  const rest = list.filter((i) => i.id !== id);
  const idx = Math.max(0, Math.min(toIndex, rest.length));
  return orderBetween(rest[idx - 1]?.order, rest[idx]?.order);
}

/** CUR-4: merge into the first item; caller deletes the others. */
export function mergeItems(items: Item[]): Item {
  if (items.length < 2) throw new Error('merge_needs_two');
  const first = items[0]!;
  return {
    ...first,
    body: items.map((i) => i.body).filter(Boolean).join('\n\n'),
    checklist: items.flatMap((i) => i.checklist),
  };
}
