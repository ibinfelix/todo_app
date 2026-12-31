import { test, expect, type Page } from '@playwright/test';
import { signUp, captureIdeas, createTasks, openCard, closePanel, go, drag, touchDrag, settle } from './helpers';

const panel = (page: Page) => page.getByTestId('detail-panel');
const card = (page: Page, title: string) => page.getByTestId('item-card').filter({ hasText: title });

/** On phones the filter controls are folded behind a "Filters" toggle (UI-6). */
async function openFilters(page: Page) {
  const toggle = page.getByTestId('filter-bar').getByRole('button', { name: /^filters/i });
  if (await toggle.isVisible()) await toggle.click();
}

async function openQuick(page: Page, name: RegExp, isMobile: boolean) {
  if (isMobile) await go(page, 'lists');
  await page.getByRole('button', { name }).first().click();
}

test.describe('Curation', () => {
  test('[CUR-1][CUR-2] edit priority in the detail panel; card shows the priority dot', async ({ page }) => {
    await signUp(page);
    await captureIdeas(page, ['Prioritise me']);
    await page.getByRole('button', { name: /close capture/i }).click();
    await openCard(page, 'Prioritise me');
    await panel(page).getByLabel('Priority').selectOption('1');
    await panel(page).getByLabel('Title').fill('Prioritised');
    await page.waitForTimeout(700);
    await closePanel(page);
    await expect(card(page, 'Prioritised').getByRole('img', { name: 'P1' })).toBeVisible();
    await settle(page);
    await page.reload();
    await expect(card(page, 'Prioritised').getByRole('img', { name: 'P1' })).toBeVisible();
  });

  test('[CUR-3] discard with undo; archive hides from inbox and shows in Archived', async ({ page, isMobile }) => {
    await signUp(page);
    await captureIdeas(page, ['to discard', 'to archive']);
    await page.getByRole('button', { name: /close capture/i }).click();
    await openCard(page, 'to discard');
    await panel(page).getByRole('button', { name: /^discard$/i }).click();
    await expect(card(page, 'to discard')).toHaveCount(0);
    await page.getByRole('button', { name: /undo/i }).click();
    await expect(card(page, 'to discard')).toHaveCount(1);

    await openCard(page, 'to archive');
    await panel(page).getByRole('button', { name: /^archive$/i }).click();
    await closePanel(page);
    await expect(card(page, 'to archive')).toHaveCount(0);
    await openQuick(page, /^archived$/i, isMobile);
    await expect(card(page, 'to archive')).toHaveCount(1);
  });

  test('[CUR-4] merge two ideas', async ({ page }) => {
    await signUp(page);
    await captureIdeas(page, ['part two', 'part one']);
    await page.getByRole('button', { name: /close capture/i }).click();
    await page.getByRole('button', { name: /^select$/i }).click();
    await page.getByRole('checkbox', { name: /part one/ }).check();
    await page.getByRole('checkbox', { name: /part two/ }).check();
    await page.getByRole('button', { name: /merge selected/i }).click();
    await expect(page.getByTestId('item-card')).toHaveCount(1);
    await expect(page.getByTestId('item-card')).toHaveText(/part one/);
  });

  test('[CUR-5][CUR-6] promote to task; board shows it under Tasks; drag between columns persists', async ({ page }) => {
    await signUp(page);
    await createTasks(page, ['promoted']);
    await captureIdeas(page, ['still an idea']);
    await expect(card(page, 'promoted')).toHaveCount(0); // left the inbox
    await go(page, 'board');
    await expect(page.getByTestId('col-task').getByText('promoted')).toBeVisible();
    await drag(page, card(page, 'still an idea'), page.getByTestId('col-curated'));
    await expect(page.getByTestId('col-curated').getByText('still an idea')).toBeVisible();
    await settle(page);
    await page.reload();
    await expect(page.getByTestId('col-curated').getByText('still an idea')).toBeVisible();
  });

  test('[PRI-5] keyboard moves cards between board columns', async ({ page }) => {
    await signUp(page);
    await captureIdeas(page, ['keyboard card']);
    await go(page, 'board');
    await card(page, 'keyboard card').focus();
    await page.keyboard.press('3');
    await expect(page.getByTestId('col-task').getByText('keyboard card')).toBeVisible();
  });
});

