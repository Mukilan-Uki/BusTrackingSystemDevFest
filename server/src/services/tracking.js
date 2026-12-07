import { transaction } from '../config/transaction.js';
import { Bus, GPSLog, Incident, Route, ScheduledTrip, Stop, departureStatuses } from '../models/index.js';
import { assertAssigned, operations } from '../middleware/auth.js';
import { bad, conflict, fields, forbidden, id, location, missing, numeric, oneOf, record, string, timestamp } from '../middleware/http.js';
import { distanceKm, project } from '../utils/geo.js';
import { minute } from '../utils/time.js';
import { busLocation, crowdSnapshot, legMinutes, verification } from './registry.js';

export const sameId = (left, right) => String(left) === String(right);
const activeIncident = { $nin: ['resolved', 'rejected'] };

export function parsePing(body, now) {
  fields(body, ['pingId', 'location', 'recordedAt', 'speedKmh', 'heading', 'consent'], ['pingId', 'location', 'recordedAt']);
  const pingId = string(body.pingId, 'pingId', 100);
  const point = location(body.location);
  const recordedAt = timestamp(body.recordedAt, 'recordedAt');
  if (+recordedAt > +now + 5000 || +now - +recordedAt > 24 * 60 * minute) throw bad('Ping time is out of range');
  const speedKmh = body.speedKmh === undefined ? undefined : numeric(body.speedKmh, 'speedKmh', 0, 130);
  const heading = body.heading === undefined ? undefined : numeric(body.heading, 'heading', 0, 359.99);
  return { pingId, location: point, recordedAt, speedKmh, heading };
}

function equivalent(existing, ping, source, user) {
  return +existing.recordedAt === +ping.recordedAt && existing.source === source &&
    sameId(existing.contributorId, user?._id) && existing.speedKmh === ping.speedKmh &&
    existing.heading === ping.heading &&
    existing.location.coordinates.every((value, index) => value === ping.location.coordinates[index]);
}

function checkMovement(bus, ping, source, now, config) {
  if (!bus.locationRecordedAt) return;
  const elapsedHours = (+ping.recordedAt - +bus.locationRecordedAt) / 3600000;
  if (elapsedHours <= 0) throw conflict('Ping is older than or equal to the latest location');
  if (source === 'passenger_copilot' && verification(bus, now, config.gpsLossSeconds).verificationStatus === 'live_gps_verified') {
    throw conflict('Recent assigned-staff GPS already covers this bus');
  }
  if (bus.latestLocation && distanceKm(bus.latestLocation.coordinates, ping.location.coordinates) > 130 * elapsedHours + 0.05) {
    throw bad('Movement exceeds the accepted speed range');
  }
}

async function routeLine(route) {
  if (route.polyline?.length >= 2) return route.polyline;
  const stops = await Stop.find({ _id: { $in: route.stops.map(({ stopId }) => stopId) } }).lean();
  const coords = new Map(stops.map((stop) => [String(stop._id), stop.location.coordinates]));
  return route.stops.map(({ stopId }) => coords.get(String(stopId))).filter(Boolean);
}

