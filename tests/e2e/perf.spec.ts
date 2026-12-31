import { test, expect } from '@playwright/test';
import { readdirSync, statSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';
import { signUp, go, settle } from './helpers';

function backupWith(n: number) {
  const now = new Date().toISOString();
  const stages = ['idea', 'curated', 'task', 'scheduled', 'done'] as const;
  const items = Array.from({ length: n }, (_, i) => ({
    id: crypto.randomUUID(), ownerId: 'x', stage: stages[i % 5], title: `Item ${i}`, body: i % 3 ? '' : 'some notes',
    checklist: [], priority: ((i % 4) + 1), urgent: i % 2 === 0, important: i % 3 === 0, categoryId: null,
    schedule: stages[i % 5] === 'scheduled' ? { date: now.slice(0, 10), start: null, end: null } : null,
    rrule: null, reminders: [], memberIds: [], order: i, icsUid: null, createdAt: now, updatedAt: now,
    completedAt: stages[i % 5] === 'done' ? now : null, updatedBy: null,
  }));
  return JSON.stringify({ app: 'todo-matrix', version: 1, exportedAt: now, items, categories: [], shares: [] });
}

test('[NFR-3] bundle fits a 2 s first load on 4G (<= 200 KB gzipped JS+CSS)', async ({ isMobile }) => {
  test.skip(isMobile, 'once is enough');
  const dir = join(process.cwd(), 'dist', 'assets');
  const total = readdirSync(dir).filter((f) => /\.(js|css)$/.test(f)).reduce((n, f) => n + gzipSync(readFileSync(join(dir, f))).length, 0);
  expect(total).toBeLessThanOrEqual(200 * 1024);
  expect(statSync(join(dir, '..', 'index.html')).size).toBeLessThan(4096);
});

test('[NFR-3] smooth with 1,000 items: views render and search responds quickly', async ({ page, isMobile }) => {
  test.skip(isMobile, 'desktop timing');
  test.setTimeout(120_000);
  await signUp(page);
  await go(page, 'settings');
  await page.getByTestId('json-file').setInputFiles({ name: 'big.json', mimeType: 'application/json', buffer: Buffer.from(backupWith(1000)) });
  await expect(page.getByRole('status').filter({ hasText: /restored/i })).toBeVisible({ timeout: 60_000 });
  await settle(page, 60_000);
  // Measure a normal session with 1,000 items (reopened app, startup sync included), not the restore's echo.
  await page.reload();
  await expect(page.locator('main h1').first()).toBeVisible();
  const timings: Record<string, number> = {};
  for (const r of ['list', 'board', 'matrix', 'calendar'] as const) {
    const t0 = Date.now();
    await go(page, r);
    await expect(page.locator('main h1').first()).toBeVisible();
    await page.evaluate(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res))));
    timings[r] = Date.now() - t0;
  }
  await go(page, 'list');
  await expect(page.getByTestId('item-card').first()).toBeVisible();
  // in-page: from the input event to the next painted frame
  timings.search = await page.evaluate(async () => {
    const input = document.querySelector<HTMLInputElement>('input[type=search]')!;
    const t0 = performance.now();
    input.value = 'Item 99';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
    return performance.now() - t0;
  });
  console.log('NFR-3 timings (ms)', JSON.stringify(timings));
  await expect(page.getByTestId('item-card').filter({ hasText: 'Item 999' })).toBeVisible();
  for (const r of ['list', 'board', 'matrix', 'calendar']) expect(timings[r], r).toBeLessThan(1500);
  expect(timings.search).toBeLessThan(150);
});
