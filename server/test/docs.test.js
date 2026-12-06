import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { once } from 'node:events';
import { test } from 'node:test';
import { parse } from 'yaml';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config/env.js';
import { events } from '../src/models/index.js';

const config = { origins: ['http://localhost:5173'], jwtExpiresIn: '1h' };
const doc = (name) => readFile(new URL(`../docs/${name}`, import.meta.url), 'utf8');
const routeKey = (method, path) => `${method.toUpperCase()} ${path.replace(/:(\w+)/g, '{$1}')}`;

test('REST registrations, OpenAPI operations, and Postman requests match', async () => {
  const [spec, collection, reference, environment] = await Promise.all([
    doc('openapi.yaml').then(parse),
    doc('BusMind-SL.postman_collection.json').then(JSON.parse),
    doc('API_REFERENCE.md'),
    doc('BusMind-SL.postman_environment.json').then(JSON.parse)
  ]);
  const { app } = createApp(config);
  const routeEntries = (layers, prefix = '') => layers.flatMap((layer) => {
    if (layer.route) {
      return Object.keys(layer.route.methods).map((method) => routeKey(method, prefix + layer.route.path));
    }
    return layer.handle.stack ? routeEntries(layer.handle.stack, '/api/v1') : [];
  });
  const actual = routeEntries(app._router.stack).sort();
  const operations = Object.entries(spec.paths).flatMap(([path, item]) =>
    Object.keys(item).map((method) => routeKey(method, path))).sort();
  const examples = collection.item.flatMap((folder) => folder.item.map((item) => item.name)).sort();
  const sections = [...reference.matchAll(/^### `(\w+ \/[^\x60]+)`$/gm)].map((match) => match[1]).sort();
  assert.match(spec.openapi, /^3\.1\./);
  assert.equal(actual.length, 80);
  assert.deepEqual(operations, actual);
  assert.deepEqual(examples, actual);
  assert.deepEqual(sections, actual);
  assert.equal(collection.info.schema, 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json');
  for (const variable of environment.values) {
    if (variable.key === 'password' || variable.key.endsWith('Token')) assert.equal(variable.value, '');
  }
});

test('Socket reference covers every application event with a versioned example', async () => {
  const reference = await doc('SOCKET_REFERENCE.md');
  const headings = [...reference.matchAll(/^### `([^\x60]+)`$/gm)].map((match) => match[1]);
  assert.deepEqual(headings.sort(), [...events].sort());
  for (const event of events) {
    const section = reference.split(`### \`${event}\``)[1].split('\n### ')[0];
    const raw = section.match(/\x60{3}json\n([\s\S]*?)\n\x60{3}/)?.[1];
    const payload = JSON.parse(raw);
    assert.equal(payload.schemaVersion, 1);
    assert.match(payload.eventId, /^[\da-f-]{36}$/);
    assert.ok(Number.isFinite(Date.parse(payload.occurredAt)));
  }
});

test('Swagger is hosted locally with existing security headers and production opt-in', async (t) => {
  const env = {
    MONGODB_URI: 'mongodb://127.0.0.1/example',
    JWT_SECRET: 'documentation-test-secret-not-for-deployment'
  };
  assert.equal(loadConfig({ ...env, NODE_ENV: 'development' }).swaggerEnabled, true);
  assert.equal(loadConfig({ ...env, NODE_ENV: 'development', SWAGGER_UI_ENABLED: 'false' }).swaggerEnabled, false);
  assert.equal(loadConfig({ ...env, NODE_ENV: 'production' }).swaggerEnabled, false);
  assert.equal(loadConfig({ ...env, NODE_ENV: 'production', SWAGGER_UI_ENABLED: 'true' }).swaggerEnabled, true);

  async function listen(options) {
    const { app } = createApp({ ...config, ...options });
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => new Promise((resolve) => server.close(resolve)));
    return `http://127.0.0.1:${server.address().port}`;
  }

  const development = await listen({});
  const ui = await fetch(`${development}/api-docs`);
  assert.equal(ui.status, 200);
  assert.match(ui.headers.get('content-security-policy'), /script-src 'self'/);
  assert.match(await ui.text(), /src="\/api-docs\/ui\/swagger-init\.js"/);
  const raw = await fetch(`${development}/api-docs/openapi.yaml`);
  assert.match(raw.headers.get('content-type'), /^application\/yaml/);
  assert.equal(parse(await raw.text()).info.title, 'BusMind SL API');
  const bundle = await fetch(`${development}/api-docs/assets/swagger-ui-bundle.js`);
  assert.equal(bundle.status, 200);
  await bundle.arrayBuffer();
  const auth = await fetch(`${development}/api/v1/auth/me`);
  assert.equal(auth.status, 401);

  for (let attempt = 1; attempt <= 6; attempt++) {
    const upload = await fetch(`${development}/api/v1/ai/identify-bus-image`, { method: 'POST' });
    assert.equal(upload.status, attempt < 6 ? 400 : 429);
    if (attempt === 6) {
      assert.match(upload.headers.get('retry-after'), /^\d+$/);
      assert.equal((await upload.json()).error.code, 'RATE_LIMITED');
    } else {
      await upload.json();
    }
  }

  const production = await listen({ production: true });
  for (const path of ['/api-docs', '/api-docs/openapi.yaml', '/api-docs/assets/swagger-ui.css']) {
    const response = await fetch(production + path);
    assert.equal(response.status, 404);
    await response.json();
  }
});
