import { quadrantOf, type Item, type Priority, type Quadrant, type Stage } from './item';

/** FLT-2: all present fields combine with AND. */
export interface Filter {
  stages?: Stage[];
  priorities?: Priority[];
  quadrants?: Quadrant[];
  categoryIds?: string[];
  ownership?: 'owned' | 'shared';
  due?: 'today' | 'upcoming' | 'overdue';
  text?: string;
}

export type QuickViewId = 'today' | 'upcoming' | 'overdue' | 'inbox' | Quadrant | 'shared' | 'done' | 'archived';
export const QUICK_VIEWS: QuickViewId[] = ['today', 'upcoming', 'overdue', 'inbox', 'Q1', 'Q2', 'Q3', 'Q4', 'shared', 'done', 'archived'];

const OPEN: Stage[] = ['idea', 'curated', 'task', 'scheduled'];

/** FLT-1 / SRS §8 quick-view rules. */
export function quickView(id: QuickViewId): Filter {
  switch (id) {
    case 'today': return { due: 'today', stages: OPEN };
    case 'upcoming': return { due: 'upcoming', stages: OPEN };
    case 'overdue': return { due: 'overdue', stages: OPEN };
    case 'inbox': return { stages: ['idea'] };
    case 'shared': return { ownership: 'shared' };
    case 'done': return { stages: ['done'] };
    case 'archived': return { stages: ['archived'] };
    default: return { quadrants: [id], stages: ['task', 'scheduled'] };
  }
}

export const categoryView = (categoryId: string): Filter => ({ categoryIds: [categoryId] });

function addDays(iso: string, n: number) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function applyFilter(items: Item[], f: Filter, ctx: { userId: string; today: string }): Item[] {
  const text = f.text?.trim().toLowerCase();
  const week = addDays(ctx.today, 6);
  return items.filter((i) => {
    if (f.stages ? !f.stages.includes(i.stage) : i.stage === 'archived') return false;
    if (f.priorities && !f.priorities.includes(i.priority)) return false;
    if (f.quadrants) {
      const q = quadrantOf(i);
      if (!q || !f.quadrants.includes(q)) return false;
    }
    if (f.categoryIds && (!i.categoryId || !f.categoryIds.includes(i.categoryId))) return false;
    if (f.ownership === 'owned' && i.ownerId !== ctx.userId) return false;
    if (f.ownership === 'shared' && i.ownerId === ctx.userId) return false;
    if (f.due) {
      const d = i.schedule?.date;
      if (!d) return false;
      if (f.due === 'today' && d > ctx.today) return false;
      if (f.due === 'overdue' && d >= ctx.today) return false;
      if (f.due === 'upcoming' && (d < ctx.today || d > week)) return false;
    }
    if (text && !`${i.title}\n${i.body}`.toLowerCase().includes(text)) return false;
    return true;
  });
}

export const todayIso = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
