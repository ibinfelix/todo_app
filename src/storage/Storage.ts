import type { Item } from '../domain/item';

/** The only seam to persistence (SRS C-5). Adapters: Memory (tests), Supabase (production). */
export interface RemoteStorage {
  listItems(): Promise<Item[]>;
  putItem(item: Item): Promise<void>;
  deleteItem(id: string): Promise<void>;
  /** Optional push channel for remote changes (realtime). Returns an unsubscribe. */
  subscribe?(onChange: () => void): () => void;
}

export class NetworkError extends Error {
  constructor(msg = 'network') {
    super(msg);
  }
}
