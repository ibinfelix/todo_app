/**
 * Runs against a real Supabase (local via `supabase start`, or a project).
 * Needs SUPABASE_URL + SUPABASE_ANON_KEY; skipped otherwise. Run: npm run test:db
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { SupabaseAuthProvider } from '../../src/auth/SupabaseAuthProvider';
import { SupabaseAdapter } from '../../src/storage/SupabaseAdapter';
import { createIdea, type Item } from '../../src/domain/item';
import { createCategory, CATEGORY_COLORS } from '../../src/domain/category';

const URL = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_ANON_KEY;
const run = URL && KEY ? describe : describe.skip;

const client = () => createClient(URL!, KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
const uname = (p: string) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

async function user(prefix: string) {
  const sb = client();
  const auth = new SupabaseAuthProvider(sb);
  const s = await auth.signUp(uname(prefix), 'password123');
  return { sb, auth, s, store: new SupabaseAdapter(sb, s.userId) };
}

async function share(sb: SupabaseClient, type: 'item' | 'category', targetId: string, inviteeId: string) {
  const { error } = await sb.from('shares').insert({ target_type: type, target_id: targetId, invitee_id: inviteeId });
  if (error) throw new Error(error.message);
}

async function category(store: SupabaseAdapter, ownerId: string, name: string) {
  const c = createCategory(ownerId, name, CATEGORY_COLORS[0]);
  await store.put('categories', c);
  return c.id;
}

run('Supabase backend (ADR-001 B)', () => {
  let a: Awaited<ReturnType<typeof user>>;
  let b: Awaited<ReturnType<typeof user>>;
  beforeAll(async () => {
    a = await user('alice');
    b = await user('bob');
  });

  it('[AUTH-1][AUTH-2] username sign-up via placeholder email; duplicates rejected', async () => {
    expect(a.s.username).toMatch(/^alice/);
    const { data } = await a.sb.from('profiles').select('username').eq('id', a.s.userId).single();
    expect(data?.username).toBe(a.s.username);
    await expect(new SupabaseAuthProvider(client()).signUp(a.s.username.toUpperCase(), 'password123')).rejects.toThrow('username_taken');
  });

  it('[AUTH-3][AUTH-5] log in, wrong password rejected, change password', async () => {
    const auth = new SupabaseAuthProvider(client());
    await expect(auth.logIn(a.s.username, 'nope-nope')).rejects.toThrow('invalid_credentials');
    await auth.logIn(a.s.username, 'password123');
    await auth.changePassword('password123', 'password456');
    const again = new SupabaseAuthProvider(client());
    await expect(again.logIn(a.s.username, 'password123')).rejects.toThrow('invalid_credentials');
    await expect(again.logIn(a.s.username, 'password456')).resolves.toBeTruthy();
  });

  it('[SHR-7] unshared items are invisible to other users at the database level', async () => {
    const item = createIdea({ ownerId: a.s.userId, title: 'private' });
    await a.store.put('items', item);
    expect((await a.store.list('items')).map((i) => i.id)).toContain(item.id);
    expect((await b.store.list('items')).map((i) => i.id)).not.toContain(item.id);
    const { data } = await b.sb.from('items').select('id').eq('id', item.id);
    expect(data).toEqual([]);
    // b cannot overwrite it or spoof ownership
    await b.store.put('items', { ...item, title: 'hacked' }).catch(() => undefined);
    expect((await a.store.list('items')).find((i) => i.id === item.id)?.title).toBe('private');
    await expect(b.store.put('items', createIdea({ ownerId: a.s.userId, title: 'spoof' }))).rejects.toThrow();
  });

  it('[SHR-1][SHR-3][SHR-4] share an item: member edits, cannot delete; revoke removes access', async () => {
    const item = createIdea({ ownerId: a.s.userId, title: 'shared' });
    await a.store.put('items', item);
    expect(await a.auth.findUserId(b.s.username)).toBe(b.s.userId);
    await share(a.sb, 'item', item.id, b.s.userId);

    const seen = (await b.store.list('items')).find((i) => i.id === item.id);
    expect(seen?.title).toBe('shared');
    await b.store.put('items', { ...seen!, title: 'edited by bob' });
    expect((await a.store.list('items')).find((i) => i.id === item.id)?.title).toBe('edited by bob');

    await b.store.delete('items', item.id); // RLS: silently affects 0 rows
    expect((await a.store.list('items')).map((i) => i.id)).toContain(item.id);

    // only the owner can share / revoke
    await expect(share(b.sb, 'item', item.id, a.s.userId)).rejects.toThrow();
    await a.sb.from('shares').delete().eq('target_id', item.id).eq('invitee_id', b.s.userId);
    expect((await b.store.list('items')).map((i) => i.id)).not.toContain(item.id);
  });

  it('[SHR-2][SHR-3] sharing a category grants access to its items; only owner changes category', async () => {
    const work = await category(a.store, a.s.userId, 'Work');
    const other = await category(a.store, a.s.userId, 'Other');
    const item: Item = { ...createIdea({ ownerId: a.s.userId, title: 'in work' }), categoryId: work };
    await a.store.put('items', item);
    expect((await b.store.list('items')).map((i) => i.id)).not.toContain(item.id);
    await share(a.sb, 'category', work, b.s.userId);
    expect((await b.store.list('items')).map((i) => i.id)).toContain(item.id);
    // future items in the category are visible too
    const later: Item = { ...createIdea({ ownerId: a.s.userId, title: 'later' }), categoryId: work };
    await a.store.put('items', later);
    expect((await b.store.list('items')).map((i) => i.id)).toContain(later.id);
    // member cannot move it to another category
    await expect(b.store.put('items', { ...item, categoryId: other })).rejects.toThrow();
  });

  it('[SHR-1] shares round-trip through the adapter; only the target owner can create them', async () => {
    const item = createIdea({ ownerId: a.s.userId, title: 'via adapter' });
    await a.store.put('items', item);
    const s = { id: crypto.randomUUID(), targetType: 'item' as const, targetId: item.id, inviterId: a.s.userId, inviteeId: b.s.userId, createdAt: new Date().toISOString() };
    await a.store.put('shares', s);
    expect((await b.store.list('shares')).find((x) => x.id === s.id)).toMatchObject({ targetType: 'item', targetId: item.id, inviteeId: b.s.userId });
    const forged = { ...s, id: crypto.randomUUID(), inviterId: b.s.userId, inviteeId: a.s.userId };
    await expect(b.store.put('shares', forged)).rejects.toThrow();
    await a.store.delete('shares', s.id);
    expect((await b.store.list('items')).map((i) => i.id)).not.toContain(item.id);
  });

  it('[SHR-4][SHR-6] realtime delivers a member-visible change', async () => {
    const item = createIdea({ ownerId: a.s.userId, title: 'live' });
    await a.store.put('items', item);
    await share(a.sb, 'item', item.id, b.s.userId);
    let fired = false;
    const off = b.store.subscribe(() => { fired = true; });
    // The channel joins asynchronously (slower under load): keep editing until a change arrives.
    const t0 = Date.now();
    for (let n = 2; !fired && Date.now() - t0 < 10_000; n++) {
      await a.store.put('items', { ...item, title: `live ${n}` });
      for (let i = 0; i < 10 && !fired; i++) await new Promise((r) => setTimeout(r, 100));
    }
    off();
    expect(fired).toBe(true);
  });
});
