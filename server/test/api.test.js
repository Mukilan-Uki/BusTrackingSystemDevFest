import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import http from 'node:http';
import net from 'node:net';
import { once } from 'node:events';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import sharp from 'sharp';
import { io } from 'socket.io-client';
import { createApp } from '../src/app.js';
import { attachSockets } from '../src/sockets/index.js';
import { Bus, FareTable, Route, Stop, User, GPSLog, Incident, Schedule, ScheduledTrip, RouteHazard } from '../src/models/index.js';

import { monitorLastBus } from '../src/services/rescue.js';
import { scanWeather } from '../src/services/hazards.js';
import { materializeTrips } from '../src/services/registry.js';

let replica, realtime, base, driver, admin, passenger, route, bus, stop, end;
const config = {
  origins: ['http://localhost:5173'], jwtSecret: randomBytes(32).toString('hex'), jwtExpiresIn: '1h',
  gpsLossSeconds: 60, stoppageMinutes: 10, simulatorEnabled: true, simulatorInterval: 4000,
  lastBusStart: '18:30', lastBusGrace: 15, imageEnabled: true
};
const point = (longitude, latitude = 6.9) => ({ type: 'Point', coordinates: [longitude, latitude] });
const options = { binary: { version: '8.0.16' } };
if (process.platform === 'linux' && process.env.MONGOMS_DISTRO === undefined) process.env.MONGOMS_DISTRO = 'ubuntu-24.04';

before(async () => {
  replica = await MongoMemoryReplSet.create(options);
  await mongoose.connect(replica.getUri());
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  const aiProvider = async ({ contents }) => {
    if (contents[0]?.parts?.[1]?.inlineData) {
      const { data } = contents[0].parts[1].inlineData;
      const metadata = await sharp(Buffer.from(data, 'base64')).metadata();
      assert.equal(metadata.exif, undefined);
      return { text: JSON.stringify({ busNumber: 'DEMO-1', routeNumber: '138' }) };
    }
    if (Array.isArray(contents) && contents.length === 1) {
      const functionCall = { name: 'routes', args: { query: '138' } };
      return { functionCalls: [functionCall], candidates: [{ content: { role: 'model', parts: [{ functionCall }] } }] };
    }
    if (Array.isArray(contents)) return { text: 'Route 138 is in the registry.' };
    throw new Error('internal provider details');
  };
  const { app, auth } = createApp(config, { publish: (...args) => realtime.publish(...args), aiProvider });
  const server = http.createServer(app);
  realtime = attachSockets(server, auth, config);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  [stop, end] = await Stop.create([
    { name: { en: 'Start', si: 'ආරම්භය', ta: 'தொடக்கம்' }, aliases: ['Arambaya'], location: point(79.85), province: 'Western', district: 'Colombo' },
    { name: { en: 'End', si: 'අවසානය', ta: 'முடிவு' }, aliases: ['Mudivu'], location: point(79.88), province: 'Western', district: 'Colombo' }
  ]);
  route = await Route.create({ routeNumber: '138', name: 'Example route', operator: 'Demo', province: 'Western',
    district: 'Colombo', serviceType: 'private', estimatedDurationMinutes: 15, polyline: [[79.85, 6.9], [79.88, 6.9]],
    stops: [
      { stopId: stop._id, sequence: 0, distanceFromStartKm: 0, fareStageFromStart: 0 },
      { stopId: end._id, sequence: 1, distanceFromStartKm: 3, fareStageFromStart: 3 }
    ] });
  const [driverUser, adminUser] = await User.create(['driver', 'admin'].map((role) => ({
    name: role, role, email: `${role}@example.test`, passwordHash: 'fixture'
  })));
  driver = auth.issue(driverUser);
  admin = auth.issue(adminUser);
  bus = await Bus.create({ busNumber: 'DEMO-1', registrationNumber: 'REG-1', operator: 'Demo',
    driverId: driverUser._id, routeId: route._id, capacity: 40, isExample: true, currentStatus: 'active' });
  await FareTable.create({ serviceType: 'private', stages: [{ stage: 3, fareLkr: 75 }],
    effectiveFrom: new Date('2025-01-01T00:00:00Z'), sourceLabel: 'Example', isExample: true });
}, { timeout: 120000 });

