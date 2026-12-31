import type { Item } from '../domain/item';
import type { Category } from '../domain/category';
import type { Share } from '../domain/sharing';

export interface Collections {
  items: Item;
  categories: Category;
  shares: Share;
}
export type Kind = keyof Collections;
export const KINDS: Kind[] = ['items', 'categories', 'shares'];

/** The only seam to persistence (SRS C-5). Adapters: Memory/IndexedDB (dev, tests), Supabase (production). */
export interface RemoteStorage {
  list<K extends Kind>(kind: K): Promise<Collections[K][]>;
  put<K extends Kind>(kind: K, doc: Collections[K]): Promise<void>;
  delete(kind: Kind, id: string): Promise<void>;
  /** Optional push channel for remote changes (realtime). Returns an unsubscribe. */
  subscribe?(onChange: () => void): () => void;
}

export class NetworkError extends Error {
  constructor(msg = 'network') {
    super(msg);
  }
}