export async function busEta(bus, route, config, now = new Date()) {
  const evidence = verification(bus, now, config.gpsLossSeconds);
  const base = { busId: bus._id, busNumber: bus.busNumber, routeId: route._id, ...evidence };
  if (['breakdown', 'short_turned'].includes(bus.currentStatus)) return { ...base, arrivals: [] };
  if (evidence.freshness.state === 'fresh' && bus.latestLocation && bus.currentStatus !== 'offline') {
    const line = await routeLine(route);
    const progress = project(bus.latestLocation.coordinates, line);
    if (progress.total > 0 && progress.distance <= 0.7) {
      const firstKm = route.stops[0].distanceFromStartKm;
      const totalKm = route.stops.at(-1).distanceFromStartKm - firstKm;
      const currentKm = firstKm + progress.along / progress.total * totalKm;
      const recent = await GPSLog.find({ busId: bus._id, routeId: route._id, recordedAt: { $gte: new Date(+now - 5 * minute) } })
        .sort({ recordedAt: -1 }).limit(5).lean();
      const moving = recent.map(({ speedKmh }) => speedKmh).filter((speed) => speed >= 5);
      if (moving.length === 0 && recent.length > 1) {
        for (let i = 1; i < recent.length; i++) {
          const hours = (+recent[i - 1].recordedAt - +recent[i].recordedAt) / 3600000;
          if (hours > 0) {
            const speed = distanceKm(recent[i - 1].location.coordinates, recent[i].location.coordinates) / hours;
            if (speed >= 5) moving.push(Math.min(100, speed));
          }
        }
      }
      const speed = Math.max(8, moving.length ? moving.reduce((sum, value) => sum + value, 0) / moving.length :
        (totalKm / route.estimatedDurationMinutes * 60 || 20));
      const stopped = bus.speedKmh !== undefined && bus.speedKmh < 5;
      return { ...base, arrivals: route.stops.filter((stop) => stop.distanceFromStartKm >= currentKm - 0.05)
        .map((stop, index) => {
          const etaMinutes = Math.max(0, Math.ceil((stop.distanceFromStartKm - currentKm) / speed * 60 + index + (stopped ? 1 : 0)));
          return { ...base, stopId: stop.stopId, etaMinutes, estimatedArrivalAt: new Date(+now + etaMinutes * minute) };
        }) };
    }
  }
  const trip = await ScheduledTrip.findOne({
    busId: bus._id, routeId: route._id, isActive: true, departureStatus: { $ne: 'cancelled' },
    scheduledDepartureAt: { $gte: new Date(+now - route.estimatedDurationMinutes * minute), $lte: new Date(+now + 24 * 60 * minute) }
  }).sort({ scheduledDepartureAt: 1, _id: 1 }).lean();
  if (!trip) return { ...base, arrivals: [] };
  const estimated = timetableEvidence(trip, now);
  const departure = trip.actualDepartureAt ?? trip.scheduledDepartureAt;
  return { ...base, ...estimated, arrivals: route.stops.map((stop, index) => {
    const offset = index ? legMinutes(route, 0, index) : 0;
    const estimatedArrivalAt = new Date(+departure + offset * minute);
    return { ...base, ...estimated, stopId: stop.stopId, estimatedArrivalAt,
      etaMinutes: Math.ceil((+estimatedArrivalAt - +now) / minute) };
  }).filter(({ estimatedArrivalAt }) => +estimatedArrivalAt >= +now) };
}

function timetableEvidence(trip, now) {
  return {
    isSimulation: Boolean(trip.isSimulation), isExample: Boolean(trip.isExample),
    locationSource: 'timetable', sourceTimestamp: trip.lastVerifiedAt ?? trip.updatedAt ?? trip.createdAt,
    freshness: { state: 'scheduled', ageSeconds: trip.lastVerifiedAt ? Math.trunc((+now - +trip.lastVerifiedAt) / 1000) : null },
    verificationStatus: 'timetable_estimate'
  };
}

export async function haltArrivals(stop, config, now = new Date()) {
  const routes = await Route.find({ isActive: true, 'stops.stopId': stop._id }).sort({ _id: 1 }).lean();
  const byId = new Map(routes.map((route) => [String(route._id), route]));
  const [buses, trips] = await Promise.all([
    Bus.find({ routeId: { $in: routes.map(({ _id }) => _id) } }).sort({ _id: 1 }).limit(200).lean(),
    ScheduledTrip.find({ routeId: { $in: routes.map(({ _id }) => _id) }, isActive: true,
      scheduledDepartureAt: { $gte: new Date(+now - 1440 * minute), $lte: new Date(+now + 1440 * minute) },
      departureStatus: { $ne: 'cancelled' } }).sort({ scheduledDepartureAt: 1, _id: 1 }).limit(200).lean()
  ]);
  const live = (await Promise.all(buses.map(async (bus) => {
    const route = byId.get(String(bus.routeId));
    const result = await busEta(bus, route, config, now);
    const arrival = result.arrivals.find(({ stopId }) => sameId(stopId, stop._id));
    if (!arrival || arrival.verificationStatus === 'timetable_estimate') return null;
    return { ...arrival, ...await crowdSnapshot(bus, now),
      bus: { _id: bus._id, busNumber: bus.busNumber },
      route: { name: route.name, routeNumber: route.routeNumber } };
  }))).filter(Boolean);
  const byBus = new Map(buses.map((bus) => [String(bus._id), bus]));
  const liveIds = new Set(live.map(({ busId }) => String(busId)));
  const timetable = trips.flatMap((trip) => {
    if (trip.busId && liveIds.has(String(trip.busId))) return [];
    const bus = byBus.get(String(trip.busId));
    if (bus && ['breakdown', 'short_turned'].includes(bus.currentStatus)) return [];
    const route = byId.get(String(trip.routeId));
    const index = route.stops.findIndex(({ stopId }) => sameId(stopId, stop._id));
    const offset = index ? legMinutes(route, 0, index) : 0;
    const estimatedArrivalAt = new Date(+(trip.actualDepartureAt ?? trip.scheduledDepartureAt) + offset * minute);
    if (+estimatedArrivalAt < +now) return [];
    return [{ ...timetableEvidence(trip, now), tripId: trip._id, routeId: trip.routeId, stopId: stop._id,
      busId: trip.busId ?? null, busNumber: bus?.busNumber ?? null,
      bus: bus ? { _id: bus._id, busNumber: bus.busNumber } : null, route: { name: route.name, routeNumber: route.routeNumber },
      estimatedArrivalAt, etaMinutes: Math.ceil((+estimatedArrivalAt - +now) / minute) }];
  });
  return [...live, ...timetable].sort((a, b) => +a.estimatedArrivalAt - +b.estimatedArrivalAt ||
    String(a.busId ?? a.tripId).localeCompare(String(b.busId ?? b.tripId)));
}