after(async () => {
  await realtime?.stop();
  await mongoose.disconnect();
  await replica?.stop();
});

async function request(path, { method = 'GET', body, token, headers } = {}) {
  const response = await fetch(`${base}${path === '/health' ? '' : '/api/v1'}${path}`, {
    method, headers: { ...(token && { Authorization: `Bearer ${token}` }),
      ...(body && !(body instanceof FormData) && { 'Content-Type': 'application/json' }), ...headers },
    body: body instanceof FormData ? body : body && JSON.stringify(body)
  });
  return { ...(await response.json()), status: response.status };
}

test('health, registration, login, sanitized profile, input and CORS', async () => {
  assert.equal((await request('/health')).status, 200);
  const body = { name: 'Demo passenger', email: 'RIDER@example.test', password: 'plain test password' };
  const registration = await request('/auth/register', { method: 'POST', body });
  assert.equal(registration.status, 201, JSON.stringify(registration));
  passenger = registration.data.accessToken;
  assert.equal(registration.data.user.role, 'passenger');
  assert.equal(registration.data.user.email, 'rider@example.test');
  assert.equal(registration.data.user.passwordHash, undefined);
  assert.equal((await request('/auth/register', { method: 'POST', body })).status, 409);
  assert.equal((await request('/auth/login', { method: 'POST', body: { email: body.email, password: 'bad' } })).status, 401);
  assert.equal((await request('/auth/login', { method: 'POST', body: { email: body.email, password: body.password } })).status, 200);
  assert.equal((await request('/auth/me', { token: passenger })).data.role, 'passenger');
  assert.equal((await request('/routes', { headers: { Origin: 'https://untrusted.example' } })).status, 403);
  assert.equal((await request('/routes?limit=101')).status, 400);
});

test('registry, multilingual journeys, fare provenance and nearby endpoints', async () => {
  assert.equal((await request(`/buses/${bus._id}`)).data.driverId, undefined);
  assert.equal((await request('/buses?assigned=true')).status, 401);
  assert.equal((await request('/buses?assigned=true', { token: driver })).data.items[0].gpsSharingAllowed, true);
  const journey = await request('/journeys/search?origin=Arambaya&destination=Mudivu&language=ta');
  assert.equal(journey.data.journeys[0].fareLkr, 75);
  assert.equal(journey.data.journeys[0].legs[0].fare.isOfficial, false);
  assert.equal((await request(`/routes/${route._id}/fare?fromStopId=${end._id}&toStopId=${stop._id}`)).status, 400);
  assert.equal((await request('/stops?lng=79.85&lat=6.9')).data.items.length, 2);
  assert.equal((await request('/buses/nearby?lng=79.85&lat=6.9')).status, 200);
});

test('concurrent GPS retry, monotonic updates, role checks and Socket.IO delivery', { timeout: 15000 }, async (t) => {
  const socket = io(base, { auth: { token: passenger }, reconnection: false, transports: ['websocket'] });
  t.after(() => socket.close());
  await new Promise((resolve, reject) => {
    socket.once('connect', resolve);
    socket.once('connect_error', reject);
  });
  assert.equal((await socket.emitWithAck('room:join', 'user:test')).code, 'INVALID_ROOM');
  assert.equal((await socket.emitWithAck('room:join', `bus:${bus._id}`)).success, true);
  const expected = new Promise((resolve) => socket.once('bus:location', resolve));
  const body = { pingId: 'ping-1', location: point(79.85), recordedAt: new Date(Date.now() - 1500).toISOString(), speedKmh: 25 };
  const submit = (ping, token = driver) => request(`/buses/${bus._id}/location`, { method: 'POST', body: ping, token });
  assert.equal((await submit(body, passenger)).status, 403);
  const results = await Promise.all([submit(body), submit(body)]);
  assert.deepEqual(results.map(({ status }) => status).sort(), [200, 201], JSON.stringify(results));
  assert.equal(await GPSLog.countDocuments({ busId: bus._id }), 1);
  assert.equal((await expected).schemaVersion, 1);
  assert.equal((await submit({ ...body, pingId: 'older' })).status, 409);
  assert.equal((await submit({ ...body, pingId: 'teleport', recordedAt: new Date().toISOString(), location: point(80.5) })).status, 400);
  assert.equal((await request(`/buses/${bus._id}/location`)).data.verificationStatus, 'live_gps_verified');
  assert.equal((await request(`/buses/${bus._id}/eta`)).data.arrivals.length, 2);
  assert.equal((await request(`/stops/${end._id}/arrivals`)).data.arrivals.length, 1);
  assert.equal((await request(`/buses/${bus._id}/occupancy`, { method: 'PATCH', token: driver,
    body: { crowdLevel: 'moderate', availableSeats: 8 } })).data.availableSeats, 8);
});

