import { openDB, type IDBPDatabase } from 'idb';
import { KINDS, type Collections, type Kind, type RemoteStorage } from './Storage';
import { assertDelete, assertPut, visible, type Snapshot } from './localRules';

/**
 * Device-local "server" used when no Supabase project is configured
 * (development, demos, e2e). Same visibility and write rules as production RLS.
 */
export class IndexedDBAdapter implements RemoteStorage {
  private dbp: Promise<IDBPDatabase>;
  private channel: BroadcastChannel | null;

  constructor(private userId: string, dbName = 'todo-matrix-local-server') {
    this.dbp = openDB(dbName, 3, {
      upgrade(db) {
        for (const k of KINDS) if (!db.objectStoreNames.contains(k)) db.createObjectStore(k, { keyPath: 'id' });
      },
    });
    this.channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(dbName) : null;
  }

  private async snapshot(): Promise<Snapshot> {
    const db = await this.dbp;
    const tx = db.transaction([...KINDS]);
    const entries = await Promise.all(KINDS.map(async (k) => [k, await tx.objectStore(k).getAll()] as const));
    return Object.fromEntries(entries) as Snapshot;
  }

  async list<K extends Kind>(kind: K) {
    return visible(kind, await this.snapshot(), this.userId);
  }
  /** What a write check needs: shares, categories and the item(s) it touches (not every item). */
  private async writeContext(kind: Kind, id: string, targetItemId?: string): Promise<Snapshot> {
    const db = await this.dbp;
    const tx = db.transaction([...KINDS]);
    const [shares, categories] = await Promise.all([tx.objectStore('shares').getAll(), tx.objectStore('categories').getAll()]);
    const ids = [kind === 'items' ? id : null, targetItemId ?? null].filter((x): x is string => !!x);
    const items = (await Promise.all(ids.map((i) => tx.objectStore('items').get(i)))).filter(Boolean);
    return { shares, categories, items } as Snapshot;
  }

  async put<K extends Kind>(kind: K, doc: Collections[K]) {
    const target = kind === 'shares' && (doc as Collections['shares']).targetType === 'item' ? (doc as Collections['shares']).targetId : undefined;
    assertPut(kind, doc, await this.writeContext(kind, doc.id, target), this.userId);
    await (await this.dbp).put(kind, doc);
    this.channel?.postMessage('change');
  }
  async delete(kind: Kind, id: string) {
    const db = await this.dbp;
    const existing = kind === 'shares' ? ((await db.get('shares', id)) as Collections['shares'] | undefined) : undefined;
    const target = existing?.targetType === 'item' ? existing.targetId : undefined;
    if (!assertDelete(kind, id, await this.writeContext(kind, id, target), this.userId)) return;
    await (await this.dbp).delete(kind, id);
    this.channel?.postMessage('change');
  }
  subscribe(onChange: () => void) {
    if (!this.channel) return () => {};
    const ch = this.channel;
    const h = () => onChange();
    ch.addEventListener('message', h);
    return () => ch.removeEventListener('message', h);
  }
}
