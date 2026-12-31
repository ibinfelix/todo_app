import { describe, it, expect } from 'vitest';
import { get } from 'svelte/store';
import en from '../../src/i18n/en.json';
import es from '../../src/i18n/es.json';
import { locale, t, detectLocale, formatDate } from '../../src/i18n';

describe('[AUTH-6][NFR-5] EN/ES i18n', () => {
  it('both dictionaries have exactly the same keys and no empty values', () => {
    expect(Object.keys(es).sort()).toEqual(Object.keys(en).sort());
    for (const v of [...Object.values(en), ...Object.values(es)]) expect(String(v).trim()).not.toBe('');
  });
  it('switches language without reload and interpolates params', () => {
    locale.set('en');
    expect(get(t)('inbox.title')).toBe(en['inbox.title']);
    locale.set('es');
    expect(get(t)('inbox.title')).toBe(es['inbox.title']);
    expect(get(t)('sync.pending', { n: 3 })).toContain('3');
  });
  it('detects browser language, defaulting to en', () => {
    expect(detectLocale(['es-MX', 'en'])).toBe('es');
    expect(detectLocale(['fr-FR'])).toBe('en');
  });
  it('formats dates by locale', () => {
    const d = new Date(2026, 11, 30);
    expect(formatDate(d, 'es')).toMatch(/dic/i);
    expect(formatDate(d, 'en')).toMatch(/Dec/);
  });
});
