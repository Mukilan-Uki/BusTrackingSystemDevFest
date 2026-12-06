import { Incident, RescuePlan, Route, ScheduledTrip } from '../models/index.js';
import { bad, conflict } from '../middleware/http.js';
import { localDay, localInstant, minute, nextDay } from '../utils/time.js';
import { describePath, fareTables, findPaths, legMinutes } from './registry.js';
import { incidentSummary, sameId } from './tracking.js';
import { waitingCount } from './passengers.js';

export const openStatuses = ['open', 'acknowledged', 'investigating'];

export async function monitorLastBus(config, publish, now = new Date()) {
  const day = localDay(now);
  const activeRoutes = await Route.find({ isActive: true }).select('stops.stopId').lean();
  const routeMap = new Map(activeRoutes.map((route) => [String(route._id), route]));
  const trips = await ScheduledTrip.aggregate([
    { $match: { isActive: true, routeId: { $in: activeRoutes.map(({ _id }) => _id) },
      scheduledDepartureAt: { $gte: localInstant(nextDay(day, -1)), $lt: localInstant(nextDay(day)) } } },
    { $sort: { scheduledDepartureAt: -1, _id: 1 } },
    { $group: {
      _id: { route: '$routeId', isExample: '$isExample', serviceDay: { $dateToString: {
        date: '$scheduledDepartureAt', timezone: 'Asia/Colombo', format: '%Y-%m-%d'
      } } },
      trip: { $first: '$$ROOT' }
    } }
  ]);
  const latestScope = new Set(trips.map(({ trip }) => String(trip._id)));
  await Incident.updateMany({ type: 'last_bus_risk', status: { $in: openStatuses },
    scheduledTripId: { $nin: [...latestScope] }, createdAt: { $lt: new Date(+now - 24 * 60 * minute) } },
  { $set: { status: 'resolved', resolvedAt: now, resolutionNotes: 'Service day ended' } });
  for (const { _id: { serviceDay }, trip } of trips) {
    if (+now < +localInstant(serviceDay, config.lastBusStart) ||
        +now - +trip.scheduledDepartureAt > 12 * 60 * minute) continue;
    const confirmed = trip.lastVerifiedAt && !trip.isSimulation;
    if (trip.departureStatus === 'departed' && confirmed) continue;
    const cancelled = trip.departureStatus === 'cancelled' && confirmed;
    if (!cancelled && +now - +trip.scheduledDepartureAt < config.lastBusGrace * minute) continue;
    const signalStatus = cancelled ? 'confirmed' : trip.departureStatus === 'unknown' ? 'unknown' :
      trip.isExample || !trip.busId ? 'timetable_only' : 'predicted_risk';
    const dedupeKey = `last_bus:${trip._id}`;
    const event = {
      busId: trip.busId, routeId: trip.routeId, scheduledTripId: trip._id,
      type: 'last_bus_risk', severity: cancelled ? 'high' : 'medium', source: 'system', signalStatus,
      isSimulation: Boolean(trip.isSimulation), isExample: Boolean(trip.isExample), description: cancelled ? 'Final departure was cancelled' :
        'Final departure lacks current verification'
    };
    let risk;
    try {
      risk = await Incident.findOneAndUpdate({ dedupeKey }, { $setOnInsert: { ...event, dedupeKey, status: 'open' } },
        { upsert: true, new: true, includeResultMetadata: true });
    } catch (error) {
      if (error.code === 11000) continue;
      throw error;
    }
    let item = risk.value;
    if (risk.lastErrorObject.updatedExisting) {
      if (item.signalStatus === signalStatus || !openStatuses.includes(item.status)) continue;
      item = await Incident.findOneAndUpdate({ _id: item._id, status: { $in: openStatuses } },
        { $set: event }, { new: true });
      if (!item) continue;
    }
    await publish('rescue:risk', { ...incidentSummary(item), stopIds: routeMap.get(String(trip.routeId)).stops.map(({ stopId }) => stopId) });
  }
}

