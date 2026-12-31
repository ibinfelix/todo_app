import { test, expect } from '@playwright/test';
import { readFileSync, existsSync } from 'node:fs';
import { join, extname, normalize } from 'node:path';
import { signUp, captureIdeas, openCard, closePanel, go, settle, localToday } from './helpers';

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };

test('[NFR-9] the static build runs under the GitHub Pages sub-path with hash routing', async ({ page, isMobile }) => {
  test.skip(isMobile, 'once is enough');
  const dist = join(process.cwd(), 'dist');
  // Serve dist/ at https://pages.example/todo_app/ (like <user>.github.io/<repo>/), nothing at the root.
  await page.route('https://pages.example/**', async (route) => {
    const url = new URL(route.request().url());
    if (!url.pathname.startsWith('/todo_app/')) return route.fulfill({ status: 404, body: 'not found' });
    const rel = url.pathname.slice('/todo_app/'.length) || 'index.html';
    const file = normalize(join(dist, rel));
    if (!file.startsWith(dist) || !existsSync(file)) return route.fulfill({ status: 404, body: 'not found' });
    return route.fulfill({ body: readFileSync(file), contentType: TYPES[extname(file)] ?? 'application/octet-stream' });
  });
  const html = readFileSync(join(dist, 'index.html'), 'utf8');
  expect(html).not.toMatch(/(src|href)="\/(?!\/)/); // no root-absolute asset paths
  await page.goto('https://pages.example/todo_app/');
  await expect(page.getByRole('button', { name: /create an account/i })).toBeVisible();
  await page.goto('https://pages.example/todo_app/#/matrix'); // deep link via the hash
  await expect(page.getByRole('button', { name: /create an account/i })).toBeVisible();
});

test('[NFR-8] core journey works in this browser: capture, curate, prioritise, schedule', async ({ page, browserName }) => {
  await signUp(page);
  await captureIdeas(page, [`Works in ${browserName}`]);
  await page.getByRole('button', { name: /close capture/i }).click();
  await openCard(page, `Works in ${browserName}`);
  const p = page.getByTestId('detail-panel');
  await p.getByRole('button', { name: /make it a task/i }).click();
  await p.getByLabel('Quadrant').selectOption('Q2');
  const today = localToday();
  await p.getByLabel('Date', { exact: true }).fill(today);
  await expect(p.getByLabel('Date', { exact: true })).toHaveValue(today);
  await closePanel(page);
  await settle(page);
  await go(page, 'matrix');
  await expect(page.getByTestId('zone-Q2').getByText(`Works in ${browserName}`)).toBeVisible();
  await go(page, 'calendar');
  await expect(page.getByTestId('cal-event').filter({ hasText: `Works in ${browserName}` }).first()).toBeVisible();
});

test('[NFR-6] no secrets in the bundle; no HTML injection sinks in the source', async ({ isMobile }) => {
  test.skip(isMobile, 'once is enough');
  const { readdirSync } = await import('node:fs');
  const read = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? read(join(dir, e.name)) : [join(dir, e.name)]));
  const bundle = read(join(process.cwd(), 'dist')).map((f) => readFileSync(f, 'utf8')).join('\n');
  for (const pattern of [/service_role/i, /sb_secret_/, /SERVICE_ROLE_KEY/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/]) expect(bundle).not.toMatch(pattern);
  const source = read(join(process.cwd(), 'src')).filter((f) => /\.(ts|svelte)$/.test(f)).map((f) => readFileSync(f, 'utf8')).join('\n');
  for (const sink of ['innerHTML', 'outerHTML', 'insertAdjacentHTML', '{@html', 'document.write(']) expect(source).not.toContain(sink);
});
