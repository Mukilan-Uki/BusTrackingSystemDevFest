import { expect, test } from '@playwright/test';
import { api, login } from './helpers.js';

test('simulator moves a bus and publishes live updates through the authenticated room', async ({ browser, page, request }) => {
  test.setTimeout(60000);
  const buses = await (await request.get(api + '/buses?q=DEMO-138')).json();
  const bus = buses.data.items[0];
  const tracking = await browser.newPage();
  const frames = [];
  const connections = [];
  await tracking.routeWebSocket('**/socket.io/**', (route) => {
    const upstream = route.connectToServer();
    const observed = [];
    upstream.onMessage((message) => {
      observed.push(String(message));
      route.send(message);
    });
    connections.push({ route, upstream, observed });
  });
  tracking.on('websocket', (socket) => {
    socket.on('framesent', ({ payload }) => frames.push(String(payload)));
    socket.on('framereceived', ({ payload }) => frames.push(String(payload)));
  });
  await tracking.route('https://tile.openstreetmap.org/**', (route) => route.fulfill({ status: 204 }));
  await login(tracking, 'passenger');
  await tracking.goto('/track/' + bus._id);
  await expect(tracking.getByText('Realtime connected', { exact: true })).toBeVisible();
  await expect(tracking.getByRole('region', { name: 'Bus location' })).toBeVisible();
  await expect(tracking.getByText(/heavy rain indicated/i).first()).toBeVisible();
  await login(page, 'admin');
  await page.getByText('Development simulator', { exact: true }).click();
  await page.getByLabel('DEMO-138', { exact: true }).check();
  await page.getByRole('button', { name: 'Start simulation' }).click();
  await expect(page.getByText(/Simulator running/)).toBeVisible();
  await expect(tracking.getByText('Simulated', { exact: true }).first()).toBeVisible();
  await expect.poll(() => frames.some((frame) => frame.includes('bus:location'))).toBe(true);
  await expect.poll(() => frames.some((frame) => frame.includes('bus:eta'))).toBe(true);
  await expect.poll(() => connections.length).toBeGreaterThan(0);
  const beforeReconnect = connections.length;
  const disconnected = connections.at(-1);
  await disconnected.route.close({ code: 1012, reason: 'Isolated reconnect test' });
  await disconnected.upstream.close().catch(() => {});
  await expect.poll(() => connections.slice(beforeReconnect)
    .some(({ observed }) => observed.some((frame) => frame.includes('bus:location')))).toBe(true);
  await expect(tracking.getByText('Realtime connected', { exact: true })).toBeVisible();
  await page.getByRole('combobox', { name: 'Scenario', exact: true }).selectOption('breakdown');
  const breakdown = page.waitForResponse((response) => response.url().endsWith('/simulator/events'));
  await page.getByRole('button', { name: 'Apply scenario' }).click();
  const breakdownResponse = await breakdown;
  expect(breakdownResponse.status()).toBe(200);
  expect((await breakdownResponse.json()).data.vehicles[0].fault).toBe('breakdown');
  await expect.poll(() => frames.some((frame) => frame.includes('bus:status') && frame.includes('"breakdown"'))).toBe(true);
  await expect(tracking.getByText('breakdown', { exact: true }).first()).toBeVisible();
  await page.getByRole('combobox', { name: 'Scenario', exact: true }).selectOption('clear');
  await page.getByRole('button', { name: 'Apply scenario' }).click();
  await expect(tracking.getByText('active', { exact: true }).first()).toBeVisible();
  for (const [scenario, type] of [['gps_loss', 'gps_loss'], ['deviation', 'route_deviation']]) {
    await page.getByRole('combobox', { name: 'Scenario', exact: true }).selectOption(scenario);
    await page.getByRole('button', { name: 'Apply scenario' }).click();
    await expect.poll(() => frames.some((frame) => frame.includes('incident:new') && frame.includes(type))).toBe(true);
    await page.getByRole('combobox', { name: 'Scenario', exact: true }).selectOption('clear');
    await page.getByRole('button', { name: 'Apply scenario' }).click();
    await expect(page.getByText('No fault', { exact: false }).first()).toBeVisible();
  }
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await expect(page.getByText(/Simulator paused/)).toBeVisible();
  await page.getByRole('button', { name: 'Resume', exact: true }).click();
  await expect(page.getByText(/Simulator running/)).toBeVisible();
  await page.getByRole('button', { name: 'Reset simulator', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Reset simulator', exact: true }).click();
  await expect(tracking.getByText('No GPS position has been reported for this bus.')).toBeVisible({ timeout: 20000 });
  await tracking.getByRole('link', { name: 'Buses', exact: true }).click();
  await expect.poll(() => frames.some((frame) => frame.includes('room:leave') && frame.includes(bus._id))).toBe(true);
  await tracking.close();
});
