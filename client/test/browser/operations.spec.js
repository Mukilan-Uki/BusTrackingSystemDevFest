import { expect, test } from '@playwright/test';
import { login } from './helpers.js';

test('driver and conductor can open assigned vehicles and the conductor can update occupancy', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.context().grantPermissions(['geolocation'], { origin: 'http://localhost:5173' });
  await page.context().setGeolocation({ longitude: 79.8557, latitude: 6.9374 });
  await login(page, 'driver');
  await expect(page.getByRole('heading', { name: 'DEMO-138' })).toBeVisible();
  await page.getByRole('button', { name: 'Start sharing' }).click();
  await expect(page.getByText(/^Location sent\./)).toBeVisible();
  await page.getByRole('button', { name: 'Stop sharing' }).click();
  await expect(page.getByText('Location sharing stopped.')).toBeVisible();
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'Access denied' })).toBeVisible();
  await page.evaluate(() => sessionStorage.clear());
  await login(page, 'conductor');
  await expect(page.getByRole('heading', { name: 'DEMO-138' })).toBeVisible();
  await page.getByLabel('Crowd level').selectOption('moderate');
  await page.getByLabel('Available seats (optional)').fill('12');
  await page.getByRole('button', { name: 'Update occupancy' }).click();
  await expect(page.getByText('Occupancy updated.', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Departures' })).toBeVisible();
});

test('authority sees the fleet and admin creates a multilingual stop', async ({ page }) => {
  await login(page, 'authority');
  await expect(page.getByRole('heading', { name: 'Transport operations' })).toBeVisible();
  await page.getByRole('button', { name: 'Fleet', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Fleet map' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'DEMO-138' })).toBeVisible();
  await page.evaluate(() => sessionStorage.clear());
  await login(page, 'admin');
  await page.getByRole('button', { name: 'Bus stops', exact: true }).click();
  await page.getByRole('button', { name: 'New record' }).click();
  const values = { Province: 'Western', District: 'Colombo', 'English name': 'Browser fixture halt',
    'Sinhala name': 'පරීක්ෂණ නැවතුම', 'Tamil name': 'சோதனை நிறுத்தம்', Longitude: '79.88', Latitude: '6.89' };
  for (const [label, value] of Object.entries(values)) await page.getByLabel(label, { exact: true }).fill(value);
  await page.getByRole('button', { name: 'Create record' }).click();
  await expect(page.getByText('Registry record saved.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit Browser fixture halt' })).toBeVisible();
});
