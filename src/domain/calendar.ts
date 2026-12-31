/** Date-only helpers on ISO 'YYYY-MM-DD' strings (UTC arithmetic: no DST surprises). */
const toUtc = (iso: string) => new Date(`${iso}T00:00:00Z`);
const fromUtc = (d: Date) => d.toISOString().slice(0, 10);

export function addDays(iso: string, n: number): string {
  const d = toUtc(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return fromUtc(d);
}

export const dayOfWeek = (iso: string) => toUtc(iso).getUTCDay(); // 0 = Sunday

/** SCH-4: the 7 days of the week containing `iso`, starting on `weekStartsOn` (1 = Monday). */
export function weekDays(iso: string, weekStartsOn: 0 | 1 = 1): string[] {
  const back = (dayOfWeek(iso) - weekStartsOn + 7) % 7;
  const start = addDays(iso, -back);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/** SCH-5: 6×7 grid covering the month of `iso`. */
export function monthGrid(iso: string, weekStartsOn: 0 | 1 = 1): string[] {
  const first = `${iso.slice(0, 7)}-01`;
  const start = weekDays(first, weekStartsOn)[0]!;
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

export const addMonths = (iso: string, n: number) => {
  const d = toUtc(`${iso.slice(0, 7)}-01`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return fromUtc(d);
};

export const minutesOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
export const hhmmOf = (mins: number) => {
  const m = Math.max(0, Math.min(23 * 60 + 59, Math.round(mins)));
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
