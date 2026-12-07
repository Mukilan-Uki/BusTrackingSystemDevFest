import { randomBytes } from 'node:crypto';
import { defineConfig } from '@playwright/test';

process.env.BUSMIND_FIXTURE_PASSWORD ??= randomBytes(24).toString('hex');

export default defineConfig({
  testDir: './test/browser',
  fullyParallel: false,
  workers: 1,
  use: { baseURL: 'http://localhost:5173', trace: 'off' },
  outputDir: '/tmp/busmind-browser-results',
  webServer: [
    { command: 'node test/fixture.mjs', url: 'http://127.0.0.1:5500/health', timeout: 90000 },
    { command: 'npm run dev -- --host localhost --strictPort', url: 'http://localhost:5173', timeout: 60000,
      env: { VITE_SOCKET_URL: 'http://127.0.0.1:5500', VITE_API_BASE_URL: 'http://127.0.0.1:5500/api/v1' } }
  ]
});