export function incidentSummary(item) {
  const { _id, busId, routeId, type, source, severity, status, createdAt, updatedAt, signalStatus, isSimulation, isExample } = item;
  return { _id, busId, routeId, type, source, severity, status, createdAt, updatedAt, signalStatus, isSimulation, isExample };
}

function signalKey(bus, type) {
  return `bus:${bus._id}:${bus.isSimulation ? 'simulation' : 'service'}:${type}`;
}

export async function setSignal(bus, type, description, publish) {
  const dedupeKey = signalKey(bus, type);
  const body = { dedupeKey, busId: bus._id, routeId: bus.routeId, isSimulation: bus.isSimulation, isExample: bus.isExample, type,
    source: 'system', severity: 'medium', description, signalStatus: 'unverified', status: 'open' };
  let result;
  try {
    result = await Incident.findOneAndUpdate({ dedupeKey }, { $setOnInsert: body },
      { upsert: true, new: true, includeResultMetadata: true });
  } catch (error) {
    if (error.code === 11000) return;
    throw error;
  }
  if (result.lastErrorObject.updatedExisting) return false;
  await publish('incident:new', incidentSummary(result.value));
  return true;
}

async function closeSignal(bus, type, publish) {
  const incident = await Incident.findOneAndUpdate({
    dedupeKey: signalKey(bus, type), source: 'system', status: 'open'
  }, { $set: { status: 'resolved', resolvedAt: new Date(), resolutionNotes: 'Telemetry signal cleared' },
    $unset: { dedupeKey: 1 } }, { new: true });
  if (incident) await publish('incident:updated', incidentSummary(incident));
}

async function verifyGpsDeparture(bus, route, publish, now) {
  if (bus.isSimulation || !['driver', 'conductor'].includes(bus.locationSource) || (bus.speedKmh ?? 0) < 5) return;
  const origin = await Stop.findById(route.stops[0].stopId).select('location').lean();
  if (!origin?.location || distanceKm(origin.location.coordinates, bus.latestLocation.coordinates) < 0.15) return;
  const prior = await GPSLog.findOne({ busId: bus._id, routeId: route._id, source: { $in: ['driver', 'conductor'] },
    recordedAt: { $lt: bus.locationRecordedAt, $gte: new Date(+bus.locationRecordedAt - 3 * minute) }
  }).sort({ recordedAt: -1 }).lean();
  if (!prior || distanceKm(origin.location.coordinates, prior.location.coordinates) > 0.12) return;
  const trip = await ScheduledTrip.findOneAndUpdate({
    busId: bus._id, routeId: route._id, isActive: true, departureStatus: 'scheduled',
    scheduledDepartureAt: { $gte: new Date(+bus.locationRecordedAt - 30 * minute),
      $lte: new Date(+bus.locationRecordedAt + 10 * minute) }
  }, { $set: { departureStatus: 'departed', departureSource: 'gps_rule', isSimulation: false,
    lastVerifiedAt: now, actualDepartureAt: bus.locationRecordedAt } },
  { new: true, sort: { scheduledDepartureAt: 1, _id: 1 } });
  if (trip) await resolveDepartureRisk(trip._id, publish, now);
}

async function resolveDepartureRisk(tripId, publish, now) {
  const risk = await Incident.findOneAndUpdate({
    scheduledTripId: tripId, type: 'last_bus_risk', status: activeIncident
  }, { $set: { status: 'resolved', resolvedAt: now, resolutionNotes: 'Departure confirmed' } }, { new: true });
  if (risk) await publish('incident:updated', incidentSummary(risk));
}

