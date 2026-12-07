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

test('opens route details and calculates a fare using registry stop IDs', async ({ page }) => {
  await page.route('https://tile.openstreetmap.org/**', (route) => route.fulfill({ status: 204 }));
  await page.goto('/routes?q=138');
  await page.getByRole('link', { name: /138.*Pettah/ }).first().click();
  await expect(page.getByRole('heading', { name: 'Route 138', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Route map' })).toBeVisible();
  await page.getByRole('combobox', { name: 'Board at', exact: true }).selectOption({ label: 'Pettah' });
  await page.getByRole('combobox', { name: 'Alight at', exact: true }).selectOption({ label: 'Maharagama' });
  await page.getByRole('button', { name: 'Calculate', exact: true }).click();
  await expect(page.getByText(/Example fare table/)).toBeVisible();
  await page.goto('/buses?nearby=1');
  await page.getByLabel('Nearby stop search').fill('Pettah');
  await page.getByLabel('Nearby stop search').press('Enter');
  await page.getByRole('combobox', { name: 'Nearby stop', exact: true }).selectOption({ label: 'Pettah' });
  await expect(page.getByRole('heading', { name: 'Nearby buses' })).toBeVisible();
  await expect(page.getByText('No buses match these filters.').or(page.getByRole('link', { name: 'DEMO-138' }).first())).toBeVisible();
});
