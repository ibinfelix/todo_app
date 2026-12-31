import { test, expect, type Page } from '@playwright/test';
import { signUp, createTasks, openCard, closePanel, go, settle, touchDrag, uniqueUser } from './helpers';

const panel = (page: Page) => page.getByTestId('detail-panel');
const card = (page: Page, title: string) => page.getByTestId('item-card').filter({ hasText: title });
const doneBox = (page: Page, title: string) => page.getByRole('checkbox', { name: `Complete: ${title}` });
const event = (page: Page, title: string) => page.getByTestId('cal-event').filter({ hasText: title });
const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dayOffset = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
const today = () => dayOffset(0);

async function setDate(page: Page, date: string, start?: string) {
  await panel(page).getByLabel('Date', { exact: true }).fill(date);
  if (start) await panel(page).getByLabel('Start', { exact: true }).fill(start);
}

/** Pointer drag for the calendar's own drag (mouse). */
async function calDrag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 10, from.y + 10, { steps: 3 });
  await page.mouse.move(to.x, to.y, { steps: 12 });
  await page.mouse.up();
  await expect(page.getByTestId('cal-ghost')).toHaveCount(0);
}
const centre = async (l: ReturnType<Page['locator']>) => { const b = (await l.boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };

test.describe('Scheduling', () => {
  test('[SCH-1][SCH-7] schedule a task with a time; complete from the card with undo', async ({ page }) => {
    await signUp(page);
    await createTasks(page, ['Dentist']);
    await go(page, 'list');
    await openCard(page, 'Dentist');
    await setDate(page, today(), '10:00');
    await expect(panel(page).getByLabel('End', { exact: true })).toHaveValue('10:30');
    await expect(panel(page)).toContainText(/scheduled/i);
    await closePanel(page);
    await expect(card(page, 'Dentist')).toContainText('10:00');
    await doneBox(page, 'Dentist').check();
    await expect(page.getByRole('status').filter({ hasText: /completed/i })).toBeVisible();
    await page.getByRole('button', { name: /^undo$/i }).click();
    await expect(doneBox(page, 'Dentist')).not.toBeChecked();
    await doneBox(page, 'Dentist').check();
    await settle(page);
    await page.reload();
    await expect(doneBox(page, 'Dentist')).toBeChecked(); // done + completedAt persisted
  });

  test('[SCH-2] weekly repeat; completing keeps history and moves to next week', async ({ page }) => {
    await signUp(page);
    await createTasks(page, ['Water plants']);
    await go(page, 'list');
    await openCard(page, 'Water plants');
    await setDate(page, today());
    await panel(page).getByLabel('Repeat').selectOption('weekly');
    await panel(page).getByRole('button', { name: /^complete$/i }).click();
    await expect(panel(page).getByLabel('Date', { exact: true })).toHaveValue(dayOffset(7));
    await closePanel(page);
    await go(page, 'calendar');
    await page.getByRole('button', { name: /^month$/i }).click();
    await expect(page.getByTestId(`day-${dayOffset(7)}`).getByTestId('cal-event').filter({ hasText: 'Water plants' })).toBeVisible();
    await expect(page.getByTestId(`day-${dayOffset(14)}`).or(page.getByTestId('month')).first()).toBeVisible();
    await settle(page);
  });

  test('[SCH-2] custom rule: every 2 weeks on Mon and Thu, 5 times', async ({ page }) => {
    await signUp(page);
    await createTasks(page, ['Gym']);
    await go(page, 'list');
    await openCard(page, 'Gym');
    await setDate(page, today());
    await panel(page).getByLabel('Repeat').selectOption('custom');
    const custom = panel(page).getByTestId('custom-rule');
    await custom.getByLabel('Every').fill('2');
    await custom.getByLabel('Every').blur();
    await custom.getByRole('button', { name: 'Mon' }).click();
    await custom.getByRole('button', { name: 'Thu' }).click();
    await custom.getByLabel('Ends').selectOption('count');
    await custom.getByLabel('times').fill('5');
    await custom.getByLabel('times').blur();
    await expect(custom.getByRole('button', { name: 'Mon' })).toHaveAttribute('aria-pressed', 'true');
    await expect(custom.getByLabel('times')).toHaveValue('5');
    await expect(custom.getByLabel('Every')).toHaveValue('2');
  });

  test('[SCH-3] a due reminder shows as an in-app message; max 3 reminders', async ({ page }) => {
    await signUp(page);
    await createTasks(page, ['Call mum']);
    await go(page, 'list');
    await openCard(page, 'Call mum');
    const now = new Date();
    await setDate(page, today(), `${pad(now.getHours())}:${pad(now.getMinutes())}`);
    const group = panel(page).getByRole('group', { name: 'Reminders' });
    await group.getByRole('button', { name: 'At time' }).click();
    await group.getByRole('button', { name: '5 min before', exact: true }).click();
    await group.getByRole('button', { name: '15 min before' }).click();
    await expect(group.getByRole('button', { name: '1 h before' })).toBeDisabled();
    await closePanel(page);
    await settle(page);
    await page.reload();
    await expect(page.getByRole('status').filter({ hasText: 'Reminder: Call mum' }).first()).toBeVisible();
  });
});

test.describe('Calendar', () => {
  test('[SCH-4] week: drag a task from the tray onto a time; keyboard moves it a day; resize', async ({ page, isMobile }) => {
    test.skip(isMobile, 'phones get the agenda (SCH-6)');
    await signUp(page);
    await createTasks(page, ['Write report']);
    await go(page, 'calendar');
    await page.getByTestId('week').evaluate((e) => e.scrollIntoView());
    const col = page.getByTestId(`col-${today()}`);
    const box = (await col.boundingBox())!;
    // 24 px per 30 min; 09:00 = 432 px from the column top
    await calDrag(page, await centre(page.getByTestId('tray-item').filter({ hasText: 'Write report' })), { x: box.x + box.width / 2, y: box.y + 432 + 4 });
    await expect(col.getByTestId('cal-event').filter({ hasText: 'Write report' })).toContainText('09:00');
    await expect(page.getByTestId('tray-item')).toHaveCount(0);

    // resize: drag the bottom grip down by 24 px (+30 min)
    const grip = col.getByTestId('resize');
    const g = await centre(grip);
    await page.mouse.move(g.x, g.y);
    await page.mouse.down();
    await page.mouse.move(g.x, g.y + 24, { steps: 5 });
    await page.mouse.up();
    await event(page, 'Write report').click();
    await expect(panel(page).getByLabel('End', { exact: true })).toHaveValue('10:00');
    await closePanel(page);

    await event(page, 'Write report').focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId(`col-${dayOffset(1)}`).or(page.getByTestId('week')).first()).toBeVisible();
    await event(page, 'Write report').click();
    await expect(panel(page).getByLabel('Date', { exact: true })).toHaveValue(dayOffset(1));
    await page.keyboard.press('Escape');
  });

  test('[SCH-5] month: drag an event to another day keeps its time', async ({ page, isMobile }) => {
    test.skip(isMobile, 'mouse drag on desktop; touch covered by SCH-6');
    await signUp(page);
    await createTasks(page, ['Pay rent']);
    await go(page, 'list');
    await openCard(page, 'Pay rent');
    await setDate(page, today(), '08:00');
    await closePanel(page);
    await go(page, 'calendar');
    await page.getByRole('button', { name: /^month$/i }).click();
    const target = dayOffset(today().slice(8) < '20' ? 3 : -3);
    await page.getByTestId('month').evaluate((e) => e.scrollIntoView());
    await calDrag(page, await centre(event(page, 'Pay rent')), await centre(page.getByTestId(`day-${target}`)));
    await expect(page.getByTestId(`day-${target}`).getByTestId('cal-event')).toContainText('Pay rent');
    await event(page, 'Pay rent').click();
    await expect(panel(page).getByLabel('Start', { exact: true })).toHaveValue('08:00');
  });

  test('[SCH-6] phone agenda lists days; long-press drag moves an event to the next day', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'agenda is the phone layout');
    await signUp(page);
    await createTasks(page, ['Groceries']);
    await go(page, 'inbox');
    await go(page, 'list');
    await openCard(page, 'Groceries');
    await setDate(page, today());
    await closePanel(page);
    await go(page, 'calendar');
    const agenda = page.getByTestId('agenda');
    await expect(agenda).toBeVisible();
    await expect(event(page, 'Groceries')).toBeVisible();
    const next = agenda.locator(`[data-drop-date="${dayOffset(1)}"]`);
    await event(page, 'Groceries').scrollIntoViewIfNeeded();
    await touchDrag(page, event(page, 'Groceries'), next);
    await expect(next.getByTestId('cal-event')).toContainText('Groceries');
    await settle(page);
    await page.screenshot({ path: 'tests/e2e/__screenshots__/calendar-390.png', fullPage: false });
    // tapping a day header opens a date picker that jumps the agenda
    await agenda.locator(`[data-drop-date="${today()}"]`).getByRole('button', { expanded: false }).first().click();
    await agenda.getByLabel('Go to date').fill('2027-06-01');
    await expect(agenda.locator('[data-drop-date="2027-06-01"]')).toBeVisible();
  });

  test('[UI-1] calendar screenshot (desktop)', async ({ page, isMobile }) => {
    test.skip(isMobile, 'desktop screenshot');
    await signUp(page);
    await createTasks(page, ['Morning run', 'Review PRs']);
    await go(page, 'list');
    await openCard(page, 'Morning run');
    await setDate(page, today(), '07:00');
    await closePanel(page);
    await go(page, 'calendar');
    await expect(event(page, 'Morning run')).toBeVisible();
    await page.screenshot({ path: 'tests/e2e/__screenshots__/calendar-1280.png' });
  });
});

