import { describe, it, expect } from 'vitest';
import {
  createIdea, quadrantOf, addChecklistEntry, toggleChecklistEntry, editChecklistEntry,
  removeChecklistEntry, moveChecklistEntry, checklistProgress, ItemSchema,
} from '../../src/domain/item';

describe('[CAP-1] capture creates an idea', () => {
  it('creates an item with stage=idea, default P4, no quadrant flags', () => {
    const it1 = createIdea({ ownerId: 'u1', title: '  Buy paint  ' }, () => 'id1', () => '2026-12-30T10:00:00.000Z');
    expect(it1).toMatchObject({ id: 'id1', ownerId: 'u1', stage: 'idea', title: 'Buy paint', priority: 4, urgent: null, important: null, body: '', checklist: [] });
    expect(ItemSchema.parse(it1)).toEqual(it1);
  });
  it('rejects an empty title', () => {
    expect(() => createIdea({ ownerId: 'u1', title: '   ' })).toThrow();
  });
});

describe('[PRI-4] quadrant from flags', () => {
  it.each([
    [true, true, 'Q1'], [false, true, 'Q2'], [true, false, 'Q3'], [false, false, 'Q4'], [null, true, null], [null, null, null],
  ] as const)('urgent=%s important=%s -> %s', (u, i, q) => {
    expect(quadrantOf({ urgent: u, important: i })).toBe(q);
  });
});

describe('[CAP-3] checklist inside an item', () => {
  const base = createIdea({ ownerId: 'u1', title: 'Trip' });
  it('adds, edits, toggles, reorders, removes entries and reports progress', () => {
    let it1 = addChecklistEntry(base, 'Passport', () => 'a');
    it1 = addChecklistEntry(it1, 'Tickets', () => 'b');
    it1 = addChecklistEntry(it1, 'Hotel', () => 'c');
    expect(checklistProgress(it1)).toEqual({ done: 0, total: 3 });
    it1 = toggleChecklistEntry(it1, 'b');
    expect(checklistProgress(it1)).toEqual({ done: 1, total: 3 });
    it1 = editChecklistEntry(it1, 'a', 'Passport + ID');
    it1 = moveChecklistEntry(it1, 'c', 0);
    expect(it1.checklist.map((e) => e.text)).toEqual(['Hotel', 'Passport + ID', 'Tickets']);
    it1 = removeChecklistEntry(it1, 'a');
    expect(it1.checklist.map((e) => e.id)).toEqual(['c', 'b']);
    expect(base.checklist).toEqual([]); // immutable
  });
});