test.describe('Eisenhower matrix', () => {
  test('[PRI-1][PRI-2][PRI-4] tasks start Unsorted; dragging to a quadrant sets flags and dot', async ({ page }) => {
    await signUp(page);
    await createTasks(page, ['urgent thing']);
    await go(page, 'matrix');
    await expect(page.getByTestId('zone-unsorted').getByText('urgent thing')).toBeVisible();
    await drag(page, card(page, 'urgent thing'), page.getByTestId('zone-Q1'));
    await expect(page.getByTestId('zone-Q1').getByText('urgent thing')).toBeVisible();
    await expect(card(page, 'urgent thing').getByRole('img', { name: /quadrant: do/i })).toBeVisible();
    await settle(page);
    await page.reload();
    await expect(page.getByTestId('zone-Q1').getByText('urgent thing')).toBeVisible();
  });

  test('[PRI-5] keys 1–4 and 0 move the focused card', async ({ page }) => {
    await signUp(page);
    await createTasks(page, ['keyed']);
    await go(page, 'matrix');
    await card(page, 'keyed').focus();
    await page.keyboard.press('2');
    await expect(page.getByTestId('zone-Q2').getByText('keyed')).toBeVisible();
    await card(page, 'keyed').focus();
    await page.keyboard.press('0');
    await expect(page.getByTestId('zone-unsorted').getByText('keyed')).toBeVisible();
  });

  test('[PRI-3] manual order inside a quadrant persists', async ({ page, isMobile }) => {
    await signUp(page);
    await createTasks(page, ['alpha', 'beta']);
    await go(page, 'matrix');
    for (const t of ['alpha', 'beta']) {
      await card(page, t).focus();
      await page.keyboard.press('1');
      await expect(page.getByTestId('zone-Q1').getByText(t)).toBeVisible();
    }
    const q1 = page.getByTestId('zone-Q1').getByTestId('item-card');
    await expect(q1).toHaveText([/alpha/, /beta/]);
    if (isMobile) await touchDrag(page, card(page, 'beta'), card(page, 'alpha'), 'top');
    else await drag(page, card(page, 'beta'), card(page, 'alpha'), 'top');
    await expect(q1).toHaveText([/beta/, /alpha/]);
    await settle(page);
    await page.reload();
    await expect(page.getByTestId('zone-Q1').getByTestId('item-card')).toHaveText([/beta/, /alpha/]);
  });

  test('[NFR-2] touch drag (long-press) moves a card on mobile', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'touch path');
    await signUp(page);
    await createTasks(page, ['touch me']);
    await go(page, 'matrix');
    await touchDrag(page, card(page, 'touch me'), page.getByTestId('zone-Q2'));
    await expect(page.getByTestId('zone-Q2').getByText('touch me')).toBeVisible();
  });
});

