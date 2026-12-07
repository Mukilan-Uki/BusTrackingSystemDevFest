import { createRequire } from 'node:module';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { createApp } from '../../server/src/app.js';
import { Incident, Route, ScheduledTrip } from '../../server/src/models/index.js';
import { scanWeather } from '../../server/src/services/hazards.js';
import { attachSockets } from '../../server/src/sockets/index.js';

const requireServer = createRequire(new URL('../../server/package.json', import.meta.url));
const { MongoMemoryReplSet } = requireServer('mongodb-memory-server-core');
const mongoose = requireServer('mongoose');
const roles = ['passenger', 'driver', 'conductor', 'authority', 'admin'];
if (!process.env.BUSMIND_FIXTURE_PASSWORD) throw new Error('Launch the fixture through Playwright.');
const replica = await MongoMemoryReplSet.create({ binary: { version: '8.0.16' } });
const port = Number(process.env.BUSMIND_TEST_PORT ?? 5500);
const config = {
  uri: replica.getUri(), jwtSecret: randomBytes(32).toString('hex'), jwtExpiresIn: '1h',
  origins: ['http://localhost:5173'], gpsLossSeconds: 60, stoppageMinutes: 10,
  simulatorEnabled: true, simulatorInterval: 1000, lastBusStart: '18:30', lastBusGrace: 15, imageEnabled: true
};
const seedEnv = {
  ...process.env, NODE_ENV: 'development', MONGODB_URI: config.uri, JWT_SECRET: config.jwtSecret,
  ...Object.fromEntries(roles.map((role) => ['SEED_' + role.toUpperCase() + '_PASSWORD', process.env.BUSMIND_FIXTURE_PASSWORD]))
};
const serverPath = new URL('../../server/', import.meta.url);
const seed = spawn(process.execPath, ['src/utils/seed.js'], { cwd: serverPath, env: seedEnv, stdio: 'inherit' });
const [exit] = await once(seed, 'exit');
if (exit !== 0) { await replica.stop(); throw new Error('Isolated fixture could not be seeded'); }
await mongoose.connect(config.uri);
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
const { app, auth, simulator } = createApp(config, { publish: (...args) => sockets.publish(...args), aiProvider });
const server = createServer(app);
const sockets = attachSockets(server, auth, config);
const route = await Route.findOne({ routeNumber: '138' });
const trip = await ScheduledTrip.findOne({ routeId: route._id });
await Incident.create({ routeId: route._id, scheduledTripId: trip._id, type: 'last_bus_risk', source: 'system',
  severity: 'medium', description: 'Fixture last-bus warning', signalStatus: 'timetable_only', isExample: true });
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
