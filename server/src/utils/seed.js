import bcrypt from 'bcrypt';
import dns from 'node:dns';
import { readFileSync } from 'node:fs';
import mongoose from 'mongoose';
import { createMongoLookup, loadConfig } from '../config/env.js';
import { Bus, FareTable, Route, Schedule, Stop, User, roles, weekdays } from '../models/index.js';
import { materializeTrips } from '../services/registry.js';

const colomboPrototype = JSON.parse(readFileSync(new URL('./data/colombo-prototype.json', import.meta.url), 'utf8'));
const western = { district: 'Colombo', province: 'Western' };
const point = (coordinates) => ({ type: 'Point', coordinates });
const stops = [
  { name: { en: 'Pettah', si: 'පිටකොටුව', ta: 'புறக்கோட்டை' }, aliases: ['Pitakotuwa', 'Purakkottai', 'Central Bus Stand'],
    location: point([79.8557, 6.9374]) },
  { name: { en: 'Town Hall', si: 'නගර ශාලාව', ta: 'நகர மண்டபம்' }, aliases: ['Nagara Shalawa', 'Viharamahadevi Park'],
    location: point([79.863, 6.9167]) },
  { name: { en: 'Nugegoda', si: 'නුගේගොඩ', ta: 'நுகேகொட' }, aliases: ['Nugegoda Junction', 'Nukekoda'],
    location: point([79.9003, 6.873]) },
  { name: { en: 'Maharagama', si: 'මහරගම', ta: 'மகரகம' }, aliases: ['Maharagama Junction'],
    location: point([79.926, 6.8489]) },
  { name: { en: 'Kottawa', si: 'කොට්ටාව', ta: 'கொட்டாவை' }, aliases: ['Kottawa Junction', 'Kottavai'],
    location: point([79.968, 6.8412]) }
];

async function upsert(model, filter, values) {
  return model.findOneAndUpdate(filter, { $setOnInsert: values }, {
    upsert: true, new: true, runValidators: true, timestamps: false, setDefaultsOnInsert: true
  });
}