test.describe('Categories', () => {
  test('[CAT-1][CAT-2] defaults exist; create, rename, recolor, archive', async ({ page }) => {
    await signUp(page);
    await go(page, 'lists');
    const list = page.getByTestId('category-list');
    for (const n of ['Adhoc', 'Work', 'Personal', 'Chores', 'Wishlist']) await expect(list.getByText(n, { exact: true })).toBeVisible();
    await page.getByLabel('Category name').fill('Garden');
    await page.getByRole('radio', { name: 'Color 3' }).click();
    await page.getByRole('button', { name: /^save$/i }).click();
    await expect(list.getByText('Garden', { exact: true })).toBeVisible();
    await list.locator('li').filter({ hasText: 'Garden' }).getByRole('button', { name: /rename/i }).click();
    await list.getByLabel('Category name').fill('Yard'); // the row is now in edit mode
    await list.getByLabel('Category name').press('Enter');
    await expect(list.getByText('Yard', { exact: true })).toBeVisible();
    await list.locator('li').filter({ hasText: 'Yard' }).getByLabel(/color: yard/i).selectOption({ index: 0 });
    await list.locator('li').filter({ hasText: 'Yard' }).getByRole('button', { name: /archive category: yard/i }).click();
    await expect(list.getByText('Yard', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Archived categories' })).toBeVisible();
  });

  test('[CAT-1] default categories are created in the user language', async ({ page }) => {
    await page.goto('./');
    await page.getByRole('combobox', { name: /language/i }).selectOption('es');
    await page.getByRole('button', { name: /crea una cuenta/i }).click();
    await page.getByLabel(/usuario/i).fill(`es${Date.now().toString(36)}`);
    await page.getByLabel(/contraseña/i).fill('password123');
    await page.getByRole('button', { name: /^crear cuenta$/i }).click();
    await expect(page.getByRole('heading', { name: 'Bandeja' })).toBeVisible();
    await go(page, 'lists');
    await expect(page.getByTestId('category-list').getByText('Trabajo', { exact: true })).toBeVisible();
  });

  test('[CAT-3][CAT-4] assign category in the panel; category view groups by stage', async ({ page, isMobile }) => {
    await signUp(page);
    await createTasks(page, ['work task']);
    await captureIdeas(page, ['work idea']);
    await page.getByRole('button', { name: /close capture/i }).click();
    for (const t of ['work idea']) {
      await openCard(page, t);
      await panel(page).getByLabel('Category').selectOption({ label: 'Work' });
      await closePanel(page);
    }
    await go(page, 'list');
    await openCard(page, 'work task');
    await panel(page).getByLabel('Category').selectOption({ label: 'Work' });
    await closePanel(page);
    await openQuick(page, /^work$/i, isMobile);
    await expect(page.getByTestId('group-idea').getByText('work idea')).toBeVisible();
    await expect(page.getByTestId('group-task').getByText('work task')).toBeVisible();
  });

  test('[CAT-3] drag a card onto a sidebar category', async ({ page, isMobile }) => {
    test.skip(isMobile, 'sidebar is desktop-only');
    await signUp(page);
    await captureIdeas(page, ['drag to chores']);
    await page.getByRole('button', { name: /close capture/i }).click();
    await go(page, 'board');
    await drag(page, card(page, 'drag to chores'), page.getByTestId('cat-drop-Chores'));
    await expect(card(page, 'drag to chores').getByRole('img', { name: /category: chores/i })).toBeVisible();
  });
});

test.describe('Filtering', () => {
  async function seed(page: Page) {
    await signUp(page);
    await createTasks(page, ['buy milk', 'write report', 'call mom']);
    await go(page, 'matrix');
    await card(page, 'write report').focus();
    await page.keyboard.press('1');
    await card(page, 'call mom').focus();
    await page.keyboard.press('2');
    await expect(page.getByTestId('zone-Q2').getByText('call mom')).toBeVisible();
  }

  test('[FLT-1] quick view Q1 shows only Q1 tasks', async ({ page, isMobile }) => {
    await seed(page);
    await openQuick(page, /do \(q1\)/i, isMobile);
    await expect(page.getByTestId('item-card')).toHaveText([/write report/]);
  });

  test('[FLT-2][FLT-3] combined filters with chips persist across layouts', async ({ page }) => {
    await seed(page);
    await go(page, 'list');
    const bar = page.getByTestId('filter-bar');
    await openFilters(page);
    await bar.getByLabel('Quadrant').selectOption('Q1');
    await bar.getByLabel('Quadrant').selectOption('Q2');
    await expect(page.getByTestId('item-card')).toHaveCount(2);
    await bar.getByLabel('Search').fill('MOM');
    await expect(page.getByTestId('item-card')).toHaveText([/call mom/]);
    await page.getByRole('link', { name: 'Matrix' }).locator('visible=true').first().click();
    await expect(page.getByTestId('matrix').getByTestId('item-card')).toHaveText([/call mom/]);
    await page.getByRole('button', { name: /remove filter plan/i }).click();
    await expect(page.getByTestId('matrix').getByTestId('item-card')).toHaveCount(0);
  });

  test('[FLT-4] save a view and reopen it', async ({ page, isMobile }) => {
    await seed(page);
    await go(page, 'list');
    await openFilters(page);
    await page.getByTestId('filter-bar').getByLabel('Quadrant').selectOption('Q2');
    await page.getByRole('button', { name: /save view/i }).click();
    await page.getByLabel('View name').fill('Planning');
    await page.getByRole('button', { name: /^save$/i }).click();
    await page.getByRole('button', { name: /clear filters/i }).click();
    await expect(page.getByTestId('item-card')).toHaveCount(3);
    await openQuick(page, /^planning$/i, isMobile);
    await expect(page.getByTestId('item-card')).toHaveText([/call mom/]);
  });
});

test('[UI-2] board and matrix keep color to small dots', async ({ page }) => {
  await signUp(page);
  await createTasks(page, ['colour check']);
  await go(page, 'matrix');
  await card(page, 'colour check').focus();
  await page.keyboard.press('1');
  for (const r of ['matrix', 'board', 'lists'] as const) {
    await go(page, r);
    const offenders = await page.evaluate(() => {
      const sat = (c: string) => {
        const m = c.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/);
        if (!m || (m[4] !== undefined && Number(m[4]) === 0)) return 0;
        const [r, g, b] = [m[1], m[2], m[3]].map((v) => Number(v) / 255) as [number, number, number];
        const max = Math.max(r, g, b), min = Math.min(r, g, b);
        return max === 0 ? 0 : (max - min) / max;
      };
      return [...document.querySelectorAll<HTMLElement>('body *')]
        .filter((el) => sat(getComputedStyle(el).backgroundColor) > 0.25)
        .filter((el) => { const b = el.getBoundingClientRect(); return !el.classList.contains('dot') || b.width > 8 || b.height > 8; })
        .map((el) => `${el.tagName}.${el.className}`);
    });
    expect(offenders, r).toEqual([]);
    await page.screenshot({ path: `tests/e2e/__screenshots__/${r}-${test.info().project.name}.png`, fullPage: true });
  }
});
