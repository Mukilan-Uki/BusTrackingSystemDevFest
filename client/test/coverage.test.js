import { readFile } from 'node:fs/promises';
import { expect, test } from 'vitest';
import { events } from '../src/services/realtime.js';

test('coverage tracks every OpenAPI method/path and every application socket event', async () => {
  const [spec, matrix] = await Promise.all([
    readFile(new URL('../../server/docs/openapi.yaml', import.meta.url), 'utf8'),
    readFile(new URL('../docs/API_COVERAGE.md', import.meta.url), 'utf8')
  ]);
  let path;
  const operations = [];
  for (const line of spec.split('\n')) {
    const resource = line.match(/^  (\/.*):$/);
    if (resource) path = resource[1];
    const method = line.match(/^    (get|post|patch|delete|put):$/);
    if (method) operations.push(method[1].toUpperCase() + ' ' + path);
  }
  const rows = [...matrix.matchAll(/^\| (GET|POST|PATCH|DELETE|PUT) \| `([^`]+)`/gm)];
  expect(rows.map(([, method, route]) => method + ' ' + route).sort()).toEqual(operations.sort());
  for (const event of [...events, 'room:join', 'room:leave']) expect(matrix).toContain('| `' + event + '` |');
});
