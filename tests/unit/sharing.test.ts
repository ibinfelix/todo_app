import { describe, it, expect } from 'vitest';
import { createIdea, type Item } from '../../src/domain/item';
import { createCategory, CATEGORY_COLORS } from '../../src/domain/category';
import {
  createShare, assertOwner, SharingError, withMembers, canAccessItem, canAccessCategory, checkWrite, mergeChecklist, ShareSchema,
} from '../../src/domain/sharing';

const A = 'alice', B = 'bob', C = 'carol';
const work = createCategory(A, 'Work', CATEGORY_COLORS[0]);
const item = (over: Partial<Item> = {}) => ({ ...createIdea({ ownerId: A, title: 'x' }), ...over });

describe('[SHR-1][SHR-2][SHR-3] invites are owner-only', () => {
  it('owner can invite another user to an item or a category', () => {
    const it1 = item();
    const s = createShare({ targetType: 'item', target: it1, actorId: A, inviteeId: B });
    expect(ShareSchema.parse(s)).toMatchObject({ targetType: 'item', targetId: it1.id, inviterId: A, inviteeId: B });
    expect(createShare({ targetType: 'category', target: work, actorId: A, inviteeId: B }).targetId).toBe(work.id);
  });
  it('members cannot invite; nobody invites the owner; unknown user is an error', () => {
    const it1 = item();
    expect(() => createShare({ targetType: 'item', target: it1, actorId: B, inviteeId: C })).toThrow(SharingError);
    expect(() => createShare({ targetType: 'item', target: it1, actorId: A, inviteeId: A })).toThrow('self');
    expect(() => createShare({ targetType: 'item', target: it1, actorId: A, inviteeId: null })).toThrow('unknown_user');
  });
  it('only the owner deletes, revokes or changes the category', () => {
    expect(() => assertOwner(item(), B)).toThrow('not_owner');
    expect(() => assertOwner(item(), A)).not.toThrow();
  });
});

describe('[SHR-2][SHR-5][SHR-7] access and members derive from shares', () => {
  const direct = item({ title: 'direct' });
  const inCat = item({ title: 'in work', categoryId: work.id });
  const priv = item({ title: 'private' });
  const shares = [
    createShare({ targetType: 'item', target: direct, actorId: A, inviteeId: B }),
    createShare({ targetType: 'category', target: work, actorId: A, inviteeId: C }),
  ];
  const ctx = { shares, categories: [work] };
  it('direct item share, category share (current and future items), and isolation', () => {
    expect(canAccessItem(direct, B, ctx)).toBe(true);
    expect(canAccessItem(inCat, C, ctx)).toBe(true);
    expect(canAccessItem(item({ categoryId: work.id }), C, ctx)).toBe(true); // future item
    expect(canAccessItem(priv, B, ctx)).toBe(false);
    expect(canAccessItem(inCat, B, ctx)).toBe(false);
    expect(canAccessCategory(work, C, ctx)).toBe(true);
    expect(canAccessCategory(work, B, ctx)).toBe(false);
  });
  it('withMembers fills memberIds from item and category shares', () => {
    const [d, c, p] = withMembers([direct, inCat, priv], [work], shares).items;
    expect(d!.memberIds).toEqual([B]);
    expect(c!.memberIds).toEqual([C]);
    expect(p!.memberIds).toEqual([]);
    expect(withMembers([], [work], shares).categories[0]!.memberIds).toEqual([C]);
  });
  it('write rules mirror the database policies', () => {
    expect(() => checkWrite('items', { ...direct, title: 'edited' }, direct, B, ctx)).not.toThrow(); // member edit
    expect(() => checkWrite('items', { ...direct, categoryId: work.id }, direct, B, ctx)).toThrow('not_owner'); // member re-categorises
    expect(() => checkWrite('items', item({ ownerId: B }), undefined, A, ctx)).toThrow('not_owner'); // insert for someone else
    expect(() => checkWrite('items', { ...priv, title: 'hack' }, priv, B, ctx)).toThrow('forbidden');
    expect(() => checkWrite('categories', { ...work, name: 'mine now' }, work, C, ctx)).toThrow('not_owner');
    expect(() => checkWrite('shares', createShare({ targetType: 'item', target: direct, actorId: A, inviteeId: C }), undefined, B, ctx)).toThrow('not_owner');
  });
});

describe('[SHR-6] checklist entries merge by id', () => {
  const e = (id: string, text: string, done = false) => ({ id, text, done });
  it('keeps remote additions, applies local edits and deletions', () => {
    const base = [e('1', 'milk'), e('2', 'eggs')];
    const local = [e('1', 'milk', true), e('3', 'bread')]; // checked milk, removed eggs, added bread
    const remote = [e('1', 'milk'), e('2', 'eggs'), e('4', 'jam')]; // someone added jam
    expect(mergeChecklist(base, local, remote).map((x) => [x.id, x.done])).toEqual([['1', true], ['3', false], ['4', false]]);
  });
  it('a remote deletion of an untouched entry wins', () => {
    const base = [e('1', 'a'), e('2', 'b')];
    expect(mergeChecklist(base, base, [e('1', 'a')]).map((x) => x.id)).toEqual(['1']);
  });
});
