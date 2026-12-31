import { KINDS, NetworkError, type Collections, type Kind, type RemoteStorage } from './Storage';
import { assertDelete, assertPut, visible, type Snapshot } from './localRules';

/** Shared in-memory "server" with row visibility like the production RLS policies. */
export class MemoryBackend {
  offline = false;
  private data: Record<Kind, Map<string, { id: string }>> = { items: new Map(), categories: new Map(), shares: new Map() };
  private listeners = new Set<() => void>();

  guard() {
    if (this.offline) throw new NetworkError();
  }
  async allItems() {
    return [...this.data.items.values()] as Collections['items'][];
  }
  snapshot(): Snapshot {
    return Object.fromEntries(KINDS.map((k) => [k, [...this.data[k].values()]])) as Snapshot;
  }
  set(kind: Kind, doc: { id: string }) {
    this.data[kind].set(doc.id, structuredClone(doc));
    this.emit();
  }
  remove(kind: Kind, id: string) {
    this.data[kind].delete(id);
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

export class MemoryAdapter implements RemoteStorage {
  constructor(private backend: MemoryBackend, private userId: string) {}

  async list<K extends Kind>(kind: K) {
    this.backend.guard();
    return visible(kind, this.backend.snapshot(), this.userId).map((d) => structuredClone(d));
  }
  async put<K extends Kind>(kind: K, doc: Collections[K]) {
    this.backend.guard();
    assertPut(kind, doc, this.backend.snapshot(), this.userId);
    this.backend.set(kind, doc);
  }
  async delete(kind: Kind, id: string) {
    this.backend.guard();
    if (assertDelete(kind, id, this.backend.snapshot(), this.userId)) this.backend.remove(kind, id);
  }
  subscribe(onChange: () => void) {
    const off = this.backend.on(onChange);
    return () => void off();
  }
}
