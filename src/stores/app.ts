import { writable, derived, get } from 'svelte/store';
import type { Session } from '../auth/AuthProvider';
import { AuthError } from '../auth/AuthProvider';
import { createIdea, type Item } from '../domain/item';
import { defaultCategories, type Category } from '../domain/category';
import { applyFilter, todayIso, type Filter } from '../domain/filter';
import { mergeItems } from '../domain/workflow';
import { locale, translate } from '../i18n';
import { complete as completeDomain, dueReminders } from '../domain/schedule';
import { exportJson, importJson } from '../domain/backup';
import { writeIcs } from '../ics/writeIcs';
import { applyImport, type ImportCandidate } from '../ics/readIcs';
import type { Services } from '../app/services';
import { SyncedStore, type SyncStatus } from '../storage/SyncedStore';
import { assertOwner, checkWrite, createShare, withMembers, type Share } from '../domain/sharing';

export const session = writable<Session | null>(null);
export const items = writable<Item[]>([]);
export const categories = writable<Category[]>([]);
export const shares = writable<Share[]>([]);
/** id -> username for owners and members shown in the UI (SHR-5). */
export const usernames = writable<Record<string, string>>({});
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
    const derivedDocs = withMembers(store.items(), store.categories(), store.shares());
    items.set(derivedDocs.items);
    categories.set(derivedDocs.categories);
    shares.set(store.shares());
    void resolveUsernames([...derivedDocs.items, ...derivedDocs.categories].flatMap((d) => [d.ownerId, ...d.memberIds]));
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
  shares.set([]);
}

async function resolveUsernames(ids: string[]) {
  const known = get(usernames);
  const missing = [...new Set(ids)].filter((id) => !(id in known));
  if (!missing.length) return;
  try {
    const found = await services.auth.usernames(missing);
    usernames.update((u) => ({ ...u, ...found }));
  } catch {
    /* offline: names appear once the connection returns */
  }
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

/** Saves an edited item (stamps updatedAt/updatedBy). Sharing rights are checked here (SHR-3). */
export async function saveItem(item: Item) {
  const s = get(session);
  const st = requireStore();
  if (s) checkWrite('items', item, st.get(item.id), s.userId, { shares: st.shares(), categories: st.categories(), items: st.items() });
  await st.putItem({ ...item, updatedAt: new Date().toISOString(), updatedBy: s?.userId ?? null });
}

/** SHR-3: only the owner deletes. */
export async function removeItem(id: string) {
  const s = get(session);
  const existing = store?.get(id);
  if (s && existing) assertOwner(existing, s.userId);
  await requireStore().deleteItem(id);
}

export function getItem(id: string) {
  return store?.get(id);
}

export async function saveCategory(c: Category) {
  const s = get(session);
  if (s) assertOwner(c, s.userId);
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

// ---------- Sprint 3: completion, reminders, files ----------
/** SCH-7 (+SCH-2): complete; recurring items leave a done copy and advance. Undo for 5 s. */
export async function completeItem(id: string, message: string) {
  const s = requireStore();
  const original = s.get(id);
  if (!original) return;
  const { done: history, next } = completeDomain(original);
  // A member's history copy is theirs (the database only accepts own inserts).
  const me = get(session)?.userId;
  const done = next && me && me !== original.ownerId ? { ...history, ownerId: me, categoryId: null } : history;
  if (next) {
    await s.putItem(done);
    await saveItem(next);
  } else {
    await saveItem(done);
  }
  showToast(message, async () => {
    if (next) await s.deleteItem(done.id);
    await s.putItem(original);
  });
}

export async function uncompleteItem(id: string) {
  await updateItem(id, (i) => ({ ...i, stage: i.schedule ? 'scheduled' : 'task', completedAt: null }));
}

/** SCH-3: in-app reminder loop. Browser notification when allowed, toast otherwise. */
const firedReminders = new Set<string>(JSON.parse(globalThis.sessionStorage?.getItem('todo-matrix:fired') ?? '[]') as string[]);
let reminderTimer: ReturnType<typeof setInterval> | null = null;
export function startReminderLoop(label: (title: string) => string) {
  if (reminderTimer) return;
  const tick = () => {
    for (const r of dueReminders(get(items), new Date(), firedReminders)) {
      firedReminders.add(r.key);
      const text = label(r.item.title);
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') new Notification(text);
      else showToast(text, undefined, 10_000);
    }
    globalThis.sessionStorage?.setItem('todo-matrix:fired', JSON.stringify([...firedReminders]));
  };
  tick();
  reminderTimer = setInterval(tick, 30_000);
}
export async function askNotificationPermission() {
  if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
    try { await Notification.requestPermission(); } catch { /* toast fallback */ }
  }
}

/** Offer a generated file to the viewer. */
export function download(filename: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportIcs(list: Item[], filename: string) {
  const cats = get(categories);
  download(filename, writeIcs(list, { categoryName: (i) => cats.find((c) => c.id === i.categoryId)?.name }), 'text/calendar');
}

/** ICS-2: apply parsed candidates (upsert by UID). */
export async function importIcs(candidates: ImportCandidate[], categoryId: string | null) {
  const s = get(session);
  if (!s) return { created: 0, updated: 0 };
  const res = applyImport(candidates, get(items), { ownerId: s.userId, categoryId });
  for (const i of [...res.updated, ...res.created]) await saveItem(i);
  return { created: res.created.length, updated: res.updated.length };
}

export function exportBackup() {
  const s = get(session);
  if (!s) return;
  download(`todo-matrix-${todayIso()}.json`, exportJson({ userId: s.userId, items: get(items), categories: get(categories), shares: get(shares) }), 'application/json');
}
export async function importBackup(text: string) {
  const s = get(session);
  if (!s) return 0;
  const existingIds = new Set([...get(items).map((i) => i.id), ...get(categories).map((c) => c.id)]);
  const data = importJson(text, { userId: s.userId, existingIds });
  for (const c of data.categories) await requireStore().put('categories', c);
  for (const i of data.items) await requireStore().putItem(i);
  for (const sh of data.shares) await requireStore().put('shares', sh);
  return data.items.length + data.categories.length;
}

// ---------- Sprint 4: sharing (SHR-1..4) ----------
/** Invite a user by exact username to an item or a category. Throws SharingError codes. */
export async function invite(targetType: Share['targetType'], targetId: string, username: string) {
  const s = get(session);
  const st = requireStore();
  if (!s) return;
  const target = targetType === 'item' ? st.get(targetId) : st.categories().find((c) => c.id === targetId);
  if (!target) return;
  const inviteeId = await services.auth.findUserId(username.trim());
  const share = createShare({ targetType, target, actorId: s.userId, inviteeId, existing: st.shares() });
  await st.put('shares', share);
}

/** SHR-4: the owner removes a member. */
export async function revoke(shareId: string) {
  const s = get(session);
  const st = requireStore();
  const share = st.shares().find((x) => x.id === shareId);
  if (!s || !share) return;
  const target = share.targetType === 'item' ? st.get(share.targetId) : st.categories().find((c) => c.id === share.targetId);
  if (target) assertOwner(target, s.userId);
  await st.delete('shares', shareId);
}
