import { describe, it, expect } from 'vitest';
import { MemoryBackend, MemoryAdapter } from '../../src/storage/MemoryAdapter';
import { SyncedStore } from '../../src/storage/SyncedStore';
import { createIdea } from '../../src/domain/item';

let n = 0;
const dbName = () => `synced-test-${n++}`;

describe('[C-5] Storage interface: memory adapter visibility', () => {
  it('a user only lists own items or items they are a member of', async () => {
    const backend = new MemoryBackend();
    const a = new MemoryAdapter(backend, 'u1');
    const b = new MemoryAdapter(backend, 'u2');
    await a.put('items', createIdea({ ownerId: 'u1', title: 'mine' }));
    await b.put('items', createIdea({ ownerId: 'u2', title: 'theirs' }));
    expect((await a.list('items')).map((i) => i.title)).toEqual(['mine']);
    expect((await b.list('items')).map((i) => i.title)).toEqual(['theirs']);
  });
});

describe('[CAP-5][NFR-7] offline capture and sync', () => {
  it('saves while offline, survives reload, and flushes when back online', async () => {
    const backend = new MemoryBackend();
    const remote = new MemoryAdapter(backend, 'u1');
    const name = dbName();
    const store = new SyncedStore(remote, { dbName: name, userId: 'u1' });
    await store.init();
    backend.offline = true;
    await store.putItem(createIdea({ ownerId: 'u1', title: 'offline idea' }));
    expect(store.pendingCount()).toBe(1);
    expect(store.items().map((i) => i.title)).toEqual(['offline idea']);
    expect(await backend.allItems()).toHaveLength(0);

    // simulate page reload while offline
    const reloaded = new SyncedStore(remote, { dbName: name, userId: 'u1' });
    await reloaded.init();
    expect(reloaded.items().map((i) => i.title)).toEqual(['offline idea']);
    expect(reloaded.pendingCount()).toBe(1);

    backend.offline = false;
    await reloaded.flush();
    expect(reloaded.pendingCount()).toBe(0);
    expect((await backend.allItems()).map((i) => i.title)).toEqual(['offline idea']);
  });
  it('applies deletes through the outbox', async () => {
    const backend = new MemoryBackend();
    const store = new SyncedStore(new MemoryAdapter(backend, 'u1'), { dbName: dbName(), userId: 'u1' });
    await store.init();
    const it1 = createIdea({ ownerId: 'u1', title: 'x' });
    await store.putItem(it1);
    await store.deleteItem(it1.id);
    expect(store.items()).toHaveLength(0);
    expect(await backend.allItems()).toHaveLength(0);
  });
  it('picks up remote changes on refresh', async () => {
    const backend = new MemoryBackend();
    const store = new SyncedStore(new MemoryAdapter(backend, 'u1'), { dbName: dbName(), userId: 'u1' });
    await store.init();
    await new MemoryAdapter(backend, 'u1').put('items', createIdea({ ownerId: 'u1', title: 'from other device' }));
    await store.refresh();
    expect(store.items().map((i) => i.title)).toEqual(['from other device']);
  });
});

describe('[C-5] IndexedDB local server adapter', () => {
  it('persists across adapter instances and enforces visibility', async () => {
    const { IndexedDBAdapter } = await import('../../src/storage/IndexedDBAdapter');
    const name = `local-server-${n++}`;
    const a = new IndexedDBAdapter('u1', name);
    await a.put('items', createIdea({ ownerId: 'u1', title: 'kept' }));
    expect((await new IndexedDBAdapter('u1', name).list('items')).map((i) => i.title)).toEqual(['kept']);
    expect(await new IndexedDBAdapter('u2', name).list('items')).toEqual([]);
    await expect(new IndexedDBAdapter('u2', name).put('items', createIdea({ ownerId: 'u1', title: 'spoof' }))).rejects.toThrow('forbidden');
  });
});

describe('[CAT-2][CAP-5] categories sync through the same offline store', () => {
  it('stores categories offline and flushes them', async () => {
    const { defaultCategories } = await import('../../src/domain/category');
    const backend = new MemoryBackend();
    const store = new SyncedStore(new MemoryAdapter(backend, 'u1'), { dbName: dbName(), userId: 'u1' });
    await store.init();
    backend.offline = true;
    for (const c of defaultCategories('u1')) await store.put('categories', c);
    expect(store.categories().map((c) => c.name)).toEqual(['Adhoc', 'Work', 'Personal', 'Chores', 'Wishlist']);
    expect(backend.all('categories')).toHaveLength(0);
    backend.offline = false;
    await store.flush();
    expect(backend.all('categories')).toHaveLength(5);
  });
});
