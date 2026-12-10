import { Bus, CrowdReport, FareTable, Route, Schedule, ScheduledTrip, Stop, languages } from '../models/index.js';
import { bad, conflict, id, missing, oneOf, search, string } from '../middleware/http.js';
import { localDay, localInstant, nextDay, weekday } from '../utils/time.js';

const same = (left, right) => String(left) === String(right);
const fareContext = (table) => ({
  currency: table.currency, sourceLabel: table.sourceLabel, isOfficial: table.isOfficial, isExample: table.isExample
});

export function verification(bus, now = new Date(), freshSeconds = 60) {
  const sourceTimestamp = bus.locationRecordedAt ?? null;
  const ageSeconds = sourceTimestamp ? Math.max(0, Math.floor((+now - +sourceTimestamp) / 1000)) : null;
  const window = bus.locationSource === 'passenger_copilot' ? Math.min(freshSeconds, 45) : freshSeconds;
  const fresh = ageSeconds !== null && ageSeconds <= window;
  let verificationStatus = 'unknown';
  if (fresh && !bus.isSimulation && ['driver', 'conductor'].includes(bus.locationSource)) verificationStatus = 'live_gps_verified';
  if (fresh && !bus.isSimulation && bus.locationSource === 'passenger_copilot') verificationStatus = 'crowd_pinged';
  return {
    isSimulation: Boolean(bus.isSimulation), isExample: Boolean(bus.isExample), locationSource: bus.locationSource ?? null, sourceTimestamp,
    freshness: { state: ageSeconds === null ? 'unavailable' : fresh ? 'fresh' : 'stale', ageSeconds },
    verificationStatus
  };
}

export function busLocation(bus, now, threshold) {
  return {
    busId: bus._id, busNumber: bus.busNumber, routeId: bus.routeId,
    location: bus.latestLocation ?? null, speedKmh: bus.speedKmh ?? null, heading: bus.heading ?? null,
    locationRecordedAt: bus.locationRecordedAt ?? null, ...verification(bus, now, threshold)
  };
}

export async function crowdSnapshot(bus, now = new Date()) {
  const reports = await CrowdReport.find({ busId: bus._id, expiresAt: { $gt: now } })
    .sort({ createdAt: -1, _id: -1 }).limit(100).lean();
  const staff = reports.find(({ source }) => ['driver', 'conductor', 'system', 'ai_camera'].includes(source));
  const current = staff ?? reports[0];
  return { crowdLevel: current?.level ?? 'unknown', reportedAt: current?.createdAt ?? null,
    source: current?.source ?? null, availableSeats: staff && bus.availableSeats !== undefined ? bus.availableSeats : null };
}

export async function publicBus(bus, threshold) {
  const { _id, busNumber, registrationNumber, operator, routeId, capacity, currentStatus } = bus;
  const [route, crowd] = await Promise.all([
    Route.findById(routeId).select('name routeNumber').lean(), crowdSnapshot(bus)
  ]);
  return { _id, busNumber, registrationNumber, operator, routeId, route, capacity, currentStatus,
    ...busLocation(bus, undefined, threshold), ...crowd };
}

export async function fareTables(now) {
  return FareTable.find({ effectiveFrom: { $lte: now }, $or: [
    { effectiveTo: { $gt: now } }, { effectiveTo: null }
  ] }).sort({ effectiveFrom: -1, _id: -1 }).lean();
}

export function calculateFare(route, fromStopId, toStopId, tables) {
  const from = route.stops.findIndex(({ stopId }) => same(stopId, fromStopId));
  const to = route.stops.findIndex(({ stopId }) => same(stopId, toStopId));
  if (from < 0 || to <= from) throw bad('The two stops must appear in travel order on the route');
  const stage = Math.max(1, route.stops[to].fareStageFromStart - route.stops[from].fareStageFromStart);
  const matching = tables.filter((table) => table.serviceType === route.serviceType);
  const table = matching.find(({ operator }) => operator === route.operator) ?? matching.find(({ operator }) => !operator);
  const row = table?.stages.find((item) => item.stage === stage);
  if (!row) return null;
  return { stage, fareLkr: row.fareLkr, ...fareContext(table) };
}

export async function orderedStops(route) {
  const stops = await Stop.find({ _id: { $in: route.stops.map(({ stopId }) => stopId) } }).lean();
  const byId = new Map(stops.map((stop) => [String(stop._id), stop]));
  return route.stops.map((entry) => ({ ...entry, stop: byId.get(String(entry.stopId)) ?? null }));
}

async function resolveStops(input, language) {
  const text = string(input, 'stop, town, or landmark', 80);
  if (/^[\da-f]{24}$/i.test(text)) return (await Stop.find({ _id: id(text), isActive: true }).lean()).map(({ _id }) => _id);
  const match = search(text);
  const active = await Stop.find({
    isActive: true, $or: [{ [`name.${language}`]: match }, ...languages.filter((lang) => lang !== language)
      .map((lang) => ({ [`name.${lang}`]: match })), { aliases: match }, { district: match }]
  }).sort({ _id: 1 }).limit(30).lean();
  const normalized = text.normalize('NFKC').toLowerCase();
  const exact = active.filter((stop) => [...Object.values(stop.name), ...stop.aliases]
    .some((value) => value.normalize('NFKC').toLowerCase() === normalized));
  return (exact.length ? exact : active).map(({ _id }) => _id);
}

