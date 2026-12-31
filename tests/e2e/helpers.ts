import { expect, type Page } from '@playwright/test';

let counter = 0;
export const uniqueUser = () => `u${Date.now().toString(36)}${(counter++).toString(36)}`;

export async function signUp(page: Page, username = uniqueUser(), password = 'password123') {
  await page.goto('./');
  await page.getByRole('button', { name: /create an account|crea una cuenta/i }).click();
  await page.getByLabel(/username|usuario/i).fill(username);
  await page.getByLabel(/^password|contraseña/i).fill(password);
  await page.getByRole('button', { name: /^create account$|^crear cuenta$/i }).click();
  await expect(page.getByRole('heading', { name: /inbox|bandeja/i })).toBeVisible();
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