test('halt check-in retry is aggregate-only, with explicit rescue consent', async () => {
  const submit = (rescueOptIn) => request(`/stops/${stop._id}/check-ins`, { method: 'POST', body: { rescueOptIn } });
  assert.equal((await submit(true)).data.waitingCount, 1);
  assert.equal((await submit(true)).data.waitingCount, 1);
  const cancelled = await submit(false);
  assert.equal(cancelled.data.waitingCount, 0);
  assert.equal(cancelled.data.sessionHash, undefined);
  assert.equal((await request('/rescue/opt-ins', { method: 'POST', token: passenger,
    body: { stopId: String(stop._id), rescueOptIn: false } })).status, 400);
});

test('reports preserve private details and authority review controls status', async () => {
  const created = await request('/incidents', { method: 'POST', token: passenger, body: {
    busId: String(bus._id), type: 'unsafe_driving', description: 'Private reporter text'
  } });
  assert.equal(created.status, 201, JSON.stringify(created));
  const path = `/incidents/${created.data._id}`;
  assert.equal((await request(path)).data.description, undefined);
  assert.equal((await request(path, { token: admin })).data.description, 'Private reporter text');
  const body = { status: 'resolved', resolutionNotes: 'Reviewed with operations', severity: 'medium' };
  assert.equal((await request(`${path}/status`, { method: 'PATCH', token: driver, body })).status, 403);
  assert.equal((await request(`${path}/status`, { method: 'PATCH', token: admin, body })).data.status, 'resolved');
  assert.equal((await request('/hazard-reports', { method: 'POST', token: passenger, body: {
    type: 'flood', location: point(79.85), description: 'Road water reported'
  } })).data.status, 'unverified');
  assert.equal((await request(`/routes/${route._id}/hazards`)).data.items[0].source, 'passenger');
});

test('dated schedules and last-bus risk use Colombo service day, deduplicate, and close after verification', async () => {
  const clock = new Date('2026-01-15T14:00:00Z');
  await Schedule.create({
    departureTime: '18:30', operatingDays: ['thu'], tripOrder: 1,
    routeId: route._id, busId: bus._id, estimatedDurationMinutes: 15, isExample: true
  });
  await materializeTrips(clock);
  const trip = await ScheduledTrip.findOne({ routeId: route._id }).lean();
  assert.equal(trip.scheduledDepartureAt.toISOString(), '2026-01-15T13:00:00.000Z');
  const events = [];
  const publish = (event) => events.push(event);
  await monitorLastBus(config, publish, clock);
  await monitorLastBus(config, publish, clock);
  assert.equal(await Incident.countDocuments({ scheduledTripId: trip._id, type: 'last_bus_risk' }), 1);
  assert.deepEqual(events, ['rescue:risk']);
  const updated = await request(`/trips/${trip._id}/departure`, { method: 'POST', token: admin, body: { departureStatus: 'departed' } });
  assert.equal(updated.status, 200);
  assert.equal((await Incident.findOne({ scheduledTripId: trip._id })).status, 'resolved');
});

