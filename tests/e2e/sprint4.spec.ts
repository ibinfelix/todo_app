import { test, expect, type Page } from '@playwright/test';
import { signUp, logIn, logOut, createTasks, openCard, closePanel, go, settle, uniqueUser } from './helpers';

const panel = (page: Page) => page.getByTestId('detail-panel');
const card = (page: Page, title: string) => page.getByTestId('item-card').filter({ hasText: title });
const SUPABASE = process.env.E2E_BACKEND === 'supabase';

async function sharedWithMe(page: Page, isMobile: boolean) {
  if (isMobile) await go(page, 'lists');
  await page.getByRole('button', { name: 'Shared with me' }).first().click();
}

test.describe('Sharing', () => {
  test('[SHR-1][SHR-3][SHR-5] invite by username; member edits but cannot delete or re-categorise', async ({ page, isMobile }) => {
    const bob = uniqueUser();
    await signUp(page, bob);
    await logOut(page);
    const alice = uniqueUser();
    await signUp(page, alice);
    await createTasks(page, ['Plan trip']);
    await go(page, 'list');
    await openCard(page, 'Plan trip');
    const share = panel(page).getByTestId('share-panel');
    await share.getByLabel('Username to invite').fill('nobody-here');
    await share.getByRole('button', { name: 'Invite' }).click();
    await expect(share.getByRole('alert')).toHaveText('No user with that username');
    await share.getByLabel('Username to invite').fill(bob);
    await share.getByRole('button', { name: 'Invite' }).click();
    await expect(share.getByRole('list', { name: 'Members' })).toContainText(`@${bob}`);
    await expect(share).toContainText(`Owner: @${alice}`);
    await share.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `tests/e2e/__screenshots__/sharing-${isMobile ? 390 : 1280}.png` });
    await closePanel(page);
    await expect(card(page, 'Plan trip').getByLabel('Shared')).toBeVisible();
    await logOut(page);

    await logIn(page, bob);
    await sharedWithMe(page, isMobile);
    await openCard(page, 'Plan trip');
    await expect(panel(page).getByLabel('Category')).toBeDisabled();
    await expect(panel(page).getByRole('button', { name: /^discard$/i })).toHaveCount(0);
    await expect(panel(page).getByTestId('share-panel').getByLabel('Username to invite')).toHaveCount(0);
    await panel(page).getByLabel('Title').fill('Plan trip to Lisbon');
    await page.waitForTimeout(700);
    await closePanel(page);
    await logOut(page);

    await logIn(page, alice);
    await go(page, 'list');
    await expect(card(page, 'Plan trip to Lisbon')).toBeVisible();
  });

  test('[SHR-2][SHR-4] sharing a list covers future items; revoking removes access', async ({ page, isMobile }) => {
    const bob = uniqueUser();
    await signUp(page, bob);
    await logOut(page);
    const alice = uniqueUser();
    await signUp(page, alice);
    await go(page, 'lists');
    await page.getByRole('button', { name: 'Share list: Work' }).click();
    const share = page.getByTestId('share-panel');
    await share.getByLabel('Username to invite').fill(bob);
    await share.getByRole('button', { name: 'Invite' }).click();
    await expect(share.getByRole('list', { name: 'Members' })).toContainText(`@${bob}`);
    // an item added to Work after the invite
    await go(page, 'inbox');
    await createTasks(page, ['Quarterly report']);
    await go(page, 'list');
    await openCard(page, 'Quarterly report');
    await panel(page).getByLabel('Category').selectOption({ label: 'Work' });
    await page.waitForTimeout(700);
    await expect(panel(page).getByTestId('share-panel')).toContainText(`@${bob} (via list)`);
    await closePanel(page);
    await logOut(page);

    await logIn(page, bob);
    await sharedWithMe(page, isMobile);
    await expect(card(page, 'Quarterly report')).toBeVisible();
    await logOut(page);

    await logIn(page, alice);
    await go(page, 'lists');
    await page.getByRole('button', { name: 'Share list: Work' }).click();
    await page.getByRole('button', { name: `Remove @${bob}` }).click();
    await expect(page.getByTestId('share-panel')).toContainText('Not shared');
    await logOut(page);

    await logIn(page, bob);
    await go(page, 'list');
    await expect(card(page, 'Quarterly report')).toHaveCount(0);
  });

  test('[SHR-7] isolation: another user never sees unshared items, also not in search', async ({ page }) => {
    const alice = uniqueUser();
    await signUp(page, alice);
    await createTasks(page, ['Secret plan']);
    await logOut(page);
    await signUp(page, uniqueUser());
    await go(page, 'list');
    await page.getByLabel('Search').fill('Secret');
    await expect(card(page, 'Secret plan')).toHaveCount(0);
  });
});

test.describe('Concurrent edits (two browsers)', () => {
  test('[SHR-6] live update note, and checklist entries added on both sides are kept', async ({ page, browser, isMobile }) => {
    test.skip(!SUPABASE, 'two simultaneous users need the Supabase backend (npm run e2e:supabase)');
    test.skip(isMobile, 'one run is enough');
    const bobCtx = await browser.newContext();
    const bobPage = await bobCtx.newPage();
    const bob = uniqueUser();
    await signUp(bobPage, bob);

    const alice = uniqueUser();
    await signUp(page, alice);
    await createTasks(page, ['Groceries']);
    await go(page, 'list');
    await openCard(page, 'Groceries');
    await panel(page).getByTestId('share-panel').getByLabel('Username to invite').fill(bob);
    await panel(page).getByTestId('share-panel').getByRole('button', { name: 'Invite' }).click();
    await panel(page).getByLabel('Add entry').fill('milk');
    await panel(page).getByLabel('Add entry').press('Enter');
    await settle(page);

    await go(bobPage, 'list');
    await sharedWithMe(bobPage, false);
    await openCard(bobPage, 'Groceries');
    await bobPage.getByTestId('detail-panel').getByLabel('Add entry').fill('eggs');
    await bobPage.getByTestId('detail-panel').getByLabel('Add entry').press('Enter');
    await settle(bobPage);

    await expect(panel(page).getByTestId('updated-by')).toHaveText(`Updated by @${bob}`);
    await expect(panel(page).getByRole('checkbox', { name: 'eggs', exact: true })).toBeVisible();
    await panel(page).getByLabel('Add entry').fill('bread');
    await panel(page).getByLabel('Add entry').press('Enter');
    await settle(page);
    for (const t of ['milk', 'eggs', 'bread']) {
      await expect(bobPage.getByTestId('detail-panel').getByRole('checkbox', { name: t, exact: true })).toBeVisible();
    }
    await bobCtx.close();
  });
});
