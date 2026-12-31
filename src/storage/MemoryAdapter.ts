import { canSee, NetworkError, type Collections, type Doc, type Kind, type RemoteStorage } from './Storage';

export { canSee };

/** Shared in-memory "server" with row visibility like the production RLS policies. */
export class MemoryBackend {
  offline = false;
  private data: Record<Kind, Map<string, Doc>> = { items: new Map(), categories: new Map() };
  private listeners = new Set<() => void>();

  guard() {
    if (this.offline) throw new NetworkError();
  }
  async allItems() {
    return [...this.data.items.values()] as Collections['items'][];
  }
  all(kind: Kind) {
    return [...this.data[kind].values()];
  }
  get(kind: Kind, id: string) {
    return this.data[kind].get(id);
  }
  set(kind: Kind, doc: Doc) {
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
    return this.backend.all(kind).filter((d) => canSee(d, this.userId)).map((d) => structuredClone(d)) as Collections[K][];
  }
  async put<K extends Kind>(kind: K, doc: Collections[K]) {
    this.backend.guard();
    const existing = this.backend.get(kind, doc.id);
    if (existing ? !canSee(existing, this.userId) : doc.ownerId !== this.userId) throw new Error('forbidden');
    this.backend.set(kind, doc);
  }
  async delete(kind: Kind, id: string) {
    this.backend.guard();
    const existing = this.backend.get(kind, id);
    if (!existing) return;
    if (existing.ownerId !== this.userId) throw new Error('forbidden');
    this.backend.remove(kind, id);
  }
  subscribe(onChange: () => void) {
    const off = this.backend.on(onChange);
    return () => void off();
  }
}