test('weather reports heavy-rain model provenance and clears after a newer signal', async () => {
  const now = new Date('2026-01-15T14:00:00Z');
  const capture = [];
  const fake = (time, heavy) => async () => ({ ok: true, json: async () => ({
    current: { time, weather_code: heavy ? 65 : 0, precipitation: heavy ? 4 : 0 }
  }) });
  await scanWeather((event) => capture.push(event), fake('2026-01-15T14:00', true), now);
  assert.ok(await RouteHazard.exists({ routeId: route._id, type: 'heavy_rain', source: 'weather_api', status: 'active' }));
  await scanWeather((event) => capture.push(event), fake('2026-01-15T14:15', false), new Date(+now + 900000));
  assert.ok(!(await RouteHazard.exists({ routeId: route._id, type: 'heavy_rain', status: 'active' })));
  assert.ok(capture.includes('hazard:new') && capture.includes('hazard:cleared'));
});

test('image identification validates decoded upload and leaves GPS intact', async () => {
  const image = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#222222' } })
    .withMetadata({ orientation: 6 }).jpeg().toBuffer();
  const form = (bytes) => {
    const input = new FormData();
    input.append('image', new Blob([bytes], { type: 'image/jpeg' }), 'test.jpg');
    input.append('language', 'en');
    return input;
  };
  const before = await GPSLog.countDocuments();
  const result = await request('/ai/identify-bus-image', { method: 'POST', body: form(image) });
  assert.equal(result.status, 200, JSON.stringify(result));
  assert.equal(result.data.matchStatus, 'matched');
  assert.equal(result.data.candidates[0].busId, String(bus._id));
  assert.equal(result.data.applicationImageRetained, false);
  assert.equal((await request('/ai/identify-bus-image', { method: 'POST', body: form('video') })).status, 400);
  assert.equal((await request('/ai/identify-bus-image', { method: 'POST', body: form(Buffer.alloc(5 * 1024 * 1024 + 1)) })).status, 400);
  assert.equal(await GPSLog.countDocuments(), before);
});

test('assistant uses read-only tool records and provider errors are generic', async () => {
  const answer = await request('/ai/assistant', { method: 'POST', body: { question: 'Where is route 138?' } });
  assert.equal(answer.status, 200, JSON.stringify(answer));
  assert.equal(answer.data.sources[0].result[0].routeNumber, '138');
  const unavailable = await request('/ai/classify-incident', { method: 'POST', token: passenger, body: { description: 'Delay' } });
  assert.equal(unavailable.status, 503);
  assert.ok(!JSON.stringify(unavailable).includes('internal provider details'));
});

test('admin registry validation and dashboard enforce current roles', async () => {
  assert.equal((await request('/dashboard/overview', { token: passenger })).status, 403);
  assert.equal((await request('/dashboard/overview', { token: admin })).status, 200);
  const fields = { serviceType: 'private', stages: [{ stage: 2, fareLkr: 45 }, { stage: 3, fareLkr: 75 }], sourceLabel: 'Fixture fares',
    effectiveFrom: '2026-01-01T00:00:00Z' };
  const submit = (body) => request('/admin/fares', { method: 'POST', token: admin, body });
  assert.equal((await submit({ ...fields, isOfficial: true, isExample: true })).status, 400);
  assert.equal((await submit(fields)).status, 201);
  assert.equal((await request(`/admin/buses/${bus._id}`, { method: 'PATCH', token: admin,
    body: { latestLocation: point(79.85) } })).status, 400);
  assert.equal((await request('/admin/users', { token: admin })).data.items.some((user) => user.passwordHash), false);

  const newSchedule = await request('/admin/schedules', { method: 'POST', token: admin, body: {
    routeId: String(route._id), busId: String(bus._id), departureTime: '12:30',
    operatingDays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], tripOrder: 12,
    estimatedDurationMinutes: 15, isExample: true
  } });
  assert.equal(newSchedule.status, 201, JSON.stringify(newSchedule));
  assert.ok(await ScheduledTrip.exists({ scheduleId: newSchedule.data._id, isActive: true }));
  assert.equal((await request(`/admin/schedules/${newSchedule.data._id}`, {
    method: 'PATCH', token: admin, body: { isActive: false }
  })).status, 200);
  assert.ok(!(await ScheduledTrip.exists({ scheduleId: newSchedule.data._id, isActive: true })));
});