async function seed(config) {
  if (config.production) throw new Error('Demo seeding requires a development database');
  const passwords = Object.fromEntries(roles.map((role) => [role, process.env[`SEED_${role.toUpperCase()}_PASSWORD`]]));
  for (const role of roles) {
    const password = passwords[role];
    if (!password || password.length < 8 || Buffer.byteLength(password) > 72 || password.startsWith('replace_')) {
      throw new Error(`Set SEED_${role.toUpperCase()}_PASSWORD to a demo password of 8 to 72 bytes`);
    }
  }
  if (config.mongoDnsServers.length) dns.setServers(config.mongoDnsServers);
  await mongoose.connect(config.uri, {
    serverSelectionTimeoutMS: 5000,
    ...(config.mongoDnsServers.length && { lookup: createMongoLookup(config.mongoDnsServers) })
  });
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  const now = new Date();
  const timestamps = { createdAt: now, updatedAt: now };
  const users = {};
  for (const role of roles) {
    const email = `${role}@busmind.test`;
    const user = await upsert(User, { email }, {
      email, name: `Demo ${role}`, role, passwordHash: await bcrypt.hash(passwords[role], 12), ...timestamps
    });
    if (user.role !== role || !user.isActive) throw new Error(`Demo account conflict for ${email}`);
    users[role] = user;
  }

  const demoStops = await Promise.all(stops.map((stop) => upsert(Stop, { 'name.en': stop.name.en, isExample: true },
    { ...western, ...stop, isExample: true, ...timestamps })));
  const routeData = [
    { routeNumber: '138', name: 'Pettah to Maharagama', indices: [0, 1, 2, 3], distance: [0, 3, 9, 14], minutes: 45 },
    { routeNumber: '128', name: 'Maharagama to Kottawa', indices: [3, 4], distance: [0, 5], minutes: 18 }
  ];
  for (const [index, spec] of routeData.entries()) {
    const items = spec.indices.map((stopIndex) => demoStops[stopIndex]);
    const operator = 'BusMind Demo';
    const route = await upsert(Route, { routeNumber: spec.routeNumber, isExample: true }, {
      ...western, routeNumber: spec.routeNumber, name: spec.name, operator, isExample: true,
      stops: items.map((stop, sequence) => ({ stopId: stop._id, sequence,
        distanceFromStartKm: spec.distance[sequence], fareStageFromStart: sequence * 2 })),
      polyline: items.map(({ location: loc }) => loc.coordinates), serviceType: 'private',
      estimatedDurationMinutes: spec.minutes, ...timestamps
    });
    const busNumber = `DEMO-${spec.routeNumber}`;
    const bus = await upsert(Bus, { busNumber, isExample: true }, {
      busNumber, registrationNumber: `DEMO-WP-${spec.routeNumber}`, operator, routeId: route._id,
      ...(index === 0 && { driverId: users.driver._id, conductorId: users.conductor._id, conductorGpsEnabled: true }),
      capacity: 40, currentStatus: 'offline', isExample: true, ...timestamps
    });
    for (const [tripOrder, departureTime] of ['08:00', '17:30', index === 0 ? '19:00' : '20:00'].entries()) {
      await upsert(Schedule, { routeId: route._id, departureTime, isExample: true }, {
        routeId: route._id, busId: bus._id, departureTime, operatingDays: weekdays, tripOrder, isExample: true,
        estimatedDurationMinutes: spec.minutes, ...timestamps
      });
    }
  }

  const prototypeStops = new Map(await Promise.all(colomboPrototype.stops.map(async (item) => [item.code,
    await upsert(Stop, { 'name.en': item.name.en, isExample: true }, {
      name: item.name, aliases: item.aliases ?? [], province: item.province, district: item.district,
      location: point(item.coordinates), isExample: true, ...timestamps
    })
  ])));
  const prototypeRoutes = new Map(await Promise.all(colomboPrototype.routes.map(async (item) => [item.code,
    await upsert(Route, { routeNumber: item.routeNumber, isExample: true }, {
      routeNumber: item.routeNumber, name: item.name, operator: item.operator,
      province: item.province, district: item.district, serviceType: item.serviceType,
      estimatedDurationMinutes: item.estimatedDurationMinutes,
      stops: item.stops.map((stop) => ({
        stopId: prototypeStops.get(stop.stopCode)._id, sequence: stop.sequence,
        distanceFromStartKm: stop.distanceFromStartKm, fareStageFromStart: stop.fareStageFromStart
      })),
      polyline: item.polyline, isExample: true, ...timestamps
    })
  ])));
  const prototypeBuses = new Map(await Promise.all(colomboPrototype.buses.map(async (item) => [item.busNumber,
    await upsert(Bus, { busNumber: item.busNumber, isExample: true }, {
      busNumber: item.busNumber, registrationNumber: item.registrationNumber,
      operator: item.operator, routeId: prototypeRoutes.get(item.routeCode)._id,
      capacity: item.capacity, currentStatus: item.currentStatus, isExample: true, ...timestamps
    })
  ])));
  await Promise.all(colomboPrototype.schedules.map((item) => {
    const route = prototypeRoutes.get(item.routeCode);
    const bus = prototypeBuses.get(item.busNumber);
    return upsert(Schedule, { routeId: route._id, departureTime: item.departureTime, isExample: true }, {
      routeId: route._id, busId: bus._id, departureTime: item.departureTime,
      operatingDays: item.operatingDays, tripOrder: item.tripOrder,
      estimatedDurationMinutes: item.estimatedDurationMinutes, isExample: true, ...timestamps
    });
  }));

  const effectiveFrom = new Date('2025-01-01T00:00:00Z');
  const sourceLabel = 'BusMind hackathon example fare table';
  await upsert(FareTable, { sourceLabel, isExample: true }, {
    serviceType: 'private', operator: 'BusMind Demo', effectiveFrom, sourceLabel, isExample: true, isOfficial: false,
    stages: Array.from({ length: 10 }, (_, index) => ({ stage: index + 1, fareLkr: 35 + 15 * index })),
    ...timestamps
  });
  await materializeTrips();
  console.log('Seeded example registry, schedules, fares and demo accounts.');
  console.log(`Seeded ${colomboPrototype.datasetName}: ${colomboPrototype.stops.length} stops, ${colomboPrototype.routes.length} routes, ${colomboPrototype.buses.length} buses and ${colomboPrototype.schedules.length} schedules.`);
  for (const role of roles) console.log(`${role}: ${role}@busmind.test`);
}

try {
  await seed(loadConfig());
} catch (error) {
  const detail = String(error?.message ?? error?.name ?? 'Unknown seed error')
    .replace(/mongodb(?:\+srv)?:\/\/[^\s/?#]+@/gi, 'mongodb://[credentials-redacted]@');
  console.error('Seed failed', error?.name ?? 'Error', detail);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
