import type { Item } from '../domain/item';
import { NetworkError, type RemoteStorage } from './Storage';

/** Shared in-memory "server" with row visibility like the production RLS policies. */
export class MemoryBackend {
  offline = false;
  private items = new Map<string, Item>();
  private listeners = new Set<() => void>();

  guard() {
    if (this.offline) throw new NetworkError();
  }
  async allItems() {
    return [...this.items.values()];
  }
  get(id: string) {
    return this.items.get(id);
  }
  set(item: Item) {
    this.items.set(item.id, structuredClone(item));
    this.emit();
  }
  remove(id: string) {
    this.items.delete(id);
    this.emit();
  }
  on(cb: () => void) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }
  private emit() {
    for (const l of this.listeners) l();
  }
}

export const canSee = (item: Item, userId: string) => item.ownerId === userId || item.memberIds.includes(userId);

export class MemoryAdapter implements RemoteStorage {
  constructor(private backend: MemoryBackend, private userId: string) {}

  async listItems() {
    this.backend.guard();
    return (await this.backend.allItems()).filter((i) => canSee(i, this.userId)).map((i) => structuredClone(i));
  }
  async putItem(item: Item) {
    this.backend.guard();
    const existing = this.backend.get(item.id);
    if (existing && !canSee(existing, this.userId)) throw new Error('forbidden');
    if (!existing && item.ownerId !== this.userId) throw new Error('forbidden');
    this.backend.set(item);
  }
  async deleteItem(id: string) {
    this.backend.guard();
    const existing = this.backend.get(id);
    if (!existing) return;
    if (existing.ownerId !== this.userId) throw new Error('forbidden');
    this.backend.remove(id);
  }
  subscribe(onChange: () => void) {
    const off = this.backend.on(onChange);
    return () => void off();
  }
}
