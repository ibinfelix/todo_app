import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { signUp, createTasks, openCard, closePanel, go } from './helpers';

type Route = 'inbox' | 'list' | 'board' | 'matrix' | 'calendar' | 'lists' | 'settings';
const ROUTES: Route[] = ['inbox', 'list', 'board', 'matrix', 'calendar', 'lists', 'settings'];

/** A user with a few items in different states, so every view has content. */
async function seeded(page: Page) {
  await signUp(page);
  await createTasks(page, ['Pay bills', 'Book dentist']);
  await go(page, 'list');
  await openCard(page, 'Pay bills');
  const p = page.getByTestId('detail-panel');
  await p.getByLabel('Priority').selectOption('1');
  await p.getByLabel('Quadrant').selectOption('Q1');
  await p.getByLabel('Category').selectOption({ label: 'Work' });
  await p.getByLabel('Date', { exact: true }).fill(new Date().toISOString().slice(0, 10));
  await page.waitForTimeout(700);
  await closePanel(page);
}

async function show(page: Page, r: Route) {
  await go(page, r);
  await expect(page.locator('main h1').first()).toBeVisible();
}

test.describe('Accessibility', () => {
  test('[NFR-4] axe finds no WCAG 2.1 AA violations on any view', async ({ page }) => {
    const check = async (where: string) => {
      const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      expect(res.violations.map((v) => `${where}: ${v.id} (${v.nodes.length}) ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
    };
    await page.goto('./');
    await check('login');
    await seeded(page);
    for (const r of ROUTES) {
      await show(page, r);
      await check(r);
    }
    await go(page, 'calendar');
    await page.getByRole('button', { name: /^month$/i }).click();
    await check('calendar-month');
    await go(page, 'list');
    await openCard(page, 'Pay bills');
    await check('detail');
  });

  test('[NFR-4] keyboard focus is always visible', async ({ page }) => {
    await seeded(page);
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab');
      const style = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement;
        const cs = getComputedStyle(el);
        return { tag: el.tagName, outline: cs.outlineStyle, width: cs.outlineWidth, shadow: cs.boxShadow };
      });
      if (style.tag === 'BODY') continue; // focus left the page (end of the tab order)
      expect(style.outline !== 'none' || style.shadow !== 'none', JSON.stringify(style)).toBe(true);
    }
  });
});

test.describe('Layout', () => {
  test('[NFR-1] no horizontal scroll at 360, 390, 768, 1280 and 1920 px', async ({ page, isMobile }) => {
    test.skip(isMobile, 'viewport sizes are set explicitly');
    await seeded(page);
    for (const w of [360, 390, 768, 1280, 1920]) {
      await page.setViewportSize({ width: w, height: 800 });
      for (const r of ROUTES) {
        await show(page, r);
        const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(over, `${r} at ${w}px`).toBeLessThanOrEqual(0);
      }
    }
  });

  test('[NFR-1] touch targets are at least 40 px on phones', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'phone layout');
    await seeded(page);
    const small: string[] = [];
    for (const r of ROUTES) {
      await show(page, r);
      small.push(
        ...(await page.evaluate((route) => {
          const out: string[] = [];
          for (const el of document.querySelectorAll<HTMLElement>('button, a[href], input:not([type=hidden]), select, textarea, label.hit, label.file')) {
            if (el.tagName === 'INPUT' && (el.closest('label.hit') || (el as HTMLInputElement).type === 'file')) continue; // the label is the target
            const b = el.getBoundingClientRect();
            if (!b.width || !b.height || getComputedStyle(el).visibility === 'hidden') continue;
            if (b.height < 40 || b.width < 40) out.push(`${route}: ${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 24)}" ${Math.round(b.width)}x${Math.round(b.height)}`);
          }
          return out;
        }, r)),
      );
    }
    expect([...new Set(small)]).toEqual([]);
  });

  test('[UI-6] phone layout: bottom tabs, floating capture, bottom-sheet detail, folded filters', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'phone layout');
    await seeded(page);
    const tabs = page.locator('nav.tabbar a');
    await expect(tabs).toHaveText(['Inbox', 'Matrix', 'Calendar', 'Lists']);
    const vh = page.viewportSize()!.height;
    expect((await page.locator('nav.tabbar').boundingBox())!.y).toBeGreaterThan(vh - 100);
    await expect(page.getByRole('button', { name: 'Capture an idea' })).toBeVisible();
    await go(page, 'list');
    await expect(page.getByTestId('filter-bar').getByRole('button', { name: /^filters/i })).toBeVisible();
    await expect(page.getByLabel('Stage')).toBeHidden();
    await openCard(page, 'Pay bills');
    const sheet = (await page.getByTestId('detail-panel').boundingBox())!;
    expect(sheet.width).toBeGreaterThan(page.viewportSize()!.width - 2);
  });

  test('[UI-7] desktop layout: sidebar, layout switch, right-side detail panel', async ({ page, isMobile }) => {
    test.skip(isMobile, 'desktop layout');
    await seeded(page);
    const sidebar = page.locator('nav.sidebar');
    await expect(sidebar).toBeVisible();
    await expect(sidebar.getByRole('button', { name: 'Today' })).toBeVisible();
    await expect(sidebar.getByRole('button', { name: 'Work' })).toBeVisible();
    await go(page, 'list');
    await expect(page.getByRole('navigation', { name: 'Layout' }).getByRole('link')).toHaveText(['List', 'Board', 'Matrix', 'Calendar']);
    await openCard(page, 'Pay bills');
    const panel = (await page.getByTestId('detail-panel').boundingBox())!;
    expect(panel.x).toBeGreaterThan(page.viewportSize()!.width / 2);
  });
});

