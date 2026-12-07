import { expect, test, vi } from 'vitest';
import { AxiosError } from 'axios';
import { client, configureSession } from '../src/api/http.js';
import { imageError } from '../src/api/ai.js';
import { haltCode } from '../src/pages/public/HaltCheckIn.jsx';
import { makePing } from '../src/hooks/useTelemetry.js';

test('uses the data envelope and session-aware bearer header', async () => {
  configureSession('fixture-session');
  const adapter = vi.fn(async (config) => ({ data: { success: true, data: { items: [] } }, config }));
  try {
    await expect(client.get('/alerts', { adapter })).resolves.toEqual({ items: [] });
    expect(adapter.mock.calls[0][0].headers.get('Authorization')).toBe('Bearer fixture-session');
    await client.get('/stops', { adapter, anonymous: true });
    expect(adapter.mock.calls[1][0].headers.get('Authorization')).toBeUndefined();
  } finally { configureSession(null); }
});

test('preserves rate-limit and validation error details', async () => {
  const adapter = async (config) => {
    throw new AxiosError('HTTP error', undefined, config, undefined, {
      data: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many requests', details: ['wait'] } },
      headers: { 'retry-after': '20' }, status: 429
    });
  };
  await expect(client.get('/alerts', { adapter })).rejects.toMatchObject({
    status: 429, code: 'RATE_LIMITED', details: ['wait'], retryAfter: 20
  });
});

test('accepts only valid still-image input and halt QR destinations', () => {
  const id = 'a'.repeat(24);
  expect(imageError({ size: 1, type: 'image/png' })).toBeNull();
  expect(imageError({ size: 1, type: 'video/mp4' })).toMatch(/still image/);
  expect(imageError({ size: 6 * 1024 * 1024, type: 'image/png' })).toMatch(/5 MiB/);
  expect(haltCode('/halt/' + id, 'https://busmind.test')).toBe(id);
  expect(haltCode('https://elsewhere.test/halt/' + id, 'https://busmind.test')).toBeNull();
});

test('telemetry keeps observation time, consent, and GeoJSON order', () => {
  const position = { timestamp: Date.UTC(2026, 0, 1), coords: { longitude: 79.9, latitude: 6.8, speed: 10, heading: 12 } };
  const ping = makePing(position);
  expect(ping).toMatchObject({ recordedAt: '2026-01-01T00:00:00.000Z', consent: true,
    location: { type: 'Point', coordinates: [79.9, 6.8] }, speedKmh: 36, heading: 12 });
  expect(ping.pingId).toHaveLength(36);
});
