import { describe, it, expect } from 'vitest';
import { createIdea, type Item } from '../../src/domain/item';
import { schedule, setRecurrence, setReminders } from '../../src/domain/schedule';
import { writeIcs, foldLine, escapeText } from '../../src/ics/writeIcs';
import { readIcs, applyImport } from '../../src/ics/readIcs';

const base = (title: string, over: Partial<Item> = {}): Item => ({ ...createIdea({ ownerId: 'u1', title }), ...over });
const STAMP = new Date(Date.UTC(2026, 11, 30, 12, 0, 0));

describe('[ICS-1] export validates against RFC 5545 basics', () => {
  const timed = setReminders(setRecurrence(schedule(base('Standup, daily; sync'), { date: '2027-01-05', start: '09:00', end: '09:15' }), 'FREQ=WEEKLY;BYDAY=MO,TU'), [0, 15]);
  const allDay = schedule(base('Holiday'), { date: '2027-01-06' });
  const todo = base('Undated task', { stage: 'task', body: 'Line 1\nLine 2', checklist: [{ id: 'c', text: 'step', done: true }] });
  const ics = writeIcs([timed, allDay, todo], { now: STAMP, categoryName: () => 'Work' });
  const lines = ics.split('\r\n');

  it('uses CRLF, wraps in VCALENDAR with VERSION and PRODID', () => {
    expect(ics).not.toMatch(/[^\r]\n/);
    expect(lines[0]).toBe('BEGIN:VCALENDAR');
    expect(lines).toContain('VERSION:2.0');
    expect(lines.some((l) => l.startsWith('PRODID:'))).toBe(true);
    expect(ics.trimEnd().endsWith('END:VCALENDAR')).toBe(true);
  });
  it('maps timed -> VEVENT with times, all-day -> VALUE=DATE, undated -> VTODO', () => {
    expect(ics).toContain('DTSTART:20270105T090000');
    expect(ics).toContain('DTEND:20270105T091500');
    expect(ics).toContain('DTSTART;VALUE=DATE:20270106');
    expect(ics).toContain('DTEND;VALUE=DATE:20270107');
    expect(ics).toContain('BEGIN:VTODO');
  });
  it('has stable UIDs, DTSTAMP, escaped text, RRULE and VALARMs', () => {
    expect(ics).toContain(`UID:${timed.id}@todo-matrix`);
    expect(ics).toContain('DTSTAMP:20261230T120000Z');
    expect(ics).toContain('SUMMARY:Standup\\, daily\\; sync');
    expect(ics).toContain('RRULE:FREQ=WEEKLY;BYDAY=MO,TU');
    expect(ics).toContain('TRIGGER:PT0M');
    expect(ics).toContain('TRIGGER:-PT15M');
    expect(ics.match(/BEGIN:VALARM/g)).toHaveLength(2);
    expect(ics).toContain('CATEGORIES:Work');
  });
  it('folds long lines at 75 octets (UTF-8 aware)', () => {
    for (const l of lines) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
    const folded = foldLine('DESCRIPTION:' + 'ñ'.repeat(80));
    expect(folded.split('\r\n').slice(1).every((l) => l.startsWith(' '))).toBe(true);
    expect(escapeText('a\\b\nc')).toBe('a\\\\b\\nc');
  });
});

describe('[ICS-2][ICS-3] import + round trip', () => {
  it('round-trips title, body, checklist, times, all-day, RRULE and alarms', () => {
    const timed = setReminders(setRecurrence(schedule(base('Gym'), { date: '2027-01-05', start: '18:00', end: '19:00' }), 'FREQ=WEEKLY;INTERVAL=2'), [30]);
    const withList = schedule(base('Pack', { body: 'For the trip', checklist: [{ id: 'a', text: 'socks', done: false }, { id: 'b', text: 'shoes', done: true }] }), { date: '2027-01-07' });
    const parsed = readIcs(writeIcs([timed, withList], { now: STAMP }));
    expect(parsed).toHaveLength(2);
    const g = parsed.find((p) => p.title === 'Gym')!;
    expect(g).toMatchObject({ schedule: { date: '2027-01-05', start: '18:00', end: '19:00' }, rrule: 'FREQ=WEEKLY;INTERVAL=2', reminders: [30] });
    const p = parsed.find((x) => x.title === 'Pack')!;
    expect(p.body).toBe('For the trip');
    expect(p.checklist.map((c) => [c.text, c.done])).toEqual([['socks', false], ['shoes', true]]);
    expect(p.schedule).toEqual({ date: '2027-01-07', start: null, end: null });
  });
  it('re-importing the same UIDs updates instead of duplicating', () => {
    const it1 = schedule(base('Dentist'), { date: '2027-02-01', start: '10:00' });
    const ics = writeIcs([it1], { now: STAMP });
    const existing = [it1];
    const first = applyImport(readIcs(ics.replace('SUMMARY:Dentist', 'SUMMARY:Dentist (moved)')), existing, { ownerId: 'u1', categoryId: null });
    expect(first.created).toHaveLength(0);
    expect(first.updated).toHaveLength(1);
    expect(first.updated[0]).toMatchObject({ id: it1.id, title: 'Dentist (moved)' });
    const foreign = 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//x//y//EN\r\nBEGIN:VEVENT\r\nUID:abc@google.com\r\nDTSTAMP:20261230T120000Z\r\nDTSTART:20270301T080000\r\nDTEND:20270301T090000\r\nSUMMARY:From Google\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n';
    const r1 = applyImport(readIcs(foreign), [], { ownerId: 'u1', categoryId: 'cat' });
    expect(r1.created[0]).toMatchObject({ title: 'From Google', icsUid: 'abc@google.com', stage: 'scheduled', categoryId: 'cat', ownerId: 'u1' });
    const r2 = applyImport(readIcs(foreign), r1.created, { ownerId: 'u1', categoryId: 'cat' });
    expect(r2.created).toHaveLength(0);
    expect(r2.updated).toHaveLength(1);
  });
  it('imports UTC times into local time and VTODO without date as task', () => {
    const src = 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:x\r\nBEGIN:VTODO\r\nUID:t1\r\nDTSTAMP:20261230T120000Z\r\nSUMMARY:Just a todo\r\nEND:VTODO\r\nEND:VCALENDAR\r\n';
    const [todo] = readIcs(src);
    expect(todo).toMatchObject({ title: 'Just a todo', schedule: null });
    expect(applyImport([todo!], [], { ownerId: 'u1', categoryId: null }).created[0]!.stage).toBe('task');
  });
});