async function evaluateMovement(bus, route, config, publish, now) {
  if (verification(bus, now, config.gpsLossSeconds).freshness.state !== 'fresh') return;
  if (bus.locationSource === 'passenger_copilot') return;
  await closeSignal(bus, 'gps_loss', publish);
  await verifyGpsDeparture(bus, route, publish, now);
  const line = await routeLine(route);
  const progress = project(bus.latestLocation.coordinates, line);
  if (line.length > 1 && progress.distance > 0.7) await setSignal(bus, 'route_deviation', 'Bus position is outside the route corridor', publish);
  else await closeSignal(bus, 'route_deviation', publish);
  const cutoff = new Date(+now - config.stoppageMinutes * minute);
  const prior = await GPSLog.findOne({ busId: bus._id, routeId: bus.routeId, recordedAt: { $lte: cutoff } })
    .sort({ recordedAt: -1 }).lean();
  if (prior && +cutoff - +prior.recordedAt <= config.gpsLossSeconds * 1000 &&
      (bus.speedKmh ?? 0) < 5 && distanceKm(prior.location.coordinates, bus.latestLocation.coordinates) < 0.08) {
    const moved = await GPSLog.find({ busId: bus._id, routeId: bus.routeId, recordedAt: { $gt: prior.recordedAt } })
      .select('location speedKmh').limit(3000).lean();
    if (moved.length && moved.every((item) => (item.speedKmh ?? 0) < 5 &&
        distanceKm(prior.location.coordinates, item.location.coordinates) < 0.08)) {
      await setSignal(bus, 'halt_dwell', 'Bus remained near one location past the stoppage threshold', publish);
    }
  } else if ((bus.speedKmh ?? 0) >= 5) await closeSignal(bus, 'halt_dwell', publish);
  const recent = await GPSLog.find({ busId: bus._id, routeId: bus.routeId, recordedAt: { $gte: new Date(+now - 3 * minute) } })
    .sort({ recordedAt: -1 }).limit(3).lean();
  if (recent.length === 3 && progress.total > 0 && progress.along > 0.3 && progress.total - progress.along > 0.7) {
    const along = recent.map(({ location: point }) => project(point.coordinates, line).along);
    if (along[2] - along[0] > 0.35 && along[2] > along[1] && along[1] > along[0]) {
      await setSignal(bus, 'short_turn', 'Bus reversed course before the route terminus', publish);
    }
  }
}

export async function scanGpsLoss(config, publish, now = new Date()) {
  const buses = Bus.find({
    currentStatus: { $in: ['active', 'delayed', 'stopped'] },
    locationRecordedAt: { $lt: new Date(+now - config.gpsLossSeconds * 1000) },
    locationSource: { $in: ['driver', 'conductor', 'simulator'] }
  }).lean().cursor();
  for await (const bus of buses) {
    const opened = await setSignal(bus, 'gps_loss', 'Accepted GPS updates stopped arriving', publish);
    if (opened) await publish('bus:verification', busLocation(bus, now, config.gpsLossSeconds));
  }
}

