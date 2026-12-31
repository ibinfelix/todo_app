import { openDB, type IDBPDatabase } from 'idb';
import type { z } from 'zod';
import { ItemSchema, type Item } from '../domain/item';
import { CategorySchema, type Category } from '../domain/category';
import { ShareSchema, type Share } from '../domain/sharing';
import { KINDS, type Collections, type Kind, type RemoteStorage } from './Storage';

type Op = { kind: Kind; op: 'put'; doc: Collections[Kind] } | { kind: Kind; op: 'delete'; id: string };
export type SyncStatus = 'online' | 'offline';

const SCHEMAS: { [K in Kind]: z.ZodType<Collections[K]> } = { items: ItemSchema, categories: CategorySchema, shares: ShareSchema };

/**
 * Offline-first store (CAP-5, NFR-7): every change is applied to the local
 * IndexedDB cache immediately, queued in an outbox, and replayed to the remote.
 */
export class SyncedStore {
  private db!: IDBPDatabase;
  private maps: { [K in Kind]: Map<string, Collections[K]> } = { items: new Map(), categories: new Map(), shares: new Map() };
  private outbox: { key: number; op: Op }[] = [];
  private listeners = new Set<() => void>();
  private flushing: Promise<void> | null = null;
  private unsub: (() => void) | null = null;
  private refreshTimer: ReturnType<typeof setTimeout> | null = null;
  /** Bumped on every local write; a server snapshot fetched across a write is stale. */
  private localVersion = 0;
  status: SyncStatus = 'online';

  constructor(private remote: RemoteStorage, private opts: { dbName: string; userId: string }) {}

  async init() {
    this.db = await openDB(`${this.opts.dbName}:${this.opts.userId}`, 3, {
      upgrade(db) {
        for (const k of KINDS) if (!db.objectStoreNames.contains(k)) db.createObjectStore(k, { keyPath: 'id' });
        if (!db.objectStoreNames.contains('outbox')) db.createObjectStore('outbox', { autoIncrement: true });
      },
    });
    for (const k of KINDS) {
      for (const raw of await this.db.getAll(k)) this.accept(k, raw, this.maps[k]);
    }
    const tx = this.db.transaction('outbox');
    let cursor = await tx.store.openCursor();
    while (cursor) {
      this.outbox.push({ key: cursor.key as number, op: cursor.value as Op });
      cursor = await cursor.continue();
    }
    this.emit();
    this.unsub = this.remote.subscribe?.(() => this.scheduleRefresh()) ?? null;
    await this.refresh();
  }

  private accept<K extends Kind>(kind: K, raw: unknown, into: Map<string, Collections[K]>) {
    const parsed = SCHEMAS[kind].safeParse(raw);
    if (parsed.success) into.set(parsed.data.id, parsed.data);
  }

  dispose() {
    this.unsub?.();
    if (this.refreshTimer) clearTimeout(this.refreshTimer);
    this.db?.close();
  }

  items(): Item[] {
    return [...this.maps.items.values()].sort((a, b) => a.order - b.order);
  }
  categories(): Category[] {
    return [...this.maps.categories.values()].sort((a, b) => a.order - b.order);
  }
  shares(): Share[] {
    return [...this.maps.shares.values()];
  }
  get(id: string) {
    return this.maps.items.get(id);
  }
  pendingCount() {
    return this.outbox.length;
  }
  onChange(cb: () => void) {
    this.listeners.add(cb);
    return () => void this.listeners.delete(cb);
  }
  private emit() {
    for (const l of this.listeners) l();
  }

  putItem(item: Item) {
    return this.put('items', item);
  }
  deleteItem(id: string) {
    return this.delete('items', id);
  }

  async put<K extends Kind>(kind: K, doc: Collections[K]) {
    const valid = SCHEMAS[kind].parse(doc);
    (this.maps[kind] as Map<string, Collections[K]>).set(valid.id, valid);
    await this.commit(kind, { kind, op: 'put', doc: valid });
  }

  async delete(kind: Kind, id: string) {
    this.maps[kind].delete(id);
    await this.commit(kind, { kind, op: 'delete', id });
  }

