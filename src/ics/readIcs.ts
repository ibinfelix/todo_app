import ICAL from 'ical.js';
import { createIdea, newId, type ChecklistEntry, type Item, type Schedule } from '../domain/item';
import { REMINDER_OPTIONS, validRule } from '../domain/schedule';

export interface ImportCandidate {
  uid: string;
  title: string;
  body: string;
  checklist: ChecklistEntry[];
  schedule: Schedule | null;
  rrule: string | null;
  reminders: number[];
}

const pad = (n: number) => String(n).padStart(2, '0');

function toSchedule(start: ICAL.Time | null, end: ICAL.Time | null): Schedule | null {
  if (!start) return null;
  if (start.isDate) return { date: `${start.year}-${pad(start.month)}-${pad(start.day)}`, start: null, end: null };
  // UTC ("Z") times are converted to local; floating/TZID times are taken as written.
  const local = (t: ICAL.Time) => (t.zone === ICAL.Timezone.utcTimezone ? t.toJSDate() : new Date(t.year, t.month - 1, t.day, t.hour, t.minute));
  const s = local(start);
  const e = end && !end.isDate ? local(end) : null;
  const sameDay = e && e.toDateString() === s.toDateString();
  return {
    date: `${s.getFullYear()}-${pad(s.getMonth() + 1)}-${pad(s.getDate())}`,
    start: `${pad(s.getHours())}:${pad(s.getMinutes())}`,
    end: e ? (sameDay ? `${pad(e.getHours())}:${pad(e.getMinutes())}` : '23:59') : null,
  };
}

function splitDescription(desc: string): { body: string; checklist: ChecklistEntry[] } {
  const lines = desc.split(/\r?\n/);
  const checklist: ChecklistEntry[] = [];
  while (lines.length && /^\[( |x|X)\] /.test(lines[lines.length - 1]!)) {
    const l = lines.pop()!;
    checklist.unshift({ id: newId(), text: l.slice(4), done: l[1] !== ' ' });
  }
  return { body: lines.join('\n').trim(), checklist };
}

/** ICS-2: parse VEVENT and VTODO components. Throws on malformed input. */
export function readIcs(text: string): ImportCandidate[] {
  const root = new ICAL.Component(ICAL.parse(text));
  const comps = [...root.getAllSubcomponents('vevent'), ...root.getAllSubcomponents('vtodo')];
  return comps.map((c) => {
    const start = (c.getFirstPropertyValue('dtstart') as ICAL.Time | null) ?? (c.getFirstPropertyValue('due') as ICAL.Time | null);
    const end = c.getFirstPropertyValue('dtend') as ICAL.Time | null;
    const { body, checklist } = splitDescription(String(c.getFirstPropertyValue('description') ?? ''));
    const rruleProp = c.getFirstProperty('rrule');
    const rawRule = rruleProp ? rruleProp.toICALString().replace(/^RRULE:/i, '') : null;
    const reminders = c
      .getAllSubcomponents('valarm')
      .map((a) => a.getFirstPropertyValue('trigger'))
      .filter((t): t is ICAL.Duration => t instanceof ICAL.Duration)
      .map((d) => Math.round(-d.toSeconds() / 60))
      .filter((m) => (REMINDER_OPTIONS as readonly number[]).includes(m))
      .slice(0, 3);
    const schedule = toSchedule(start, end);
    return {
      uid: String(c.getFirstPropertyValue('uid') ?? newId()),
      title: String(c.getFirstPropertyValue('summary') ?? '').trim() || '(untitled)',
      body,
      checklist,
      schedule,
      rrule: schedule && rawRule && validRule(rawRule) ? rawRule : null,
      reminders: [...new Set(reminders)].sort((a, b) => a - b),
    };
  });
}

const OWN_UID = /^(.+)@todo-matrix$/;

/** ICS-2: upsert by UID: our own UIDs map to item ids, foreign UIDs to icsUid. */
export function applyImport(
  candidates: ImportCandidate[],
  existing: Item[],
  opts: { ownerId: string; categoryId: string | null },
): { created: Item[]; updated: Item[] } {
  const created: Item[] = [];
  const updated: Item[] = [];
  for (const c of candidates) {
    const ownId = OWN_UID.exec(c.uid)?.[1];
    const match = existing.find((i) => i.icsUid === c.uid || (ownId && i.id === ownId));
    const fields = {
      title: c.title.slice(0, 500),
      body: c.body,
      checklist: c.checklist,
      schedule: c.schedule,
      rrule: c.rrule,
      reminders: c.reminders,
    };
    if (match) {
      updated.push({ ...match, ...fields, stage: c.schedule ? (match.stage === 'done' ? 'done' : 'scheduled') : match.stage });
    } else {
      const base = createIdea({ ownerId: opts.ownerId, title: fields.title });
      created.push({ ...base, ...fields, icsUid: c.uid, categoryId: opts.categoryId, stage: c.schedule ? 'scheduled' : 'task' });
    }
  }
  return { created, updated };
}
