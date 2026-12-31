import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

// NFR-10: every M requirement in the SRS has at least one automated test tagged with its ID.
const root = join(__dirname, '..', '..');
const srs = readFileSync(join(root, 'docs', 'SRS.md'), 'utf8');
// Functional rows carry a priority column; NFR and UI rows are all mandatory.
const mustIds = [
  ...[...srs.matchAll(/^\| ([A-Z]+-\d+) \| M \|/gm)].map((m) => m[1]!),
  ...[...srs.matchAll(/^\| ((?:NFR|UI)-\d+) \|/gm)].map((m) => m[1]!),
];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(test|spec)\.ts$/.test(f) ? [p] : [];
  });
}
const tests = files(join(root, 'tests')).map((f) => readFileSync(f, 'utf8')).join('\n');

/** IDs referenced in test titles, including ranges like [SCH-4][SCH-5] and "UI-1..7". */
function tagged(id: string) {
  if (tests.includes(`[${id}]`)) return true;
  const [area, n] = id.split('-') as [string, string];
  return [...tests.matchAll(/\[([A-Z]+)-(\d+)\.\.(\d+)\]/g)].some(
    (m) => m[1] === area && Number(n) >= Number(m[2]) && Number(n) <= Number(m[3]),
  );
}

describe('[NFR-10] traceability', () => {
  it('finds the M requirements in the SRS', () => {
    expect(mustIds.length).toBeGreaterThan(60);
  });
  it('every M requirement has a tagged test', () => {
    expect(mustIds.filter((id) => !tagged(id))).toEqual([]);
  });
});