test('feedback escalation remains linked and idempotent', async () => {
  const report = await request('/feedback', { token: passenger, method: 'POST', body: { rating: 2, comment: 'Late dispatch' } });
  assert.equal(report.status, 201);
  const body = { status: 'reviewed', escalate: { type: 'delay', description: 'Dispatch delay under review' } };
  const options = { method: 'PATCH', body, token: admin };
  const path = `/dashboard/feedback/${report.data._id}`;
  const first = await request(path, options);
  assert.equal(first.status, 200, JSON.stringify(first));
  assert.equal((await request(path, options)).data.incidentId, first.data.incidentId);
});

test('simulator handles protected fault scenarios and preserves telemetry provenance', async () => {
  const command = (action, body, token = admin) => request(`/simulator/${action}`, { method: 'POST', body, token });
  assert.equal((await command('start', {}, passenger)).status, 403);
  const started = await command('start', { busIds: [String(bus._id)] });
  assert.equal(started.data?.state, 'running', JSON.stringify(started));
  const location = await request(`/buses/${bus._id}/location`);
  assert.equal(location.data.isSimulation, true);
  assert.equal(location.data.verificationStatus, 'unknown');
  for (const type of ['deviation', 'stoppage', 'gps_loss', 'short_turn', 'breakdown', 'clear']) {
    const result = await command('events', { busId: String(bus._id), type });
    assert.equal(result.status, 200, JSON.stringify(result));
  }
  assert.equal((await command('pause', {})).data.state, 'paused');
  assert.equal((await command('resume', {})).data.state, 'running');
  assert.equal((await command('reset', {})).data.state, 'idle');
  assert.equal((await request(`/buses/${bus._id}/location`)).data.location, null);
  assert.ok(await GPSLog.exists({ busId: bus._id, source: 'simulator', isSimulation: true }));
});

test('rescue serves an active risk and only offers a service reachable from verified departure evidence', async () => {
  const now = new Date();
  const destination = await Stop.create({ name: { en: 'Rescue destination', si: 'ගමනාන්තය', ta: 'இலக்கு' },
    location: point(79.83), province: 'Western', district: 'Colombo' });
  const alternative = await Route.create({ routeNumber: '500', name: 'Verified alternate', operator: 'Demo',
    province: 'Western', district: 'Colombo', serviceType: 'private', estimatedDurationMinutes: 30,
    stops: [end, stop, destination].map((item, sequence) => ({
      stopId: item._id, sequence, distanceFromStartKm: sequence * 3, fareStageFromStart: sequence * 3
    })) });
  const schedule = await Schedule.create({ routeId: alternative._id, departureTime: '18:00', operatingDays: ['thu'],
    tripOrder: 1, estimatedDurationMinutes: 30 });
  const risk = await Incident.create({ routeId: route._id, source: 'system', type: 'last_bus_risk',
    description: 'Final service under review', signalStatus: 'predicted_risk' });
  const query = `/rescue/options?originStopId=${stop._id}&destinationStopId=${destination._id}&incidentId=${risk._id}`;
  const trip = await ScheduledTrip.create({ routeId: alternative._id, scheduleId: schedule._id,
    scheduledDepartureAt: now, departureStatus: 'departed', actualDepartureAt: now,
    lastVerifiedAt: now, departureSource: 'simulator', isSimulation: true });
  assert.deepEqual((await request(query)).data.options, []);
  await ScheduledTrip.updateOne({ _id: trip._id }, { $set: { isSimulation: false, departureSource: 'authority' } });
  const result = await request(query);
  assert.equal(result.status, 200, JSON.stringify(result));
  assert.equal(result.data.options[0].sourceConfidence, 'verified_departure');
  assert.equal(result.data.options[0].legs[0].routeId, String(alternative._id));
  assert.equal(result.data.options[0].fareLkr, 75);
  assert.ok(result.data.options[0].estimateMinutes >= 29);
});

