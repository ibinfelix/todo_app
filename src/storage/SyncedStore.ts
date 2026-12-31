import { openDB, type IDBPDatabase } from 'idb';
import { ItemSchema, type Item } from '../domain/item';
import type { RemoteStorage } from './Storage';

type Op = { op: 'put'; item: Item } | { op: 'delete'; id: string };
export type SyncStatus = 'online' | 'offline';

/**
 * Offline-first store (CAP-5, NFR-7): every change is applied to the local
 * IndexedDB cache immediately, queued in an outbox, and replayed to the remote.
 */
export class SyncedStore {
  private db!: IDBPDatabase;
  private map = new Map<string, Item>();
  private outbox: { key: number; op: Op }[] = [];
  private listeners = new Set<() => void>();
  private flushing: Promise<void> | null = null;
  private unsub: (() => void) | null = null;
  status: SyncStatus = 'online';

  constructor(private remote: RemoteStorage, private opts: { dbName: string; userId: string }) {}

  async init() {
    this.db = await openDB(`${this.opts.dbName}:${this.opts.userId}`, 1, {
      upgrade(db) {
        db.createObjectStore('items', { keyPath: 'id' });
        db.createObjectStore('outbox', { autoIncrement: true });
      },
    });
    for (const raw of await this.db.getAll('items')) {
      const parsed = ItemSchema.safeParse(raw);
      if (parsed.success) this.map.set(parsed.data.id, parsed.data);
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

  dispose() {
    this.unsub?.();
    if (this.refreshTimer) clearTimeout(this.refreshTimer);
    this.db?.close();
  }

  items(): Item[] {
    return [...this.map.values()].sort((a, b) => a.order - b.order);
  }
  get(id: string) {
    return this.map.get(id);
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

  async putItem(item: Item) {
    const valid = ItemSchema.parse(item);
    this.map.set(valid.id, valid);
    await this.db.put('items', valid);
    await this.enqueue({ op: 'put', item: valid });
  }

  async deleteItem(id: string) {
    this.map.delete(id);
    await this.db.delete('items', id);
    await this.enqueue({ op: 'delete', id });
  }

  private async enqueue(op: Op) {
    const key = (await this.db.add('outbox', op)) as number;
    this.outbox.push({ key, op });
    this.emit();
    await this.flush();
  }

  /** Replays the outbox in order; stops at the first network failure. */
  flush(): Promise<void> {
    // Start the body on a microtask so `this.flushing` is set before any
    // remote call can synchronously re-enter flush() via a change event.
    this.flushing ??= Promise.resolve().then(async () => {
      try {
        while (this.outbox.length) {
          const next = this.outbox[0]!;
          try {
            if (next.op.op === 'put') await this.remote.putItem(next.op.item);
            else await this.remote.deleteItem(next.op.id);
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
        this.emit();
      }
    });
    return this.flushing;
  }

  private refreshTimer: ReturnType<typeof setTimeout> | null = null;
  /** Coalesces bursts of remote change events into one refresh. */
  private scheduleRefresh() {
    if (this.refreshTimer) return;
    this.refreshTimer = setTimeout(() => {
      this.refreshTimer = null;
      void this.refresh().catch((e) => console.warn('refresh failed', e));
    }, 50);
  }

  /** Flush pending changes, then replace the cache with the server's view. */
  async refresh() {
    await this.flush();
    if (this.outbox.length) return;
    let remoteItems: Item[];
    try {
      remoteItems = await this.remote.listItems();
    } catch (e) {
      if (isNetwork(e)) return this.setStatus('offline');
      throw e;
    }
    this.setStatus('online');
    const next = new Map<string, Item>();
    for (const raw of remoteItems) {
      const parsed = ItemSchema.safeParse(raw);
      if (parsed.success) next.set(parsed.data.id, parsed.data);
    }
    const tx = this.db.transaction('items', 'readwrite');
    await tx.store.clear();
    for (const i of next.values()) await tx.store.put(i);
    await tx.done;
    this.map = next;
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
