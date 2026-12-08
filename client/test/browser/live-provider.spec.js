import { expect, test } from '@playwright/test';

test('configured Gemini answers a public transport question', async ({ page }) => {
  test.skip(process.env.BUSMIND_LIVE_GEMINI !== 'true', 'Requires explicitly enabled live backend Gemini text verification.');
  test.setTimeout(60000);
  await page.goto('/assistant');
  await page.getByLabel('Transport question').fill('Search the registry for Route 138 and identify the two end points using the returned route name.');
  const result = page.waitForResponse((response) => response.url().endsWith('/api/v1/ai/assistant'));
  await page.getByRole('button', { name: 'Ask assistant' }).click();
  const response = await result;
  expect(response.status()).toBe(200);
  const payload = await response.json();
  expect(payload.data.dataAvailable).toBe(true);
  expect(payload.data.sources.some((source) => source.tool === 'routes')).toBe(true);
  await expect(page.getByText('AI-generated · Review before use')).toBeVisible();
});
