import type { Item } from '../domain/item';
import { addDays } from '../domain/calendar';

/** RFC 5545 §3.3.11 TEXT escaping. */
export const escapeText = (s: string) => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,');

/** RFC 5545 §3.1: fold lines longer than 75 octets (never splitting a UTF-8 character). */
export function foldLine(line: string): string {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const out: string[] = [];
  let cur = '';
  let curBytes = 0;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    const limit = out.length === 0 ? 75 : 74; // continuation lines start with a space
    if (curBytes + b > limit) {
      out.push(cur);
      cur = '';
      curBytes = 0;
    }
    cur += ch;
    curBytes += b;
  }
  out.push(cur);
  return out.map((l, i) => (i === 0 ? l : ` ${l}`)).join('\r\n');
}

const pad = (n: number) => String(n).padStart(2, '0');
const utcStamp = (d: Date) =>
  `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
const dateVal = (iso: string) => iso.replaceAll('-', '');
const localDateTime = (iso: string, hhmm: string) => `${dateVal(iso)}T${hhmm.replace(':', '')}00`;

export const uidOf = (item: Item) => item.icsUid ?? `${item.id}@todo-matrix`;

/** Notes + checklist as description lines ("[ ] text" / "[x] text"), read back by readIcs (ICS-3). */
export function describe(item: Item): string {
  const list = item.checklist.map((c) => `[${c.done ? 'x' : ' '}] ${c.text}`).join('\n');
  return [item.body, list].filter(Boolean).join('\n\n');
}

export function writeIcs(items: Item[], opts: { now?: Date; categoryName?: (item: Item) => string | undefined } = {}): string {
  const stamp = utcStamp(opts.now ?? new Date());
  const L: string[] = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Todo Matrix//EN', 'CALSCALE:GREGORIAN'];
  for (const item of items) {
    const s = item.schedule;
    const kind = s ? 'VEVENT' : 'VTODO';
    L.push(`BEGIN:${kind}`, `UID:${uidOf(item)}`, `DTSTAMP:${stamp}`, `SUMMARY:${escapeText(item.title)}`);
    if (s && s.start) {
      L.push(`DTSTART:${localDateTime(s.date, s.start)}`, `DTEND:${localDateTime(s.date, s.end ?? s.start)}`);
    } else if (s) {
      L.push(`DTSTART;VALUE=DATE:${dateVal(s.date)}`, `DTEND;VALUE=DATE:${dateVal(addDays(s.date, 1))}`);
    }
    if (kind === 'VTODO') L.push(`STATUS:${item.stage === 'done' ? 'COMPLETED' : 'NEEDS-ACTION'}`);
    const desc = describe(item);
    if (desc) L.push(`DESCRIPTION:${escapeText(desc)}`);
    if (item.rrule && s) L.push(`RRULE:${item.rrule}`);
    const cat = opts.categoryName?.(item);
    if (cat) L.push(`CATEGORIES:${escapeText(cat)}`);
    if (s) {
      for (const m of item.reminders) {
        L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escapeText(item.title)}`, `TRIGGER:${m === 0 ? 'PT0M' : `-PT${m}M`}`, 'END:VALARM');
      }
    }
    L.push(`END:${kind}`);
  }
  L.push('END:VCALENDAR');
  return L.map(foldLine).join('\r\n') + '\r\n';
}
