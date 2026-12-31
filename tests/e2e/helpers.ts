import { expect, type Locator, type Page } from '@playwright/test';

let counter = 0;
export const uniqueUser = () => `u${Date.now().toString(36)}${(counter++).toString(36)}`;

export async function signUp(page: Page, username = uniqueUser(), password = 'password123') {
  await page.goto('./');
  await page.getByRole('button', { name: /create an account|crea una cuenta/i }).click();
  await page.getByLabel(/username|usuario/i).fill(username);
  await page.getByLabel(/^password|contraseña/i).fill(password);
  await page.getByRole('button', { name: /^create account$|^crear cuenta$/i }).click();
  await expect(page.getByRole('heading', { name: /inbox|bandeja/i })).toBeVisible({ timeout: 10_000 }); // network-bound
  return { username, password };
}

export async function captureIdeas(page: Page, titles: string[]) {
  const fab = page.getByTestId('fab');
  if (await fab.isVisible()) await fab.click();
  const input = page.getByTestId('quick-add').getByRole('textbox');
  for (const t of titles) {
    await input.fill(t);
    await input.press('Enter');
  }
}

export async function gotoRoute(page: Page, name: RegExp) {
  await page.getByRole('link', { name }).locator('visible=true').first().click();
}

/** Opens an item from any visible card list. */
export async function openCard(page: Page, title: string) {
  await page.getByTestId('item-card').filter({ hasText: title }).first().click();
  await expect(page.getByTestId('detail-panel')).toBeVisible();
}
export async function closePanel(page: Page) {
  await page.getByTestId('detail-panel').getByRole('button', { name: /^close$|^cerrar$/i }).click();
  await expect(page.getByTestId('detail-panel')).toHaveCount(0);
}

/** Capture ideas and turn them into tasks via the detail panel. */
export async function createTasks(page: Page, titles: string[]) {
  await captureIdeas(page, titles);
  await page.getByRole('button', { name: /close capture/i }).click();
  for (const t of titles) {
    await openCard(page, t);
    await page.getByTestId('detail-panel').getByRole('button', { name: /make it a task/i }).click();
    await closePanel(page);
  }
}

export async function go(page: Page, route: 'inbox' | 'list' | 'board' | 'matrix' | 'calendar' | 'lists' | 'settings') {
  await page.evaluate((r) => (location.hash = `#/${r}`), route);
}

/** Pointer drag with intermediate moves (svelte-dnd-action needs movement). */
export async function drag(page: Page, source: Locator, target: Locator, where: 'centre' | 'top' = 'centre') {
  const s = (await source.boundingBox())!;
  const t = (await target.boundingBox())!;
  await page.mouse.move(s.x + s.width / 2, s.y + s.height / 2);
  await page.mouse.down();
  await page.mouse.move(s.x + s.width / 2 + 5, s.y + s.height / 2 + 5, { steps: 3 });
  const ty = where === 'top' ? t.y + 4 : t.y + Math.min(t.height / 2, 30);
  await page.mouse.move(t.x + t.width / 2, ty, { steps: 12 });
  await page.waitForTimeout(150);
  await page.mouse.up();
  await dropFinished(page);
}

/** svelte-dnd-action finishes a drop after its animation: wait for the floating clone and placeholder to go. */
export async function dropFinished(page: Page) {
  await expect(page.locator('#dnd-action-dragged-el')).toHaveCount(0);
  await expect(page.locator('[data-is-dnd-shadow-item-hint], li.shadow')).toHaveCount(0);
}

/** Touch drag via CDP: long-press, move, release (NFR-2). Chromium only. */
export async function touchDrag(page: Page, source: Locator, target: Locator, where: 'centre' | 'top' = 'centre') {
  const cdp = await page.context().newCDPSession(page);
  const s = (await source.boundingBox())!;
  const t = (await target.boundingBox())!;
  const at = (x: number, y: number) => [{ x, y, id: 1, radiusX: 1, radiusY: 1, force: 1 }];
  const sx = s.x + s.width / 2, sy = s.y + s.height / 2;
  const tx = t.x + t.width / 2, ty = where === 'top' ? t.y + 4 : t.y + Math.min(t.height / 2, 30);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(sx, sy) });
  await page.waitForTimeout(400); // long-press (delayTouchStart 250 ms)
  for (let i = 1; i <= 12; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(sx + ((tx - sx) * i) / 12, sy + ((ty - sy) * i) / 12) });
    await page.waitForTimeout(16);
  }
  await page.waitForTimeout(150);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await dropFinished(page);
}

/** Waits until every local change has been handed to the server (outbox empty), as before a real reload. */
export async function settle(page: Page, timeout = 5_000) {
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const dbs = await indexedDB.databases();
        let pending = 0;
        for (const d of dbs.filter((x) => x.name?.startsWith('todo-matrix-cache:'))) {
          const db: IDBDatabase = await new Promise((res, rej) => { const q = indexedDB.open(d.name!); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
          if (db.objectStoreNames.contains('outbox')) {
            pending += await new Promise<number>((res) => { const q = db.transaction('outbox').objectStore('outbox').count(); q.onsuccess = () => res(q.result); });
          }
          db.close();
        }
        return pending;
      }),
      { timeout },
    )
    .toBe(0);
}

export async function logIn(page: Page, username: string, password = 'password123') {
  await page.goto('./');
  await page.getByLabel(/username|usuario/i).fill(username);
  await page.getByLabel(/^password|contraseña/i).fill(password);
  await page.getByRole('button', { name: /^log in$|^entrar$/i }).click();
  await expect(page.getByRole('heading', { name: /inbox|bandeja/i })).toBeVisible({ timeout: 10_000 }); // network-bound
}

export async function logOut(page: Page) {
  await settle(page);
  await go(page, 'settings');
  await page.getByRole('button', { name: /log out|salir/i }).click();
  await expect(page.getByRole('button', { name: /^log in$|^entrar$/i })).toBeVisible();
}

/** Today's date in the browser's local timezone (YYYY-MM-DD), as the date inputs and calendar use it. */
export function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
