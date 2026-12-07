import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculateFare, findPaths, verification } from '../src/services/registry.js';
import { localDay, localInstant } from '../src/utils/time.js';

const first = { _id: 'first', stops: [
  { stopId: 'A', fareStageFromStart: 0 }, { stopId: 'B', fareStageFromStart: 2 }
], operator: 'Example operator', serviceType: 'private' };
const second = { _id: 'second', stops: [{ stopId: 'B' }, { stopId: 'C' }] };

test('journey graph respects stop order, transfers, and via', () => {
  assert.deepEqual(findPaths([first, second], ['A'], ['C'], ['B'])[0].map(({ routeId }) => routeId), ['first', 'second']);
  assert.equal(findPaths([first, second], ['C'], ['A']).length, 0);
  assert.equal(findPaths([first, second], ['A'], ['C'], ['D']).length, 0);
});

test('fare calculation uses the operator table and labels examples', () => {
  const exampleTable = { serviceType: 'private', operator: 'Example operator', currency: 'LKR',
    stages: [{ stage: 2, fareLkr: 100 }], sourceLabel: 'Prototype', isOfficial: false, isExample: true };
  assert.deepEqual(calculateFare(first, 'A', 'B', [exampleTable]), {
    stage: 2, fareLkr: 100, currency: 'LKR', sourceLabel: 'Prototype', isOfficial: false, isExample: true
  });
  assert.throws(() => calculateFare(first, 'B', 'A', [exampleTable]), { status: 400 });
});

test('verification distinguishes simulated, stale and co-pilot telemetry', () => {
  const now = new Date('2026-01-01T00:00:00Z');
  const bus = { locationRecordedAt: now, locationSource: 'driver' };
  assert.equal(verification(bus, now).verificationStatus, 'live_gps_verified');
  assert.equal(verification({ ...bus, isSimulation: true }, now).verificationStatus, 'unknown');
  assert.equal(verification({ ...bus, locationSource: 'passenger_copilot' }, now).verificationStatus, 'crowd_pinged');
  assert.equal(verification(bus, new Date(+now + 61000)).freshness.state, 'stale');
});

test('Colombo local day boundary uses the documented UTC offset', () => {
  assert.equal(localDay(new Date('2026-01-01T18:30:00Z')), '2026-01-02');
  assert.equal(localInstant('2026-01-02', '18:30').toISOString(), '2026-01-02T13:00:00.000Z');
});
