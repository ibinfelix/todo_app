import { test, expect } from '@playwright/test';
import { signUp, captureIdeas, settle, uniqueUser } from './helpers';

// CAP-5 needs a real server to go offline from: runs in `npm run e2e:supabase`.
const SUPABASE = process.env.E2E_BACKEND === 'supabase';

test('[CAP-5][NFR-7] capture offline, survive an offline reload, sync when back online', async ({ page, browser }) => {
  test.skip(!SUPABASE, 'needs the Supabase backend (npm run e2e:supabase)');
  const username = uniqueUser();
  await signUp(page, username);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // let the service worker take control of the page
  await expect(page.getByRole('heading', { name: 'Inbox' })).toBeVisible();

  await page.context().setOffline(true);
  await captureIdeas(page, ['offline thought']);
  await page.getByRole('button', { name: /close capture/i }).click();
  await expect(page.getByText(/offline/i).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText(/1 pending/).filter({ visible: true }).first()).toBeVisible();

  await page.reload(); // app shell from the service worker, data from the device cache
  await expect(page.getByTestId('item-card').filter({ hasText: 'offline thought' })).toBeVisible();

  await page.context().setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await settle(page);

  // A different device sees it: the server has it.
  const other = await browser.newContext();
  const p2 = await other.newPage();
  await p2.goto('./');
  await p2.getByLabel(/username/i).fill(username);
  await p2.getByLabel(/^password/i).fill('password123');
  await p2.getByRole('button', { name: /^log in$/i }).click();
  await expect(p2.getByTestId('item-card').filter({ hasText: 'offline thought' })).toBeVisible();
  await other.close();
});
