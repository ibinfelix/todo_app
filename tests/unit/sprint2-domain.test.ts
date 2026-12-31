import { describe, it, expect } from 'vitest';
import { createIdea, type Item } from '../../src/domain/item';
import { promote, setStage, setPriority, moveToQuadrant, orderBetween, reorderedValue, mergeItems, archive } from '../../src/domain/workflow';
import { defaultCategories, CATEGORY_COLORS, CategorySchema, renameCategory, recolorCategory, archiveCategory, createCategory } from '../../src/domain/category';
import { applyFilter, quickView, type Filter } from '../../src/domain/filter';

let seq = 0;
const mk = (over: Partial<Item> = {}): Item => ({ ...createIdea({ ownerId: 'u1', title: `item ${seq}` }, () => `id${seq++}`), ...over });

describe('[CUR-5][CUR-6] stages', () => {
  it('promote moves an idea or curated item to task', () => {
    expect(promote(mk()).stage).toBe('task');
    expect(promote(mk({ stage: 'curated' })).stage).toBe('task');
    expect(promote(mk({ stage: 'scheduled' })).stage).toBe('scheduled');
  });
  it('setStage to done records completedAt; leaving done clears it', () => {
    const d = setStage(mk({ stage: 'task' }), 'done', () => 'T');
    expect(d).toMatchObject({ stage: 'done', completedAt: 'T' });
    expect(setStage(d, 'task').completedAt).toBeNull();
  });
});

describe('[CUR-2] priority', () => {
  it('sets P1..P4 and rejects others', () => {
    expect(setPriority(mk(), 1).priority).toBe(1);
    expect(() => setPriority(mk(), 5 as never)).toThrow();
  });
});

describe('[PRI-2] quadrant moves set flags', () => {
  it.each([
    ['Q1', true, true], ['Q2', false, true], ['Q3', true, false], ['Q4', false, false], [null, null, null],
  ] as const)('%s', (q, u, i) => {
    const m = moveToQuadrant(mk(), q);
    expect([m.urgent, m.important]).toEqual([u, i]);
    expect(m.stage).toBe('task'); // an idea dropped on the matrix becomes a task
  });
});

describe('[PRI-3][CUR-6] manual order', () => {
  it('orderBetween returns a value strictly between neighbours', () => {
    expect(orderBetween(1, 2)).toBeGreaterThan(1);
    expect(orderBetween(1, 2)).toBeLessThan(2);
    expect(orderBetween(undefined, 5)).toBeLessThan(5);
    expect(orderBetween(5, undefined)).toBeGreaterThan(5);
    expect(orderBetween(undefined, undefined)).toBe(0);
  });
  it('reorderedValue places an item at a target index in a list', () => {
    const list = [mk({ order: 10 }), mk({ order: 20 }), mk({ order: 30 })];
    const moved = list[2]!;
    const v = reorderedValue(list, moved.id, 0);
    expect(v).toBeLessThan(10);
    const v2 = reorderedValue(list, list[0]!.id, 2);
    expect(v2).toBeGreaterThan(30);
    const v3 = reorderedValue(list, list[0]!.id, 1);
    expect(v3).toBeGreaterThan(20);
    expect(v3).toBeLessThan(30);
  });
});

describe('[CUR-3][CUR-4] archive and merge', () => {
  it('archive sets stage archived', () => {
    expect(archive(mk()).stage).toBe('archived');
  });
  it('merge keeps first title, joins bodies and checklists', () => {
    const a = mk({ title: 'A', body: 'one', checklist: [{ id: 'c1', text: 'x', done: false }] });
    const b = mk({ title: 'B', body: 'two', checklist: [{ id: 'c2', text: 'y', done: true }] });
    const m = mergeItems([a, b]);
    expect(m.id).toBe(a.id);
    expect(m.title).toBe('A');
    expect(m.body).toBe('one\n\ntwo');
    expect(m.checklist.map((c) => c.id)).toEqual(['c1', 'c2']);
    expect(() => mergeItems([a])).toThrow();
  });
});

describe('[CAT-1][CAT-2] categories', () => {
  it('defaults: Adhoc, Work, Personal, Chores, Wishlist with distinct colors', () => {
    const cats = defaultCategories('u1');
    expect(cats.map((c) => c.name)).toEqual(['Adhoc', 'Work', 'Personal', 'Chores', 'Wishlist']);
    expect(new Set(cats.map((c) => c.color)).size).toBe(5);
    cats.forEach((c) => expect(CategorySchema.parse(c)).toEqual(c));
  });
  it('create, rename, recolor (palette only), archive', () => {
    const c = createCategory('u1', 'Garden', CATEGORY_COLORS[3]!);
    expect(renameCategory(c, ' Yard ').name).toBe('Yard');
    expect(() => renameCategory(c, '  ')).toThrow();
    expect(recolorCategory(c, CATEGORY_COLORS[0]!).color).toBe(CATEGORY_COLORS[0]);
    expect(() => recolorCategory(c, '#ff00ff')).toThrow();
    expect(archiveCategory(c).archived).toBe(true);
    expect(CATEGORY_COLORS).toHaveLength(10);
  });
});

describe('[FLT-1][FLT-2] filters and quick views', () => {
  const today = '2026-12-30';
  const items = [
    mk({ title: 'idea' }),
    mk({ title: 'q1 work', stage: 'task', urgent: true, important: true, categoryId: 'work', priority: 1 }),
    mk({ title: 'q2', stage: 'task', urgent: false, important: true }),
    mk({ title: 'due today', stage: 'scheduled', schedule: { date: today, start: null, end: null } }),
    mk({ title: 'overdue', stage: 'scheduled', schedule: { date: '2026-12-01', start: null, end: null } }),
    mk({ title: 'in 5 days', stage: 'scheduled', schedule: { date: '2027-01-04', start: null, end: null } }),
    mk({ title: 'done', stage: 'done' }),
    mk({ title: 'archived', stage: 'archived' }),
    mk({ title: 'shared to me', ownerId: 'u2', memberIds: ['u1'], stage: 'task' }),
  ];
  const ctx = { userId: 'u1', today };
  const titles = (f: Filter) => applyFilter(items, f, ctx).map((i) => i.title);

  it('quick views', () => {
    expect(titles(quickView('inbox'))).toEqual(['idea']);
    expect(titles(quickView('today'))).toEqual(['due today', 'overdue']);
    expect(titles(quickView('overdue'))).toEqual(['overdue']);
    expect(titles(quickView('upcoming'))).toEqual(['due today', 'in 5 days']);
    expect(titles(quickView('Q1'))).toEqual(['q1 work']);
    expect(titles(quickView('shared'))).toEqual(['shared to me']);
    expect(titles(quickView('done'))).toEqual(['done']);
    expect(titles(quickView('archived'))).toEqual(['archived']);
  });
  it('archived items are hidden unless explicitly requested', () => {
    expect(titles({})).not.toContain('archived');
  });
  it('combines filters with AND, including text search', () => {
    expect(titles({ quadrants: ['Q1', 'Q2'], text: 'WORK' })).toEqual(['q1 work']);
    expect(titles({ priorities: [1], categoryIds: ['work'] })).toEqual(['q1 work']);
    expect(titles({ categoryIds: ['nope'] })).toEqual([]);
  });
});
