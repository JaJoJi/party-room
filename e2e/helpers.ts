import { expect, type Browser, type Page } from '@playwright/test';

export const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
export const SHOTS = process.env.SHOTS_DIR;

export async function shot(page: Page, name: string) {
  if (SHOTS) await page.waitForTimeout(1500);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
}

export async function createRoom(browser: Browser, name = 'Host') {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const host = await ctx.newPage();
  await host.goto('/');
  await host.getByPlaceholder('e.g. Alex').fill(name);
  await host.getByRole('button', { name: /Create a room/ }).click();
  await host.waitForURL(/\/host\/[A-Z]{4}$/);
  const code = host.url().split('/').pop()!;
  await expect(host.getByText('Scan to join')).toBeVisible();
  return { host, code };
}

export async function joinPlayer(browser: Browser, code: string, name: string) {
  const ctx = await browser.newContext(PHONE);
  const page = await ctx.newPage();
  await page.goto(`/join/${code}`);
  await expect(page.getByText('✓ Room found')).toBeVisible();
  await page.getByPlaceholder('e.g. Sam').fill(name);
  await page.getByRole('button', { name: /Let’s go/ }).click();
  await page.waitForURL(new RegExp(`/play/${code}$`));
  await expect(page.getByText('You’re in! 🎉')).toBeVisible();
  return page;
}

export async function openScreen(browser: Browser, code: string) {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(`/screen/${code}`);
  await expect(page.getByText('Scan to join')).toBeVisible();
  return page;
}

export async function noHorizontalScroll(page: Page) {
  const ok = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  expect(ok, `horizontal scroll on ${page.url()}`).toBe(true);
}

export async function selectGame(host: Page, name: string) {
  await host.getByRole('radio', { name: new RegExp(name) }).click();
  await expect(host.getByRole('heading', { name: new RegExp(`${name}: settings`) })).toBeVisible();
}

/** 1x1 PNG */
export const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64');