export async function ingest({ busId, body, user, simulator, config, publish, now = new Date(), resetPosition = false }) {
  const ping = parsePing(body, now);
  let source = simulator ? 'simulator' : user?.role;
  if (source === 'passenger') source = 'passenger_copilot';
  if (source === 'passenger_copilot' && (body.consent !== true || +now - +ping.recordedAt > 45000)) {
    throw bad('Co-pilot pings require explicit consent and a current timestamp');
  }
  if (!simulator && source !== 'passenger_copilot' && body.consent !== undefined && body.consent !== true) {
    throw bad('GPS sharing must be enabled');
  }
  const result = await transaction(async (session) => {
    const bus = await Bus.findById(id(busId)).session(session);
    if (!bus) throw missing('Bus');
    if (simulator && (!config.simulatorEnabled || !bus.isExample)) throw forbidden();
    if (!simulator && !bus.isExample && bus.isSimulation) throw conflict('Bus is currently simulated');
    if (!simulator && source !== 'passenger_copilot') assertAssigned(bus, user, true);
    const route = await Route.findOne({ _id: bus.routeId, isActive: true }).session(session).lean();
    if (!route) throw missing('Active route');
    const existing = await GPSLog.findOne({ busId: bus._id, pingId: ping.pingId }).session(session).lean();
    if (existing) {
      if (!equivalent(existing, ping, source, user) || !sameId(existing.routeId, route._id)) {
        throw conflict('Ping ID was already used for different data');
      }
      return { bus: bus.toObject(), route, duplicate: true };
    }
    if (source === 'passenger_copilot') {
      const latest = await GPSLog.findOne({ contributorId: user._id, busId: bus._id, source,
        receivedAt: { $gt: new Date(+now - 10000) } }).session(session).lean();
      if (latest) throw conflict('Wait before submitting another co-pilot ping for this bus');
      const line = route.polyline?.length >= 2 ? route.polyline :
        (await Stop.find({ _id: { $in: route.stops.map(({ stopId }) => stopId) } }).session(session).lean())
          .reduce((map, stop) => map.set(String(stop._id), stop.location.coordinates), new Map());
      const coordinates = Array.isArray(line) ? line : route.stops.map(({ stopId }) => line.get(String(stopId))).filter(Boolean);
      if (coordinates.length < 2 || project(ping.location.coordinates, coordinates).distance > 0.7) {
        throw bad('Co-pilot ping is outside the selected bus route corridor');
      }
    }
    if (!(simulator && resetPosition) && Boolean(simulator) === bus.isSimulation) checkMovement(bus, ping, source, now, config);
    if (bus.locationRecordedAt && +ping.recordedAt <= +bus.locationRecordedAt) {
      throw conflict('Ping is older than or equal to the latest location');
    }
    const isSimulation = Boolean(simulator);
    const reactivated = ['driver', 'conductor'].includes(source) && bus.currentStatus === 'offline' &&
      +now - +ping.recordedAt <= config.gpsLossSeconds * 1000;
    if (reactivated) bus.currentStatus = 'active';
    bus.set({
      latestLocation: ping.location, locationRecordedAt: ping.recordedAt, locationSource: source, isSimulation,
      speedKmh: ping.speedKmh, heading: ping.heading
    });
    await bus.save({ session });
    await GPSLog.create([{ ...ping, busId: bus._id, routeId: bus.routeId, source, isSimulation,
      receivedAt: now, contributorId: user?._id }], { session });
    return { bus: bus.toObject(), route, duplicate: false, reactivated };
  });
  const locationView = busLocation(result.bus, now, config.gpsLossSeconds);
  if (!result.duplicate) {
    // The write has committed. A failed secondary calculation should not turn it into a failed GPS response.
    try {
      await publish('bus:location', locationView);
      await publish('bus:verification', locationView);
      if (result.reactivated) await publish('bus:status', { busId: result.bus._id, routeId: result.route._id,
        currentStatus: result.bus.currentStatus, isSimulation: false });
      await evaluateMovement(result.bus, result.route, config, publish, now);
      await publish('bus:eta', await busEta(result.bus, result.route, config, now));
    } catch (error) {
      console.error('Telemetry follow-up failed', error.name);
    }
  }
  return { ...locationView, duplicate: result.duplicate };
}

export async function updateDeparture(tripId, body, { user, publish, simulator = false, now = new Date() }) {
  fields(body, ['departureStatus', 'actualDepartureAt'], ['departureStatus']);
  const status = oneOf(body.departureStatus, departureStatuses.filter((value) => value !== 'scheduled'), 'departureStatus');
  if (status !== 'departed' && body.actualDepartureAt !== undefined) throw bad('Only a departed trip has an actual departure time');
  const actual = status === 'departed' ? (body.actualDepartureAt === undefined ? now : timestamp(body.actualDepartureAt, 'actualDepartureAt')) : undefined;
  if (actual && (+actual > +now + 5000 || +now - +actual > 24 * 60 * minute)) throw bad('Departure time is out of range');
  const trip = await transaction(async (session) => {
    const item = await ScheduledTrip.findOne({ _id: id(tripId), isActive: true }).session(session);
    if (!item) throw missing('Dated trip');
    if (!simulator && !operations.includes(user.role)) {
      if (!item.busId) throw forbidden();
      const assignedBus = await Bus.findById(item.busId).session(session).lean();
      if (!assignedBus || !sameId(assignedBus.routeId, item.routeId)) throw forbidden();
      assertAssigned(assignedBus, user);
    }
    if (simulator && !item.isExample) throw forbidden();
    if (!simulator && !operations.includes(user.role) && Math.abs(+now - +item.scheduledDepartureAt) > 12 * 60 * minute) {
      throw bad('Dated trip is outside the staff confirmation window');
    }
    if (item.departureStatus === status && item.departureSource === (simulator ? 'simulator' : user.role === 'admin' ? 'authority' : user.role) &&
        (body.actualDepartureAt === undefined || +item.actualDepartureAt === +actual)) return item.toObject();
    item.set({ departureStatus: status, actualDepartureAt: actual, isSimulation: simulator,
      departureSource: simulator ? 'simulator' : user.role === 'admin' ? 'authority' : user.role,
      lastVerifiedAt: status === 'unknown' ? undefined : now });
    await item.save({ session });
    return item.toObject();
  });
  if (status === 'departed' && !simulator) {
    await resolveDepartureRisk(trip._id, publish, now);
  }
  return trip;
}
