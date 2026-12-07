import { expect, test } from '@playwright/test';

test('mobile passenger searches a direct route and a transfer journey', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/journeys');
  await page.getByLabel('Origin name or alias').fill('Pettah');
  await page.getByLabel('Destination name or alias').fill('Maharagama');
  await page.getByRole('button', { name: 'Search', exact: true }).last().click();
  await expect(page.getByRole('heading', { name: 'Direct journey' }).first()).toBeVisible();
  await expect(page.getByText('Example fare table', { exact: false }).first()).toBeVisible();
  await page.getByLabel('Destination name or alias').fill('Kottawa');
  await page.getByRole('button', { name: 'Search', exact: true }).last().click();
  await expect(page.getByRole('heading', { name: '1 transfer(s)', exact: true }).first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  expect(errors).toEqual([]);
});
