import { openDB, type IDBPDatabase } from 'idb';
import type { Item } from '../domain/item';
import { canSee } from './MemoryAdapter';
import type { RemoteStorage } from './Storage';

/**
 * Device-local "server" used when no Supabase project is configured
 * (development, demos, e2e). Same visibility rules as production RLS.
 */
export class IndexedDBAdapter implements RemoteStorage {
  private dbp: Promise<IDBPDatabase>;
  private channel: BroadcastChannel | null;

  constructor(private userId: string, dbName = 'todo-matrix-local-server') {
    this.dbp = openDB(dbName, 1, {
      upgrade(db) {
        db.createObjectStore('items', { keyPath: 'id' });
      },
    });
    this.channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(dbName) : null;
  }

  async listItems() {
    const all = (await (await this.dbp).getAll('items')) as Item[];
    return all.filter((i) => canSee(i, this.userId));
  }
  async putItem(item: Item) {
    const db = await this.dbp;
    const existing = (await db.get('items', item.id)) as Item | undefined;
    if (existing ? !canSee(existing, this.userId) : item.ownerId !== this.userId) throw new Error('forbidden');
    await db.put('items', item);
    this.channel?.postMessage('change');
  }
  async deleteItem(id: string) {
    const db = await this.dbp;
    const existing = (await db.get('items', id)) as Item | undefined;
    if (!existing) return;
    if (existing.ownerId !== this.userId) throw new Error('forbidden');
    await db.delete('items', id);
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
