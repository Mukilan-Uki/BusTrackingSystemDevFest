import http from 'node:http';
import dns from 'node:dns';
import mongoose from 'mongoose';
import { createApp } from './app.js';
import { createMongoLookup, loadConfig } from './config/env.js';
import { attachSockets } from './sockets/index.js';
import { startJobs } from './services/jobs.js';

async function start() {
  const config = loadConfig();
  if (config.mongoDnsServers.length) dns.setServers(config.mongoDnsServers);
  mongoose.set('bufferCommands', false);
  await mongoose.connect(config.uri, {
    serverSelectionTimeoutMS: 5000,
    ...(config.mongoDnsServers.length && { lookup: createMongoLookup(config.mongoDnsServers) })
  });
  const topology = await mongoose.connection.db.admin().command({ hello: 1 });
  if (!topology.setName && topology.msg !== 'isdbgrid') throw new Error('Use a MongoDB replica set or sharded cluster');
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  const { app, auth, simulator } = createApp(config, { publish: (...args) => realtime.publish(...args) });
  const server = http.createServer(app);
  const realtime = attachSockets(server, auth, config);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(config.port, resolve);
  });
  const stopJobs = startJobs(config, (...args) => realtime.publish(...args));
  console.log(`BusMind SL server listening on port ${config.port}`);
  function shutdown() {
    const timeout = setTimeout(() => process.exit(1), 10000).unref();
    void Promise.all([stopJobs(), simulator.stop(), realtime.stop()]).then(async () => {
      await mongoose.disconnect();
      clearTimeout(timeout);
    });
  }
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

start().catch(async (error) => {
  const detail = String(error?.message ?? error?.name ?? 'Unknown startup error')
    .replace(/mongodb(?:\+srv)?:\/\/[^\s/?#]+@/gi, 'mongodb://[credentials-redacted]@');
  console.error('Startup failed', error?.name ?? 'Error', detail);
  await mongoose.disconnect();
  process.exitCode = 1;
});
