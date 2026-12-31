import { writable, derived, get } from 'svelte/store';
import type { Session } from '../auth/AuthProvider';
import { AuthError } from '../auth/AuthProvider';
import { createIdea, type Item } from '../domain/item';
import { defaultCategories, type Category } from '../domain/category';
import type { Services } from '../app/services';
import { SyncedStore, type SyncStatus } from '../storage/SyncedStore';

export const session = writable<Session | null>(null);
export const items = writable<Item[]>([]);
export const categories = writable<Category[]>([]);
export const sync = writable<{ status: SyncStatus; pending: number }>({ status: 'online', pending: 0 });
export const ready = writable(false);

let services: Services;
let store: SyncedStore | null = null;
let offStore: (() => void) | null = null;

export const inboxItems = derived(items, ($items) => $items.filter((i) => i.stage === 'idea'));

export async function initApp(s: Services) {
  services = s;
  await s.auth.ready();
  const current = s.auth.current();
  if (current) await openStore(current);
  session.set(current);
  ready.set(true);
  globalThis.addEventListener?.('online', () => void store?.refresh());
}

async function openStore(s: Session) {
  closeStore();
  store = new SyncedStore(services.remoteFor(s), { dbName: 'todo-matrix-cache', userId: s.userId });
  const publish = () => {
    if (!store) return;
    items.set(store.items());
    categories.set(store.categories());
    sync.set({ status: store.status, pending: store.pendingCount() });
  };
  offStore = store.onChange(publish);
  await store.init();
  publish();
  await seedDefaults(s);
}

/** CAT-1: seed default categories only after the server confirmed there are none. */
async function seedDefaults(s: Session) {
  if (!store || store.status !== 'online' || store.pendingCount() > 0) return;
  if (store.categories().some((c) => c.ownerId === s.userId)) return;
  for (const c of defaultCategories(s.userId)) await store.put('categories', c);
}

function closeStore() {
  offStore?.();
  store?.dispose();
  store = null;
  items.set([]);
  categories.set([]);
}

export async function signUp(username: string, password: string) {
  const s = await services.auth.signUp(username, password);
  await openStore(s);
  session.set(s);
}
export async function logIn(username: string, password: string) {
  const s = await services.auth.logIn(username, password);
  await openStore(s);
  session.set(s);
}
export async function logOut() {
  await services.auth.logOut();
  closeStore();
  session.set(null);
  if (globalThis.location) location.hash = '#/inbox'; // next login starts at the inbox
}
export async function changePassword(current: string, next: string) {
  await services.auth.changePassword(current, next);
}

function requireStore() {
  if (!store) throw new AuthError('invalid_credentials');
  return store;
}

export async function capture(title: string) {
  const s = get(session);
  if (!s) return;
  await requireStore().putItem(createIdea({ ownerId: s.userId, title }));
}

/** Saves an edited item (stamps updatedAt/updatedBy). */
export async function saveItem(item: Item) {
  const s = get(session);
  await requireStore().putItem({ ...item, updatedAt: new Date().toISOString(), updatedBy: s?.userId ?? null });
}

export async function removeItem(id: string) {
  await requireStore().deleteItem(id);
}

export function getItem(id: string) {
  return store?.get(id);
}

export async function saveCategory(c: Category) {
  await requireStore().put('categories', { ...c, updatedAt: new Date().toISOString() });
}
