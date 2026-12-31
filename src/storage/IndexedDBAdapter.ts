import { openDB, type IDBPDatabase } from 'idb';
import { canSee, KINDS, type Collections, type Doc, type Kind, type RemoteStorage } from './Storage';

/**
 * Device-local "server" used when no Supabase project is configured
 * (development, demos, e2e). Same visibility rules as production RLS.
 */
export class IndexedDBAdapter implements RemoteStorage {
  private dbp: Promise<IDBPDatabase>;
  private channel: BroadcastChannel | null;

  constructor(private userId: string, dbName = 'todo-matrix-local-server') {
    this.dbp = openDB(dbName, 2, {
      upgrade(db) {
        for (const k of KINDS) if (!db.objectStoreNames.contains(k)) db.createObjectStore(k, { keyPath: 'id' });
      },
    });
    this.channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(dbName) : null;
  }

  async list<K extends Kind>(kind: K) {
    const all = (await (await this.dbp).getAll(kind)) as Doc[];
    return all.filter((d) => canSee(d, this.userId)) as Collections[K][];
  }
  async put<K extends Kind>(kind: K, doc: Collections[K]) {
    const db = await this.dbp;
    const existing = (await db.get(kind, doc.id)) as Doc | undefined;
    if (existing ? !canSee(existing, this.userId) : doc.ownerId !== this.userId) throw new Error('forbidden');
    await db.put(kind, doc);
    this.channel?.postMessage('change');
  }
  async delete(kind: Kind, id: string) {
    const db = await this.dbp;
    const existing = (await db.get(kind, id)) as Doc | undefined;
    if (!existing) return;
    if (existing.ownerId !== this.userId) throw new Error('forbidden');
    await db.delete(kind, id);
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
