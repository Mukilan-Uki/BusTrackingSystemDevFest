import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { api, credentials, login } from './helpers.js';

const sharp = createRequire(new URL('../../../server/package.json', import.meta.url))('sharp');

test('registers, reloads a passenger session, reports an incident and checks in at a halt', async ({ page, request }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/register');
  await page.getByLabel('Name', { exact: true }).fill('Browser passenger');
  await page.getByLabel('Email', { exact: true }).fill(randomUUID() + '@fixture.test');
  await page.getByLabel('Password', { exact: true }).fill(credentials('passenger').password);
  await page.getByRole('button', { name: 'Register' }).click();
  await expect(page).toHaveURL(/\/passenger$/);
  await page.reload();
  await expect(page.getByText('Browser passenger', { exact: true })).toBeVisible();
  await page.goto('/profile');
  await page.getByLabel('Name', { exact: true }).fill('Updated passenger');
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect(page.getByText('Profile saved.')).toBeVisible();
  await page.goto('/passenger/report');
  await page.getByLabel('Description', { exact: true }).fill('A bus is running late.');
  await page.getByRole('button', { name: 'Suggest classification' }).click();
  await page.getByRole('button', { name: 'Use suggested type and severity' }).click();
  await expect(page.getByRole('combobox', { name: 'Type', exact: true })).toHaveValue('delay');
  await page.getByRole('button', { name: 'Translate draft' }).click();
  await expect(page.getByText('සේවාව ප්‍රමාදයි.')).toBeVisible();
  await page.getByRole('button', { name: 'Submit incident' }).click();
  await expect(page.getByText('Report submitted.')).toBeVisible();
  const result = await (await request.get(api + '/stops?q=Pettah')).json();
  await page.goto('/halt/' + result.data.items[0]._id);
  await page.getByRole('button', { name: 'Check in at this halt' }).click();
  await expect(page.getByText(/Check-in expires/)).toBeVisible();
  await page.getByLabel('Count me for shared rescue options').check();
  await page.getByRole('button', { name: 'Opt in to rescue' }).click();
  await expect(page.getByText(/Rescue opt-in active/)).toBeVisible();
  await page.getByRole('link', { name: 'Check last-bus warnings for this halt' }).click();
  await expect(page.getByText(/Warning raised/).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('subscribes to a real bus and removes its alert subscription', async ({ page }) => {
  await login(page, 'passenger');
  await page.goto('/passenger/alerts');
  await page.getByLabel('Target type').selectOption('buses');
  await page.getByLabel('Alert target search').fill('DEMO-138');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.getByLabel('Alert target', { exact: true }).selectOption({ label: 'DEMO-138 · DEMO-WP-138' });
  await page.getByLabel('Bus status', { exact: true }).check();
  await page.getByRole('button', { name: 'Subscribe', exact: true }).click();
  await expect(page.getByText('Subscription created.')).toBeVisible();
  await page.getByRole('button', { name: 'Unsubscribe', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Unsubscribe', exact: true }).click();
  await expect(page.getByText('Subscription removed.')).toBeVisible();
});

test('uploads a real still image through the backend and displays assistant sources', async ({ page }) => {
  await page.goto('/bus-image-search');
  const buffer = await sharp({ create: { width: 80, height: 80, channels: 3, background: '#15362d' } }).png().toBuffer();
  await page.getByLabel(/JPEG, PNG, or WebP/).setInputFiles({ name: 'fixture.png', mimeType: 'image/png', buffer });
  await page.getByRole('button', { name: 'Identify bus' }).click();
  await expect(page.getByRole('link', { name: 'DEMO-138' })).toBeVisible();
  await page.goto('/assistant');
  await page.getByLabel('Transport question').fill('Tell me about Route 138.');
  await page.getByRole('button', { name: 'Ask assistant' }).click();
  await expect(page.getByText('Fixture provider response for Route 138.')).toBeVisible();
});
