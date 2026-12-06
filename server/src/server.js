import http from 'node:http';
import mongoose from 'mongoose';
import { createApp } from './app.js';
import { loadConfig } from './config/env.js';
import { attachSockets } from './sockets/index.js';
import { startJobs } from './services/jobs.js';

async function start() {
  const config = loadConfig();
  mongoose.set('bufferCommands', false);
  await mongoose.connect(config.uri, { serverSelectionTimeoutMS: 5000 });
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
  console.error('Startup failed', error.name === 'Error' ? error.message : error.name);
  await mongoose.disconnect();
  process.exitCode = 1;
});