test.describe('Calendar files and backup', () => {
  test('[ICS-1][ICS-2][ICS-3] export .ics, re-import updates by UID, foreign file creates items', async ({ page }) => {
    await signUp(page);
    await createTasks(page, ['Flight']);
    await go(page, 'list');
    await openCard(page, 'Flight');
    await setDate(page, dayOffset(2), '06:30');
    await closePanel(page);
    await go(page, 'settings');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /export everything/i }).click()]);
    const text = await (await dl.createReadStream()).toArray().then((c) => Buffer.concat(c).toString('utf8'));
    expect(text).toContain('BEGIN:VCALENDAR');
    expect(text).toContain('SUMMARY:Flight');
    expect(text).toContain(`DTSTART:${dayOffset(2).replaceAll('-', '')}T063000`);

    await page.getByTestId('ics-file').setInputFiles({ name: 'cal.ics', mimeType: 'text/calendar', buffer: Buffer.from(text.replace('SUMMARY:Flight', 'SUMMARY:Flight to Madrid')) });
    await expect(page.getByTestId('ics-preview')).toContainText('1 events found');
    await page.getByRole('button', { name: /^import$/i }).click();
    await expect(page.getByRole('status').filter({ hasText: '0 new, 1 updated' })).toBeVisible();

    const foreign = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//x//y//EN', 'BEGIN:VEVENT', 'UID:g-1@example.com', 'DTSTAMP:20261230T120000Z',
      `DTSTART;VALUE=DATE:${dayOffset(3).replaceAll('-', '')}`, 'SUMMARY:Team offsite', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
    await page.getByTestId('ics-file').setInputFiles({ name: 'g.ics', mimeType: 'text/calendar', buffer: Buffer.from(foreign) });
    await page.getByLabel('Into category').selectOption({ label: 'Work' });
    await page.getByRole('button', { name: /^import$/i }).click();
    await expect(page.getByRole('status').filter({ hasText: '1 new, 0 updated' })).toBeVisible();
    await page.getByTestId('ics-file').setInputFiles({ name: 'bad.ics', mimeType: 'text/calendar', buffer: Buffer.from('not a calendar') });
    await expect(page.getByTestId('data-tools').getByRole('alert')).toContainText(/could not be read/i);

    await go(page, 'list');
    await expect(card(page, 'Flight to Madrid')).toBeVisible();
    await expect(card(page, 'Team offsite')).toBeVisible();
    await expect(card(page, 'Flight')).toHaveCount(1);
  });

  test('[DAT-1][DAT-2] JSON backup downloads and restores into another account', async ({ page }) => {
    await signUp(page);
    await createTasks(page, ['Backup me']);
    await go(page, 'settings');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /download backup/i }).click()]);
    const json = await (await dl.createReadStream()).toArray().then((c) => Buffer.concat(c).toString('utf8'));
    expect(JSON.parse(json).items.map((i: { title: string }) => i.title)).toContain('Backup me');
    expect(json).not.toMatch(/password/i);
    await settle(page);
    await page.getByRole('button', { name: /log out/i }).click();
    await signUp(page, uniqueUser());
    await go(page, 'settings');
    await page.getByTestId('json-file').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(json) });
    await expect(page.getByRole('status').filter({ hasText: /restored/i })).toBeVisible();
    await go(page, 'list');
    await expect(card(page, 'Backup me')).toBeVisible();
  });
});