  /** Cache write + outbox entry in ONE transaction: a reload can never keep one without the other (NFR-7). */
  private async commit(kind: Kind, op: Op) {
    this.localVersion++;
    const tx = this.db.transaction([kind, 'outbox'], 'readwrite');
    if (op.op === 'put') void tx.objectStore(kind).put(op.doc);
    else void tx.objectStore(kind).delete(op.id);
    const key = (await tx.objectStore('outbox').add(op)) as number;
    await tx.done;
    this.outbox.push({ key, op });
    this.emit();
    // Saved = durable on this device (offline-first). Upload continues in the background.
    void this.flush();
  }

  /** Replays the outbox in order; stops at the first network failure. */
  flush(): Promise<void> {
    // Start the body on a microtask so `this.flushing` is set before any
    // remote call can synchronously re-enter flush() via a change event.
    this.flushing ??= Promise.resolve().then(async () => {
      const hadWork = this.outbox.length > 0;
      try {
        while (this.outbox.length) {
          const next = this.outbox[0]!;
          try {
            if (next.op.op === 'put') await this.remote.put(next.op.kind, next.op.doc);
            else await this.remote.delete(next.op.kind, next.op.id);
          } catch (e) {
            if (isNetwork(e)) {
              this.setStatus('offline');
              return;
            }
            // Rejected by the server (e.g. permissions): drop the op, keep going.
            console.warn('sync op rejected', e);
          }
          await this.db.delete('outbox', next.key);
          this.outbox.shift();
          this.setStatus('online');
        }
      } finally {
        this.flushing = null;
        if (hadWork) this.emit();
      }
    });
    return this.flushing;
  }

  /** Coalesces bursts of remote change events into one refresh. */
  private scheduleRefresh() {
    if (this.refreshTimer) return;
    this.refreshTimer = setTimeout(() => {
      this.refreshTimer = null;
      void this.refresh().catch((e) => console.warn('refresh failed', e));
    }, 50);
  }

  /** Flush pending changes, then replace the cache with the server's view. */
  async refresh(): Promise<void> {
    await this.flush();
    if (this.outbox.length) return;
    const startedAt = this.localVersion;
    const fetched: { [K in Kind]?: unknown[] } = {};
    try {
      const lists = await Promise.all(KINDS.map((k) => this.remote.list(k)));
      KINDS.forEach((k, i) => (fetched[k] = lists[i]));
    } catch (e) {
      if (isNetwork(e)) return this.setStatus('offline');
      throw e;
    }
    // A local edit happened during the fetch (even if already uploaded): the snapshot may predate it.
    if (this.localVersion !== startedAt) return this.refresh();
    this.setStatus('online');
    const next: Record<string, Map<string, unknown>> = {};
    let changed = false;
    for (const k of KINDS) {
      const parsed = new Map<string, never>();
      for (const raw of fetched[k]!) this.accept(k, raw, parsed);
      // Keep the current object when the server copy is identical, so views don't re-render
      // (and lose keyboard focus) on a refresh that changed nothing.
      const cur = (this.maps as Record<Kind, Map<string, unknown>>)[k];
      const merged = new Map<string, unknown>();
      for (const [id, doc] of parsed) {
        const old = cur.get(id);
        const same = old !== undefined && stable(old) === stable(doc);
        merged.set(id, same ? old : doc);
        if (!same) changed = true;
      }
      if (merged.size !== cur.size) changed = true;
      next[k] = merged;
    }
    if (!changed) return;
    // Swap in memory and open the cache transaction synchronously: later commits queue behind it.
    for (const k of KINDS) (this.maps as Record<Kind, Map<string, unknown>>)[k] = next[k]!;
    const tx = this.db.transaction([...KINDS], 'readwrite');
    for (const k of KINDS) {
      const store = tx.objectStore(k);
      void store.clear();
      for (const d of next[k]!.values()) void store.put(d);
    }
    await tx.done;
    this.emit();
  }

  private setStatus(s: SyncStatus) {
    if (this.status !== s) {
      this.status = s;
      this.emit();
    }
  }
}

function isNetwork(e: unknown) {
  if (e instanceof Error && (e.name === 'NetworkError' || e.message === 'network' || e instanceof TypeError)) return true;
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

/** JSON with sorted keys: Postgres jsonb does not keep key order. */
function stable(v: unknown): string {
  return JSON.stringify(v, (_k, x: unknown) =>
    x && typeof x === 'object' && !Array.isArray(x)
      ? Object.fromEntries(Object.entries(x as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : 1)))
      : x,
  );
}