test.describe('Visual system', () => {
  test('[UI-3] quadrant dot colours and priority shapes', async ({ page }) => {
    await seeded(page);
    await go(page, 'list');
    const c = page.getByTestId('item-card').filter({ hasText: 'Pay bills' });
    const q = await c.getByRole('img', { name: /quadrant: do/i }).evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(q).toBe('rgb(194, 85, 77)'); // #C2554D
    const p1 = await c.getByRole('img', { name: 'P1' }).evaluate((el) => {
      const cs = getComputedStyle(el);
      return { bg: cs.backgroundColor, w: el.getBoundingClientRect().width };
    });
    expect(p1.bg).not.toBe('rgba(0, 0, 0, 0)'); // filled
    expect(p1.w).toBeLessThanOrEqual(8);
    const p4 = page.getByTestId('item-card').filter({ hasText: 'Book dentist' }).getByRole('img', { name: /^P\d$/ });
    await expect(p4).toHaveCount(0); // P4 has no dot
  });

  test('[UI-4][UI-2] type scale 12/14/18 px, weights 400/600; every dot is 8 px or smaller', async ({ page }) => {
    await seeded(page);
    const bad: string[] = [];
    for (const r of ROUTES) {
      await show(page, r);
      bad.push(
        ...(await page.evaluate((route) => {
          const out: string[] = [];
          for (const el of document.querySelectorAll<HTMLElement>('body *')) {
            const b = el.getBoundingClientRect();
            if (!b.width || !b.height) continue;
            const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
            const cs = getComputedStyle(el);
            if (hasText || ['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(el.tagName)) {
              const size = parseFloat(cs.fontSize);
              if (![12, 14, 18].includes(size)) out.push(`${route}: size ${size}px <${el.tagName.toLowerCase()}> "${el.textContent!.trim().slice(0, 20)}"`);
              if (!['400', '600'].includes(cs.fontWeight)) out.push(`${route}: weight ${cs.fontWeight} <${el.tagName.toLowerCase()}> "${el.textContent!.trim().slice(0, 20)}"`);
            }
            if (el.classList.contains('dot') && (b.width > 8 || b.height > 8)) out.push(`${route}: dot ${b.width}x${b.height}`);
          }
          return out;
        }, r)),
      );
    }
    expect([...new Set(bad)]).toEqual([]);
  });

  test('[UI-5] at most one subtle shadow; line icons', async ({ page }) => {
    await seeded(page);
    const shadows = new Set<string>();
    for (const r of ROUTES) {
      await show(page, r);
      for (const s of await page.evaluate(() => [...document.querySelectorAll('body *')].map((el) => getComputedStyle(el).boxShadow).filter((s) => s !== 'none'))) shadows.add(s);
    }
    expect([...shadows].length).toBeLessThanOrEqual(1);
    const icons = await page.locator('nav svg').evaluateAll((svgs) => svgs.map((s) => ({ fill: getComputedStyle(s).fill, stroke: getComputedStyle(s).stroke })));
    expect(icons.length).toBeGreaterThan(0);
    for (const i of icons) expect(i.fill).toBe('none');
  });
});
