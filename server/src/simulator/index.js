import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';

dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)) });
const [action = 'status', ...args] = process.argv.slice(2);
const base = process.env.SIMULATOR_API_URL || `http://127.0.0.1:${process.env.PORT ?? 5000}/api/v1`;

async function call(path, method, token, body) {
  const response = await fetch(`${base.replace(/\/$/, '')}${path}`, {
    method, headers: { ...(token && { Authorization: `Bearer ${token}` }),
      ...(body && { 'Content-Type': 'application/json' }) },
    body: body && JSON.stringify(body), signal: AbortSignal.timeout(15000)
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error?.message ?? `HTTP ${response.status}`);
  return payload.data;
}

try {
  if (!['status', 'start', 'pause', 'resume', 'reset', 'events'].includes(action)) throw new Error('Unsupported simulator command');
  let token = process.env.SIMULATOR_ACCESS_TOKEN;
  if (!token) {
    if (!process.env.SEED_ADMIN_PASSWORD) throw new Error('Set SIMULATOR_ACCESS_TOKEN or SEED_ADMIN_PASSWORD');
    const url = new URL(base);
    if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) throw new Error('Use an access token for a remote demo server');
    ({ accessToken: token } = await call('/auth/login', 'POST', null,
      { email: 'admin@busmind.test', password: process.env.SEED_ADMIN_PASSWORD }));
  }
  const body = action === 'start' && args.length ? { busIds: args } :
    action === 'events' ? { busId: args[0], type: args[1] } : {};
  console.log(JSON.stringify(await call(`/simulator/${action}`, action === 'status' ? 'GET' : 'POST',
    token, action === 'status' ? null : body), null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
