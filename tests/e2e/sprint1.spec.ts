import { test, expect } from '@playwright/test';
import { signUp, captureIdeas, go, uniqueUser, settle } from './helpers';

test.describe('Auth', () => {
  test('[AUTH-1][AUTH-3] sign up without email, log out, log back in', async ({ page }) => {
    await page.goto('./');
    await expect(page.locator('input[type=email]')).toHaveCount(0);
    const { username, password } = await signUp(page);
    await go(page, 'settings');
    await page.getByRole('button', { name: /log out/i }).click();
    await expect(page.getByTestId('login-form')).toBeVisible();

    await page.getByLabel(/username/i).fill(username);
    await page.getByLabel(/^password/i).fill('wrongpassword');
    await page.getByRole('button', { name: /^log in$/i }).click();
    await expect(page.getByRole('alert')).toHaveText(/wrong username or password/i);

    await page.getByLabel(/^password/i).fill(password);
    await page.getByRole('button', { name: /^log in$/i }).click();
    await expect(page.getByRole('heading', { name: /inbox/i })).toBeVisible();

    await settle(page);
    await page.reload(); // session persists until logout
    await expect(page.getByRole('heading', { name: /inbox/i })).toBeVisible();
  });

  test('[AUTH-1] invalid username and short password are rejected', async ({ page }) => {
    await page.goto('./');
    await page.getByRole('button', { name: /create an account/i }).click();
    await page.getByLabel(/username/i).fill('a b');
    await page.getByLabel(/^password/i).fill('longenough');
    await page.getByRole('button', { name: /^create account$/i }).click();
    await expect(page.getByRole('alert')).toHaveText(/3–24 characters/);
    await page.getByLabel(/username/i).fill(uniqueUser());
    await page.getByLabel(/^password/i).fill('short');
    await page.getByRole('button', { name: /^create account$/i }).click();
    await expect(page.getByRole('alert')).toHaveText(/at least 8/);
  });

  test('[AUTH-2] usernames are unique regardless of case', async ({ page }) => {
    const { username } = await signUp(page);
    await go(page, 'settings');
    await page.getByRole('button', { name: /log out/i }).click();
    await page.getByRole('button', { name: /create an account/i }).click();
    await page.getByLabel(/username/i).fill(username.toUpperCase());
    await page.getByLabel(/^password/i).fill('anotherpass');
    await page.getByRole('button', { name: /^create account$/i }).click();
    await expect(page.getByRole('alert')).toHaveText(/taken/i);
  });

  test('[AUTH-5] change password', async ({ page }) => {
    const { username, password } = await signUp(page);
    await go(page, 'settings');
    await page.getByLabel('Current password').fill(password);
    await page.getByLabel('New password').fill('brandnewpass');
    await page.getByRole('button', { name: /^save$/i }).click();
    await expect(page.getByRole('status')).toHaveText(/password changed/i);
    await page.getByRole('button', { name: /log out/i }).click();
    await page.getByLabel(/username/i).fill(username);
    await page.getByLabel(/^password/i).fill(password);
    await page.getByRole('button', { name: /^log in$/i }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await page.getByLabel(/^password/i).fill('brandnewpass');
    await page.getByRole('button', { name: /^log in$/i }).click();
    await expect(page.getByRole('heading', { name: /inbox/i })).toBeVisible();
  });

  test('[AUTH-6][NFR-5] switch to Spanish without reload; choice persists', async ({ page }) => {
    await signUp(page);
    await go(page, 'settings');
    await page.getByTestId('language').selectOption('es');
    await expect(page.getByRole('heading', { name: 'Ajustes' })).toBeVisible();
    await settle(page);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Ajustes' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  });

  test('[AUTH-7] forgot-password note explains manual recovery', async ({ page }) => {
    await page.goto('./');
    await expect(page.getByText(/no email recovery/i)).toBeVisible();
  });
});

test.describe('Capture', () => {
  test('[CAP-1][CAP-4] quick capture keeps input open; inbox is newest first', async ({ page }) => {
    await signUp(page);
    await captureIdeas(page, ['first idea', 'second idea', 'third idea']);
    await expect(page.getByTestId('quick-add').getByRole('textbox')).toBeFocused();
    await expect(page.getByTestId('item-card')).toHaveText([/third idea/, /second idea/, /first idea/]);
  });

  test('[CAP-1] N key opens capture on desktop', async ({ page, isMobile }) => {
    test.skip(isMobile, 'keyboard shortcut is a desktop affordance');
    await signUp(page);
    await page.locator('body').press('n');
    await expect(page.getByTestId('quick-add').getByRole('textbox')).toBeFocused();
  });

  test('[CAP-6] captured idea is visible within 300 ms', async ({ page }) => {
    await signUp(page);
    await captureIdeas(page, ['warmup']);
    const input = page.getByTestId('quick-add').getByRole('textbox');
    await input.fill('timed idea');
    const ms = await page.evaluate(async () => {
      const el = document.querySelector<HTMLInputElement>('[data-testid=quick-add] input')!;
      const t0 = performance.now();
      el.form!.requestSubmit();
      while (![...document.querySelectorAll('[data-testid=item-card]')].some((c) => c.textContent?.includes('timed idea'))) {
        await new Promise((r) => requestAnimationFrame(r));
      }
      return performance.now() - t0;
    });
    expect(ms).toBeLessThanOrEqual(300);
  });

  test('[CAP-2][CAP-3] note body and checklist persist; card shows progress', async ({ page }) => {
    await signUp(page);
    await captureIdeas(page, ['Trip']);
    await page.getByRole('button', { name: /close capture/i }).click();
    await page.getByTestId('item-card').first().click();
    const panel = page.getByTestId('detail-panel');
    await panel.getByLabel('Notes').fill('line one\nline two');
    const add = panel.getByLabel('Add entry');
    for (const e of ['Passport', 'Tickets', 'Hotel']) {
      await add.fill(e);
      await add.press('Enter');
    }
    await panel.getByRole('checkbox', { name: 'Tickets' }).check();
    await panel.getByRole('button', { name: /remove entry/i }).last().click();
    await page.waitForTimeout(800); // autosave debounce
    await panel.getByRole('button', { name: /^close$/i }).click();
    await expect(page.getByTestId('item-card').first()).toContainText('1/2');

    await settle(page);
    await page.reload();
    await page.getByTestId('item-card').first().click();
    await expect(page.getByTestId('detail-panel').getByLabel('Notes')).toHaveValue('line one\nline two');
    await expect(page.getByTestId('checklist-entry')).toHaveCount(2);
  });

  test('[NFR-6] user content is rendered as text, not HTML', async ({ page }) => {
    await signUp(page);
    await captureIdeas(page, ['<img src=x onerror="window.__xss=1">']);
    await expect(page.getByTestId('item-card').first()).toContainText('<img src=x');
    expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
  });
});

test.describe('UI rules', () => {
  test('[UI-2] color appears only in dots of at most 8px', async ({ page }) => {
    await signUp(page);
    await captureIdeas(page, ['some idea']);
    const offenders = await page.evaluate(() => {
      const sat = (c: string) => {
        const m = c.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/);
        if (!m || (m[4] !== undefined && Number(m[4]) === 0)) return 0;
        const [r, g, b] = [m[1], m[2], m[3]].map((v) => Number(v) / 255) as [number, number, number];
        const max = Math.max(r, g, b), min = Math.min(r, g, b);
        return max === 0 ? 0 : (max - min) / max;
      };
      const bad: string[] = [];
      for (const el of document.querySelectorAll<HTMLElement>('body *')) {
        const cs = getComputedStyle(el);
        if (sat(cs.backgroundColor) > 0.25) {
          const r = el.getBoundingClientRect();
          const isDot = el.classList.contains('dot');
          if (!isDot || r.width > 8 || r.height > 8) bad.push(`${el.tagName}.${el.className} ${cs.backgroundColor}`);
        }
      }
      return bad;
    });
    expect(offenders).toEqual([]);
    await page.screenshot({ path: `tests/e2e/__screenshots__/inbox-${test.info().project.name}.png`, fullPage: true });
  });

  test('[NFR-1] no horizontal scroll at 360px', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await signUp(page);
    await captureIdeas(page, ['a fairly long idea title that should wrap nicely on a small phone screen']);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
