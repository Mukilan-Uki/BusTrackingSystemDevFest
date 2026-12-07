import { createRequire } from 'node:module';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { createApp } from '../../server/src/app.js';
import { Incident, Route, Schedule, ScheduledTrip, Stop } from '../../server/src/models/index.js';
import { scanWeather } from '../../server/src/services/hazards.js';
import { attachSockets } from '../../server/src/sockets/index.js';

const requireServer = createRequire(new URL('../../server/package.json', import.meta.url));
const { MongoMemoryReplSet } = requireServer('mongodb-memory-server-core');
const mongoose = requireServer('mongoose');
const roles = ['passenger', 'driver', 'conductor', 'authority', 'admin'];
if (!process.env.BUSMIND_FIXTURE_PASSWORD) throw new Error('Launch the fixture through Playwright.');
const port = Number(process.env.BUSMIND_TEST_PORT ?? 5500);
const liveGemini = process.env.BUSMIND_LIVE_GEMINI === 'true';
const config = {
  jwtSecret: randomBytes(32).toString('hex'), jwtExpiresIn: '1h',
  origins: ['http://localhost:5173'], gpsLossSeconds: 60, stoppageMinutes: 10,
  simulatorEnabled: true, simulatorInterval: 1000, lastBusStart: '18:30', lastBusGrace: 15, imageEnabled: true
};
if (liveGemini) {
  const { parse } = requireServer('dotenv');
  const env = parse(await readFile(new URL('../../server/.env', import.meta.url)));
  if (!env.GEMINI_API_KEY) throw new Error('The backend Gemini text provider is not configured.');
  config.geminiKey = env.GEMINI_API_KEY;
  config.geminiModel = env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  config.imageEnabled = false;
}
const replica = await MongoMemoryReplSet.create({ binary: { version: '8.0.16' } });
const seedEnv = {
  ...process.env, NODE_ENV: 'development', MONGODB_URI: replica.getUri(), JWT_SECRET: config.jwtSecret,
  ...Object.fromEntries(roles.map((role) => ['SEED_' + role.toUpperCase() + '_PASSWORD', process.env.BUSMIND_FIXTURE_PASSWORD]))
};
const serverPath = new URL('../../server/', import.meta.url);
const seed = spawn(process.execPath, ['src/utils/seed.js'], { cwd: serverPath, env: seedEnv, stdio: 'inherit' });
const [exit] = await once(seed, 'exit');
if (exit !== 0) { await replica.stop(); throw new Error('Isolated fixture could not be seeded'); }
await mongoose.connect(replica.getUri());
const aiProvider = async ({ contents, config }) => {
  if (contents?.[0]?.parts?.[1]?.inlineData) return { text: '{"busNumber":"DEMO-138","routeNumber":"138"}' };
  if (config?.responseSchema?.properties?.summary) return { text: '{"type":"delay","severity":"medium","summary":"Delayed service."}' };
  if (config?.responseSchema?.properties?.translation) return { text: '{"translation":"සේවාව ප්‍රමාදයි."}' };
  if (config?.responseSchema?.properties?.answer) return { text: '{"answer":"Fixture provider response for Route 138."}' };
  if (contents.length === 1) {
    const functionCall = { name: 'routes', args: { query: '138' } };
    return { functionCalls: [functionCall], candidates: [{ content: { role: 'model', parts: [{ functionCall }] } }] };
  }
  return { text: 'Fixture provider response for Route 138.' };
};
const { app, auth, simulator } = createApp(config, { publish: (...args) => sockets.publish(...args), aiProvider: liveGemini ? undefined : aiProvider });
const server = createServer(app);
const sockets = attachSockets(server, auth, config);
const route = await Route.findOne({ routeNumber: '138' });
const trip = await ScheduledTrip.findOne({ routeId: route._id });
await Incident.create({ routeId: route._id, scheduledTripId: trip._id, type: 'last_bus_risk', source: 'system',
  severity: 'medium', description: 'Fixture last-bus warning', signalStatus: 'timetable_only', isExample: true });
const terminal = await Stop.create({
  name: { en: 'Rescue fixture terminal', si: 'ගමනාන්තය', ta: 'இலக்கு' },
  location: { type: 'Point', coordinates: [79.84, 6.95] }, province: 'Western', district: 'Colombo'
});
const alternate = await Route.create({
  routeNumber: '500', name: 'Browser rescue fixture', operator: 'Isolated fixture',
  province: 'Western', district: 'Colombo', serviceType: 'private', estimatedDurationMinutes: 30,
  stops: [route.stops.at(-1).stopId, route.stops[0].stopId, terminal._id].map((stopId, sequence) =>
    ({ stopId, sequence, distanceFromStartKm: 3 * sequence, fareStageFromStart: 3 * sequence }))
});
const schedule = await Schedule.create({ routeId: alternate._id, departureTime: '18:00',
  operatingDays: ['thu'], tripOrder: 1, estimatedDurationMinutes: 30 });
const now = new Date();
await ScheduledTrip.create({ routeId: alternate._id, scheduleId: schedule._id, scheduledDepartureAt: now,
  departureStatus: 'departed', actualDepartureAt: now, lastVerifiedAt: now, departureSource: 'authority' });
await scanWeather((...args) => sockets.publish(...args), async () => ({
  ok: true, json: async () => ({ current: {
    time: new Date(Date.now() - 60000).toISOString().slice(0, 16), weather_code: 65, precipitation: 4
  } })
}));
server.listen(port, '127.0.0.1');
await once(server, 'listening');
async function stop() {
  await simulator.stop();
  await sockets.stop();
  await mongoose.disconnect();
  await replica.stop();
}
process.once('SIGINT', stop);
process.once('SIGTERM', stop);
