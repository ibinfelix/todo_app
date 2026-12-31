import { describe, it, expect } from 'vitest';
import { createIdea } from '../../src/domain/item';
import { defaultCategories } from '../../src/domain/category';
import { exportJson, importJson } from '../../src/domain/backup';
import { createShare } from '../../src/domain/sharing';

describe('[DAT-1][DAT-2] JSON export / import', () => {
  const mine = createIdea({ ownerId: 'u1', title: 'mine' });
  const theirs = { ...createIdea({ ownerId: 'u2', title: 'theirs' }), memberIds: ['u1'] };
  const cats = defaultCategories('u1');
  it('exports only my own data, no secrets', () => {
    const json = exportJson({ userId: 'u1', items: [mine, theirs], categories: cats, now: '2026-12-30T00:00:00Z' });
    const parsed = JSON.parse(json);
    expect(parsed).toMatchObject({ app: 'todo-matrix', version: 1, exportedAt: '2026-12-30T00:00:00Z' });
    expect(parsed.items.map((i: { title: string }) => i.title)).toEqual(['mine']);
    expect(parsed.categories).toHaveLength(5);
    expect(json).not.toMatch(/password|hash|salt/i);
  });
  it('imports into the current account, skipping existing ids', () => {
    const json = exportJson({ userId: 'u1', items: [mine], categories: cats, now: 'x' });
    const res = importJson(json, { userId: 'u9', existingIds: new Set([mine.id]) });
    expect(res.items).toHaveLength(0);
    const res2 = importJson(json, { userId: 'u9', existingIds: new Set() });
    expect(res2.items[0]).toMatchObject({ title: 'mine', ownerId: 'u9', memberIds: [] });
    expect(res2.categories.every((c) => c.ownerId === 'u9')).toBe(true);
    expect(() => importJson('{"app":"other"}', { userId: 'u9', existingIds: new Set() })).toThrow();
  });
  it('includes my own shares and restores those whose target came along', () => {
    const share = createShare({ targetType: 'item', target: mine, actorId: 'u1', inviteeId: 'u2' });
    const foreign = createShare({ targetType: 'item', target: theirs, actorId: 'u2', inviteeId: 'u3' });
    const json = exportJson({ userId: 'u1', items: [mine, theirs], categories: cats, shares: [share, foreign], now: 'x' });
    expect(JSON.parse(json).shares.map((s: { id: string }) => s.id)).toEqual([share.id]);
    const res = importJson(json, { userId: 'u1', existingIds: new Set() });
    expect(res.shares).toHaveLength(1);
    expect(importJson(json, { userId: 'u1', existingIds: new Set([mine.id]) }).shares).toHaveLength(0);
  });
});