export function findPaths(routes, origins, destinations, via = [], { maxLegs = 3, maxResults = 10 } = {}) {
  const destinationsSet = new Set(destinations.map(String));
  const viaSet = new Set(via.map(String));
  const byStop = new Map();
  for (const route of routes) {
    route.stops.forEach(({ stopId }, index) => {
      const key = String(stopId);
      if (!byStop.has(key)) byStop.set(key, []);
      byStop.get(key).push({ route, index });
    });
  }
  const results = [];
  const queue = origins.map((start) => ({ start: String(start), legs: [], visited: new Set([String(start)]),
    viaSeen: !viaSet.size || viaSet.has(String(start)) }));
  const seen = new Set();
  for (let cursor = 0; cursor < queue.length && cursor < 4000 && results.length < maxResults; cursor++) {
    const { start, legs, visited, viaSeen } = queue[cursor];
    for (const { route, index } of byStop.get(start) ?? []) {
      if (legs.some((leg) => same(leg.routeId, route._id))) continue;
      let passedVia = viaSeen;
      for (let end = index + 1; end < route.stops.length; end++) {
        const alight = String(route.stops[end].stopId);
        passedVia ||= viaSet.has(alight);
        if (visited.has(alight)) continue;
        const path = [...legs, { routeId: route._id, boardStopId: start, alightStopId: alight, from: index, to: end }];
        if (destinationsSet.has(alight) && passedVia) {
          const key = path.map((leg) => `${leg.routeId}:${leg.boardStopId}:${leg.alightStopId}`).join('|');
          if (!seen.has(key)) {
            seen.add(key);
            results.push(path);
            if (results.length >= maxResults) return results;
          }
        } else if (path.length < maxLegs && (byStop.get(alight)?.length ?? 0) > 1 && queue.length < 4000) {
          queue.push({ start: alight, legs: path, viaSeen: passedVia, visited: new Set([...visited, alight]) });
        }
      }
    }
  }
  return results;
}

export function legMinutes(route, from, to) {
  const stops = route.stops;
  const distance = stops[to].distanceFromStartKm - stops[from].distanceFromStartKm;
  const fullDistance = stops.at(-1).distanceFromStartKm - stops[0].distanceFromStartKm;
  return Math.max(1, Math.round(route.estimatedDurationMinutes *
    (fullDistance > 0 ? distance / fullDistance : (to - from) / (stops.length - 1))));
}

export function describePath(path, routeMap, tables) {
  const legs = path.map(({ routeId, boardStopId, alightStopId, from, to }) => {
    const route = routeMap.get(String(routeId));
    return { routeId, routeNumber: route.routeNumber, boardStopId, alightStopId,
      estimateMinutes: legMinutes(route, from, to),
      fare: calculateFare(route, boardStopId, alightStopId, tables), isExample: Boolean(route.isExample) };
  });
  return {
    legs, transferStopIds: legs.slice(0, -1).map(({ alightStopId }) => alightStopId),
    estimateMinutes: legs.reduce((total, leg) => total + leg.estimateMinutes, 0),
    fareLkr: legs.every(({ fare }) => fare) ? legs.reduce((total, { fare }) => total + fare.fareLkr, 0) : null,
    currency: 'LKR', isEstimate: true
  };
}

export async function journeySearch({ origin, destination, via, language = 'en' }) {
  oneOf(language, languages, 'language');
  const [origins, destinations, vias, routes, tables] = await Promise.all([
    resolveStops(origin, language), resolveStops(destination, language),
    via === undefined ? [] : resolveStops(via, language),
    Route.find({ isActive: true }).sort({ _id: 1 }).lean(), fareTables(new Date())
  ]);
  if (!origins.length || !destinations.length || (via !== undefined && !vias.length)) return { journeys: [] };
  const inactive = new Set((await Stop.find({ isActive: false }).select('_id').lean()).map(({ _id }) => String(_id)));
  const travelRoutes = routes.map((route) => ({
    ...route, stops: route.stops.filter(({ stopId }) => !inactive.has(String(stopId)))
  })).filter(({ stops }) => stops.length >= 2);
  const routeMap = new Map(travelRoutes.map((route) => [String(route._id), route]));
  return { journeys: findPaths(travelRoutes, origins, destinations, vias).map((path) => describePath(path, routeMap, tables)) };
}

export async function materializeTrips(now = new Date(), routeId) {
  const schedules = await Schedule.find({ isActive: true, ...(routeId && { routeId }) }).lean();
  const days = [-1, 0, 1].map((offset) => nextDay(localDay(now), offset));
  const writes = days.flatMap((day) => schedules.filter((schedule) => schedule.operatingDays.includes(weekday(day)))
    .map((schedule) => {
      const filter = { scheduleId: schedule._id, scheduledDepartureAt: localInstant(day, schedule.departureTime) };
      return { updateOne: { filter, update: { $setOnInsert: {
        ...filter, routeId: schedule.routeId, busId: schedule.busId,
        departureStatus: 'scheduled', isActive: true, isExample: schedule.isExample
      } }, upsert: true, timestamps: false } };
    }));
  for (const write of writes) {
    write.updateOne.update.$setOnInsert.createdAt = now;
    write.updateOne.update.$setOnInsert.updatedAt = now;
  }
  if (writes.length) {
    try {
      await ScheduledTrip.bulkWrite(writes, { ordered: false });
    } catch (error) {
      if (!error.writeErrors?.length || error.writeErrors.some(({ code }) => code !== 11000)) throw error;
    }
  }
}

export async function validateTransportReferences(input) {
  const [bus, route] = await Promise.all([
    input.busId === undefined ? null : Bus.findById(id(input.busId, 'busId')).lean(),
    input.routeId === undefined ? null : Route.findById(id(input.routeId, 'routeId')).lean()
  ]);
  if (input.busId !== undefined && !bus) throw missing('Bus');
  if (input.routeId !== undefined && !route) throw missing('Route');
  if (bus && route && !same(bus.routeId, route._id)) throw conflict('The bus is assigned to a different route');
  return { bus, route, routeId: route?._id ?? bus?.routeId };
}
