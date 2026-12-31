import { RRule } from 'rrule';
import { newId, nowIso, type Clock, type IdGen, type Item } from './item';
import { hhmmOf, minutesOf } from './calendar';
import { promote } from './workflow';

// ---------- SCH-1: dates and time slots ----------
export function schedule(item: Item, s: { date: string; start?: string | null; end?: string | null }): Item {
  const start = s.start ?? null;
  const end = start ? (s.end ?? hhmmOf(Math.min(minutesOf(start) + 30, 23 * 60 + 59))) : null;
  const stage = item.stage === 'done' || item.stage === 'archived' ? item.stage : 'scheduled';
  return { ...promote(item), stage, schedule: { date: s.date, start, end } };
}

export function unschedule(item: Item): Item {
  return { ...item, stage: item.stage === 'scheduled' ? 'task' : item.stage, schedule: null, rrule: null };
}

// ---------- SCH-2: recurrence (RFC 5545 RRULE without DTSTART) ----------
export type Preset = 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'yearly';
const PRESETS: Record<Preset, string> = {
  daily: 'FREQ=DAILY',
  weekdays: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR',
  weekly: 'FREQ=WEEKLY',
  monthly: 'FREQ=MONTHLY',
  yearly: 'FREQ=YEARLY',
};
export const presetRule = (p: Preset) => PRESETS[p];
export const presetOf = (rule: string | null): Preset | 'custom' | null =>
  rule === null ? null : ((Object.entries(PRESETS).find(([, r]) => r === rule)?.[0] as Preset | undefined) ?? 'custom');

export type Weekday = 'MO' | 'TU' | 'WE' | 'TH' | 'FR' | 'SA' | 'SU';
export interface CustomRule {
  freq: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';
  interval: number;
  byday?: Weekday[];
  end: { kind: 'never' } | { kind: 'until'; date: string } | { kind: 'count'; count: number };
}
export function customRule(c: CustomRule): string {
  const parts = [`FREQ=${c.freq}`];
  if (c.interval > 1) parts.push(`INTERVAL=${Math.floor(c.interval)}`);
  if (c.byday?.length) parts.push(`BYDAY=${c.byday.join(',')}`);
  if (c.end.kind === 'until') parts.push(`UNTIL=${c.end.date.replaceAll('-', '')}`);
  if (c.end.kind === 'count') parts.push(`COUNT=${Math.max(1, Math.floor(c.end.count))}`);
  return parts.join(';');
}

const utcDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
const isoOf = (d: Date) => d.toISOString().slice(0, 10);

function ruleFor(rule: string, dtstart: string): RRule {
  const opts = RRule.parseString(rule);
  if (opts.freq === undefined || opts.freq === null) throw new Error('rrule_invalid');
  return new RRule({ ...opts, dtstart: utcDate(dtstart) });
}

export function validRule(rule: string): boolean {
  try {
    ruleFor(rule, '2000-01-01');
    return /^FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)(;|$)/.test(rule);
  } catch {
    return false;
  }
}

export function setRecurrence(item: Item, rule: string | null): Item {
  if (rule === null) return { ...item, rrule: null };
  if (!item.schedule) throw new Error('rrule_needs_date');
  if (!validRule(rule)) throw new Error('rrule_invalid');
  return { ...item, rrule: rule };
}

export function nextOccurrence(rule: string, fromDate: string): string | null {
  const next = ruleFor(rule, fromDate).after(utcDate(fromDate), false);
  return next ? isoOf(next) : null;
}

/** Dates (inclusive range) on which the item occurs: its date, plus repeats. */
export function occurrencesBetween(item: Item, from: string, to: string): string[] {
  if (!item.schedule) return [];
  const d = item.schedule.date;
  if (!item.rrule) return d >= from && d <= to ? [d] : [];
  return ruleFor(item.rrule, d).between(utcDate(from), utcDate(to), true).map(isoOf);
}

/** SCH-7 + SCH-2: completing keeps a done copy as history and advances a recurring item. */
export function complete(item: Item, now: Clock = nowIso, id: IdGen = newId): { done: Item; next: Item | null } {
  const ts = now();
  if (!item.rrule || !item.schedule) {
    return { done: { ...item, stage: 'done', completedAt: ts }, next: null };
  }
  const done: Item = { ...item, id: id(), stage: 'done', completedAt: ts, rrule: null, icsUid: null };
  const count = /COUNT=(\d+)/.exec(item.rrule);
  if (count && Number(count[1]) <= 1) return { done, next: null };
  const nextDate = nextOccurrence(item.rrule, item.schedule.date);
  if (!nextDate) return { done, next: null };
  const rrule = count ? item.rrule.replace(/COUNT=\d+/, `COUNT=${Number(count[1]) - 1}`) : item.rrule;
  return {
    done,
    next: { ...item, rrule, stage: 'scheduled', schedule: { ...item.schedule, date: nextDate }, checklist: item.checklist.map((c) => ({ ...c, done: false })) },
  };
}

// ---------- SCH-3: reminders (minutes before start) ----------
export const REMINDER_OPTIONS = [0, 5, 15, 30, 60, 1440] as const;
export function setReminders(item: Item, minutes: number[]): Item {
  const uniq = [...new Set(minutes)].sort((a, b) => a - b);
  if (uniq.length > 3) throw new Error('too_many_reminders');
  if (uniq.some((m) => !(REMINDER_OPTIONS as readonly number[]).includes(m))) throw new Error('reminder_invalid');
  return { ...item, reminders: uniq };
}

/** Local Date for the item's start (all-day items: 09:00 local). */
export function startOf(item: Item): Date | null {
  if (!item.schedule) return null;
  const [y, m, d] = item.schedule.date.split('-').map(Number) as [number, number, number];
  const mins = item.schedule.start ? minutesOf(item.schedule.start) : 9 * 60;
  return new Date(y, m - 1, d, Math.floor(mins / 60), mins % 60);
}

export function reminderTimes(item: Item): Date[] {
  const start = startOf(item);
  if (!start) return [];
  return item.reminders.map((m) => new Date(start.getTime() - m * 60_000));
}

export interface DueReminder { key: string; item: Item; minutes: number; at: Date }
const WINDOW_MS = 10 * 60_000; // missed by more than 10 min (app closed): skip, don't spam

export function dueReminders(items: Item[], now: Date, fired: Set<string>): DueReminder[] {
  const out: DueReminder[] = [];
  for (const item of items) {
    if (item.stage === 'done' || item.stage === 'archived') continue;
    reminderTimes(item).forEach((at, i) => {
      const minutes = item.reminders[i]!;
      const key = `${item.id}:${item.schedule!.date}:${item.schedule!.start ?? ''}:${minutes}`;
      const delta = now.getTime() - at.getTime();
      if (delta >= 0 && delta <= WINDOW_MS && !fired.has(key)) out.push({ key, item, minutes, at });
    });
  }
  return out;
}
