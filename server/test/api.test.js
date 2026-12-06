import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import http from 'node:http';
import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import { io } from 'socket.io-client';
import { createApp } from '../src/app.js';
import { attachSockets } from '../src/sockets/index.js';
import { Bus, FareTable, Route, Stop, User, GPSLog } from '../src/models/index.js';

let replica, realtime, base, driver, admin, passenger, route, bus, stop, end;
const config = {
  origins: ['http://localhost:5173'], jwtSecret: randomBytes(32).toString('hex'), jwtExpiresIn: '1h',
  gpsLossSeconds: 60, stoppageMinutes: 10, simulatorEnabled: true, simulatorInterval: 4000,
  lastBusStart: '18:30', lastBusGrace: 15
};
const point = (longitude, latitude = 6.9) => ({ type: 'Point', coordinates: [longitude, latitude] });
const options = { binary: { version: '8.0.16' } };
if (process.platform === 'linux' && process.env.MONGOMS_DISTRO === undefined) process.env.MONGOMS_DISTRO = 'ubuntu-24.04';

before(async () => {
  replica = await MongoMemoryReplSet.create(options);
  await mongoose.connect(replica.getUri());
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  const { app, auth } = createApp(config, { publish: (...args) => realtime.publish(...args) });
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