test('seed is idempotent and the actual Express entry point starts with MongoDB', { timeout: 25000 }, async (t) => {
  const run = promisify(execFile);
  const uri = replica.getUri('busmind_smoke');
  const password = randomBytes(18).toString('hex');
  const env = {
    ...process.env, NODE_ENV: 'development', MONGODB_URI: uri, JWT_SECRET: config.jwtSecret,
    WEATHER_ENABLED: 'false', SIMULATOR_ENABLED: 'false',
    GEMINI_API_KEY: '', GEMINI_IMAGE_RETENTION_REVIEWED: 'false',
    ...Object.fromEntries(['ADMIN', 'PASSENGER', 'AUTHORITY', 'DRIVER', 'CONDUCTOR'].map((role) => [
      `SEED_${role}_PASSWORD`, password
    ]))
  };
  await run(process.execPath, ['src/utils/seed.js'], { env, timeout: 12000 });
  await run(process.execPath, ['src/utils/seed.js'], { env, timeout: 12000 });
  const seeded = mongoose.connection.useDb('busmind_smoke');
  assert.equal(await seeded.db.collection('users').countDocuments(), 5);
  assert.equal(await seeded.db.collection('buses').countDocuments(), 2);

  const temporary = net.createServer();
  temporary.listen(0, '127.0.0.1');
  await once(temporary, 'listening');
  const { port } = temporary.address();
  await new Promise((resolve) => temporary.close(resolve));
  const child = spawn(process.execPath, ['src/server.js'], {
    env: { ...env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe']
  });
  const ended = once(child, 'exit');
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
    await ended;
  });
  let stderr = '';
  child.stderr.on('data', (chunk) => { stderr += chunk; });
  const root = `http://127.0.0.1:${port}`;
  let ready;
  for (let attempt = 0; attempt < 80 && child.exitCode === null; attempt++) {
    ready = await fetch(`${root}/health`).catch(() => null);
    if (ready?.ok) break;
    await delay(50);
  }
  assert.ok(ready?.ok, stderr);
  const response = await fetch(`${root}/api/v1/buses`);
  assert.equal((await response.json()).data.items.length, 2);
  const login = await fetch(`${root}/api/v1/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@busmind.test', password })
  });
  assert.equal((await login.json()).data.user.role, 'admin');
});

test('buffered staff GPS stays stale and a fresh origin departure verifies the dated trip', async () => {
  const now = new Date();
  const tracked = await Bus.create({ busNumber: 'VERIFIED-DEMO', registrationNumber: 'V-1', operator: 'Demo',
    driverId: bus.driverId, routeId: route._id, capacity: 40 });
  const schedule = await Schedule.create({ routeId: route._id, busId: tracked._id, departureTime: '18:00',
    operatingDays: ['thu'], tripOrder: 1, estimatedDurationMinutes: 15 });
  const trip = await ScheduledTrip.create({ routeId: route._id, scheduleId: schedule._id, busId: tracked._id,
    scheduledDepartureAt: now });
  const send = (token, path, body) => request(path, { method: 'POST', token, body });
  const path = `/buses/${tracked._id}/location`;
  const first = await send(driver, path, { pingId: 'buffered', location: point(79.85), speedKmh: 1,
    recordedAt: new Date(+now - 120000).toISOString() });
  assert.equal(first.status, 201, JSON.stringify(first));
  assert.equal(first.data.freshness.state, 'stale');
  assert.equal(first.data.verificationStatus, 'unknown');
  const departure = await send(driver, path, { pingId: 'departure', location: point(79.852), speedKmh: 20,
    recordedAt: now.toISOString() });
  assert.equal(departure.status, 201, JSON.stringify(departure));
  assert.equal((await ScheduledTrip.findById(trip._id)).departureSource, 'gps_rule');
  const copilot = await send(passenger, '/telemetry/copilot', {
    busId: String(tracked._id), consent: true, pingId: 'crowd', location: point(79.852), recordedAt: new Date().toISOString()
  });
  assert.equal(copilot.status, 409);
});
