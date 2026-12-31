import { writable, derived } from 'svelte/store';
import en from './en.json';
import es from './es.json';

export const LOCALES = ['en', 'es'] as const;
export type Locale = (typeof LOCALES)[number];
export type MessageKey = keyof typeof en;

const dictionaries: Record<Locale, Record<string, string>> = { en, es };

export function detectLocale(langs: readonly string[] = globalThis.navigator?.languages ?? []): Locale {
  for (const l of langs) {
    const base = l.toLowerCase().split('-')[0];
    if ((LOCALES as readonly string[]).includes(base!)) return base as Locale;
  }
  return 'en';
}

const STORAGE_KEY = 'todo-matrix:locale';
const initial = (globalThis.localStorage?.getItem(STORAGE_KEY) as Locale | null) ?? detectLocale();
export const locale = writable<Locale>(initial);
locale.subscribe((l) => {
  globalThis.localStorage?.setItem(STORAGE_KEY, l);
  if (globalThis.document) document.documentElement.lang = l;
});

export function translate(l: Locale, key: MessageKey, params?: Record<string, string | number>): string {
  const msg = dictionaries[l][key] ?? dictionaries.en[key] ?? key;
  return params ? msg.replace(/\{(\w+)\}/g, (_, p: string) => String(params[p] ?? `{${p}}`)) : msg;
}

export const t = derived(locale, (l) => (key: MessageKey, params?: Record<string, string | number>) => translate(l, key, params));

export function formatDate(d: Date, l: Locale, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) {
  return new Intl.DateTimeFormat(l === 'es' ? 'es-ES' : 'en-US', opts).format(d);
}
