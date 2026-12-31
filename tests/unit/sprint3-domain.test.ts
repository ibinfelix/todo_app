import { describe, it, expect } from 'vitest';
import { createIdea, type Item } from '../../src/domain/item';
import {
  schedule, unschedule, setRecurrence, presetRule, customRule, complete, nextOccurrence,
  setReminders, REMINDER_OPTIONS, reminderTimes, dueReminders, occurrencesBetween,
} from '../../src/domain/schedule';
import { weekDays, monthGrid, addDays } from '../../src/domain/calendar';

let seq = 0;
const mk = (over: Partial<Item> = {}): Item => ({ ...createIdea({ ownerId: 'u1', title: `t${seq}` }, () => `id${seq++}`), ...over });

describe('[SCH-1] due date and time slot', () => {
  it('setting a date schedules the item; times default to 30 min', () => {
    const s = schedule(mk({ stage: 'task' }), { date: '2027-01-05', start: '09:00' });
    expect(s.stage).toBe('scheduled');
    expect(s.schedule).toEqual({ date: '2027-01-05', start: '09:00', end: '09:30' });
    expect(schedule(mk(), { date: '2027-01-05' }).schedule).toEqual({ date: '2027-01-05', start: null, end: null });
  });
  it('end past midnight is clamped to 23:59', () => {
    expect(schedule(mk(), { date: '2027-01-05', start: '23:45' }).schedule?.end).toBe('23:59');
  });
  it('clearing returns the item to task', () => {
    const u = unschedule(schedule(mk({ stage: 'task' }), { date: '2027-01-05' }));
    expect(u).toMatchObject({ stage: 'task', schedule: null, rrule: null });
  });
});

describe('[SCH-2] recurrence', () => {
  it('presets produce RFC 5545 rules', () => {
    expect(presetRule('daily')).toBe('FREQ=DAILY');
    expect(presetRule('weekdays')).toBe('FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR');
    expect(presetRule('weekly')).toBe('FREQ=WEEKLY');
    expect(presetRule('monthly')).toBe('FREQ=MONTHLY');
    expect(presetRule('yearly')).toBe('FREQ=YEARLY');
  });
  it('custom rules: interval, weekdays, until, count', () => {
    expect(customRule({ freq: 'WEEKLY', interval: 2, byday: ['MO', 'TH'], end: { kind: 'count', count: 5 } })).toBe('FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TH;COUNT=5');
    expect(customRule({ freq: 'DAILY', interval: 3, end: { kind: 'until', date: '2027-03-01' } })).toBe('FREQ=DAILY;INTERVAL=3;UNTIL=20270301');
    expect(customRule({ freq: 'MONTHLY', interval: 1, end: { kind: 'never' } })).toBe('FREQ=MONTHLY');
  });
  it('rejects invalid rules and requires a date', () => {
    expect(() => setRecurrence(schedule(mk(), { date: '2027-01-05' }), 'FREQ=NOPE')).toThrow();
    expect(() => setRecurrence(mk(), 'FREQ=DAILY')).toThrow();
  });
  it('nextOccurrence follows the rule', () => {
    expect(nextOccurrence('FREQ=DAILY', '2027-01-05')).toBe('2027-01-06');
    expect(nextOccurrence('FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', '2027-01-08')).toBe('2027-01-11'); // Fri -> Mon
    expect(nextOccurrence('FREQ=MONTHLY', '2027-01-31')).toBe('2027-03-31'); // RFC: skips invalid dates
    expect(nextOccurrence('FREQ=DAILY;UNTIL=20270106', '2027-01-06')).toBeNull();
  });
  it('completing a recurring item keeps history and advances the next one', () => {
    let n = 0;
    const r = setRecurrence(schedule(mk({ stage: 'task', title: 'water plants' }), { date: '2027-01-05', start: '08:00' }), 'FREQ=WEEKLY;COUNT=2');
    const res = complete(r, () => 'T', () => `hist${n++}`);
    expect(res.done).toMatchObject({ id: 'hist0', stage: 'done', completedAt: 'T', rrule: null, title: 'water plants' });
    expect(res.done.schedule?.date).toBe('2027-01-05');
    expect(res.next).toMatchObject({ id: r.id, stage: 'scheduled', rrule: 'FREQ=WEEKLY;COUNT=1' });
    expect(res.next!.schedule).toEqual({ date: '2027-01-12', start: '08:00', end: '08:30' });
    expect(complete(res.next!, () => 'T2', () => 'hist1').next).toBeNull(); // count exhausted
  });
  it('completing a one-off item marks it done', () => {
    const res = complete(mk({ stage: 'task' }), () => 'T');
    expect(res.done).toMatchObject({ stage: 'done', completedAt: 'T' });
    expect(res.next).toBeNull();
  });
  it('expands occurrences in a range for the calendar', () => {
    const r = setRecurrence(schedule(mk(), { date: '2027-01-04' }), 'FREQ=WEEKLY;BYDAY=MO,WE');
    expect(occurrencesBetween(r, '2027-01-01', '2027-01-14')).toEqual(['2027-01-04', '2027-01-06', '2027-01-11', '2027-01-13']);
    expect(occurrencesBetween(schedule(mk(), { date: '2027-01-02' }), '2027-01-01', '2027-01-14')).toEqual(['2027-01-02']);
  });
});

describe('[SCH-3] reminders', () => {
  it('allows 0–3 reminders from the option set', () => {
    expect(REMINDER_OPTIONS).toEqual([0, 5, 15, 30, 60, 1440]);
    expect(setReminders(mk(), [15, 0]).reminders).toEqual([0, 15]);
    expect(() => setReminders(mk(), [0, 5, 15, 30])).toThrow();
    expect(() => setReminders(mk(), [7])).toThrow();
  });
  it('computes reminder times (all-day items remind at 09:00)', () => {
    const timed = setReminders(schedule(mk(), { date: '2027-01-05', start: '10:00' }), [0, 15]);
    expect(reminderTimes(timed).map((d) => d.toTimeString().slice(0, 5))).toEqual(['10:00', '09:45']);
    const allDay = setReminders(schedule(mk(), { date: '2027-01-05' }), [1440]);
    expect(reminderTimes(allDay)[0]!.toDateString()).toBe(new Date(2027, 0, 4).toDateString());
  });
  it('dueReminders returns each reminder once within the window', () => {
    const it1 = setReminders(schedule(mk({ id: 'r1', stage: 'scheduled' }), { date: '2027-01-05', start: '10:00' }), [15]);
    const now = new Date(2027, 0, 5, 9, 46);
    const fired = new Set<string>();
    const first = dueReminders([it1], now, fired);
    expect(first).toHaveLength(1);
    first.forEach((r) => fired.add(r.key));
    expect(dueReminders([it1], now, fired)).toHaveLength(0);
    expect(dueReminders([it1], new Date(2027, 0, 5, 9, 30), new Set())).toHaveLength(0); // not yet
    expect(dueReminders([{ ...it1, stage: 'done' }], now, new Set())).toHaveLength(0);
  });
});

describe('[SCH-4][SCH-5] calendar math', () => {
  it('week starts on Monday by default', () => {
    expect(weekDays('2027-01-06', 1)).toEqual(['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09', '2027-01-10']);
    expect(weekDays('2027-01-06', 0)[0]).toBe('2027-01-03');
  });
  it('month grid is 6 weeks of 7 days covering the month', () => {
    const g = monthGrid('2027-02-15', 1);
    expect(g).toHaveLength(42);
    expect(g[0]).toBe('2027-02-01');
    expect(g).toContain('2027-02-28');
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
  });
});