function boardable(path, routes, trips, now) {
  let arrival = +now;
  for (const leg of path) {
    const route = routes.get(String(leg.routeId));
    const options = trips.get(String(leg.routeId)) ?? [];
    const boardOffset = leg.from ? legMinutes(route, 0, leg.from) * minute : 0;
    const after = options.map(({ actualDepartureAt }) => +actualDepartureAt + boardOffset)
      .filter((boardAt) => boardAt >= arrival).sort((a, b) => a - b);
    if (!after.length) return null;
    arrival = after[0] + legMinutes(route, leg.from, leg.to) * minute;
  }
  return Math.ceil((arrival - +now) / minute);
}

export async function rescueOptions(origin, destination, incidentId, publish, now = new Date()) {
  if (sameId(origin._id, destination._id)) throw bad('Origin and destination must differ');
  const affected = await Route.find({ isActive: true, 'stops.stopId': origin._id }).select('_id').lean();
  const incident = await Incident.findOne({
    ...(incidentId && { _id: incidentId }), type: 'last_bus_risk', status: { $in: openStatuses },
    routeId: { $in: affected.map(({ _id }) => _id) }, createdAt: { $gte: new Date(+now - 12 * 60 * minute) }
  }).sort({ createdAt: -1, _id: -1 }).lean();
  if (!incident) throw conflict('No active last-bus risk serves this origin');
  const latest = new Date(+now - 4 * 60 * minute);
  const services = await ScheduledTrip.find({
    _id: { $ne: incident.scheduledTripId }, isActive: true, isExample: false, isSimulation: false,
    departureStatus: 'departed', departureSource: { $in: ['driver', 'conductor', 'gps_rule', 'authority'] }, lastVerifiedAt: { $gte: latest }, actualDepartureAt: { $gte: latest, $lte: now }
  }).lean();
  const routeIds = [...new Set(services.map(({ routeId }) => String(routeId)))];
  const [routes, tables] = await Promise.all([
    Route.find({ _id: { $in: routeIds }, isActive: true, isExample: false }).sort({ _id: 1 }).lean(),
    fareTables(now)
  ]);
  const routeMap = new Map(routes.map((route) => [String(route._id), route]));
  const trips = new Map();
  for (const trip of services) {
    const key = String(trip.routeId);
    if (!trips.has(key)) trips.set(key, []);
    trips.get(key).push(trip);
  }
  const paths = findPaths(routes, [origin._id], [destination._id], [], { maxResults: 30 });
  const options = paths.flatMap((path) => {
    const estimateMinutes = boardable(path, routeMap, trips, now);
    if (estimateMinutes === null) return [];
    return [{ ...describePath(path, routeMap, tables), estimateMinutes, sourceConfidence: 'verified_departure' }];
  }).sort((a, b) => a.estimateMinutes - b.estimateMinutes).slice(0, 5);
  const expiresAt = new Date(+now + 5 * minute);
  const key = { incidentId: incident._id, originStopId: origin._id, destinationStopId: destination._id };
  const stored = options.map(({ legs, estimateMinutes, fareLkr, sourceConfidence }) => ({
    legs: legs.map(({ routeId, boardStopId, alightStopId }) => ({ routeId, boardStopId, alightStopId })),
    estimateMinutes, fareLkr: fareLkr ?? undefined, sourceConfidence
  }));
  const result = {
    ...key, expiresAt, options, waitingCount: await waitingCount(origin._id, incident.routeId, now)
  };
  if (stored.length) {
    try {
      await RescuePlan.findOneAndUpdate(key, { $set: { expiresAt, options: stored } }, { upsert: true, runValidators: true });
    } catch (error) {
      if (error.code !== 11000) throw error;
      await RescuePlan.updateOne(key, { $set: { expiresAt, options: stored } });
    }
    await publish('rescue:options', { ...result, routeId: incident.routeId, stopId: origin._id });
  }
  return result;
}
