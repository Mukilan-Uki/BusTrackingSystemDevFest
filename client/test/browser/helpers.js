import { expect } from '@playwright/test';

export const api = 'http://127.0.0.1:5500/api/v1';
export const credentials = (role) => ({ email: role + '@busmind.test', password: process.env.BUSMIND_FIXTURE_PASSWORD });

export async function login(page, role) {
  await page.goto('/login');
  const { email, password } = credentials(role);
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(new RegExp('/' + role + '$'));
}
