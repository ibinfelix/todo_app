import { writable, derived, get } from 'svelte/store';
import type { Session } from '../auth/AuthProvider';
import { AuthError } from '../auth/AuthProvider';
import { createIdea, type Item } from '../domain/item';
import { defaultCategories, type Category } from '../domain/category';
import { applyFilter, todayIso, type Filter } from '../domain/filter';
import { mergeItems } from '../domain/workflow';
import { locale, translate } from '../i18n';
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
  const l = get(locale);
  for (const c of defaultCategories(s.userId, (n) => translate(l, `cat.default.${n}`))) await store.put('categories', c);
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

// ---------- Sprint 2: editing helpers, undo, filters ----------

/** Apply a pure domain change to an item and save it. */
export async function updateItem(id: string, change: (i: Item) => Item) {
  const current = store?.get(id);
  if (current) await saveItem(change(current));
}

export interface Toast { id: number; message: string; undo?: () => Promise<void> }
export const toasts = writable<Toast[]>([]);
let toastSeq = 0;
export function showToast(message: string, undo?: () => Promise<void>, ms = 5000) {
  const t: Toast = { id: ++toastSeq, message, undo };
  toasts.update((l) => [...l, t]);
  setTimeout(() => dismissToast(t.id), ms);
}
export function dismissToast(id: number) {
  toasts.update((l) => l.filter((t) => t.id !== id));
}

/** CUR-3: discard with a 5 s undo. */
export async function discardItem(id: string, message: string) {
  const snapshot = store?.get(id);
  if (!snapshot) return;
  await removeItem(id);
  showToast(message, () => requireStore().putItem(snapshot));
}

/** CUR-4: merge into the first selected item; sources removed; undoable. */
export async function mergeSelected(ids: string[], message: string) {
  const s = requireStore();
  const picked = ids.map((id) => s.get(id)).filter((i): i is Item => !!i);
  if (picked.length < 2) return;
  const merged = mergeItems(picked);
  await saveItem(merged);
  for (const p of picked.slice(1)) await s.deleteItem(p.id);
  showToast(message, async () => {
    for (const p of picked) await s.putItem(p);
  });
}

export const filter = writable<{ f: Filter; label: string | null }>({ f: {}, label: null });
export const filteredItems = derived([items, filter, session], ([$items, $filter, $session]) =>
  applyFilter($items, $filter.f, { userId: $session?.userId ?? '', today: todayIso() }),
);

/** FLT-4: saved views, kept per user on this device. */
export interface SavedView { id: string; name: string; f: Filter }
export const savedViews = writable<SavedView[]>([]);
const viewsKey = (uid: string) => `todo-matrix:views:${uid}`;
session.subscribe((s) => {
  savedViews.set(s ? (JSON.parse(globalThis.localStorage?.getItem(viewsKey(s.userId)) ?? '[]') as SavedView[]) : []);
});
savedViews.subscribe((v) => {
  const s = get(session);
  if (s) globalThis.localStorage?.setItem(viewsKey(s.userId), JSON.stringify(v));
});
export function saveView(name: string, f: Filter) {
  savedViews.update((v) => [...v, { id: crypto.randomUUID(), name: name.trim(), f }]);
}
export function deleteView(id: string) {
  savedViews.update((v) => v.filter((x) => x.id !== id));
}
