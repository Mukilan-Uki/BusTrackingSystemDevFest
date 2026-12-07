import { createHmac } from 'node:crypto';
import { AlertSubscription, Bus, HaltCheckIn, Incident, Route, RouteHazard, Stop, events } from '../models/index.js';
import { bad, bool, conflict, fields, forbidden, id, missing } from '../middleware/http.js';
import { incidentSummary } from './tracking.js';
import { validateTransportReferences } from './registry.js';
import { minute } from '../utils/time.js';

export async function waitingCount(stopId, routeId, now = new Date()) {
  const base = { stopId, expiresAt: { $gt: now }, rescueOptIn: true };
  return HaltCheckIn.countDocuments(routeId ? { ...base, $or: [{ routeId }, { routeId: null }] } : base);
}

export async function checkIn(req, stop, config, requireOptIn = false) {
  if (req.user && req.user.role !== 'passenger') throw forbidden();
  const { routeId, rescueOptIn = false } = req.body;
  bool(rescueOptIn, 'rescueOptIn');
  if (requireOptIn && !rescueOptIn) throw bad('Explicit rescue consent is required');
  const route = routeId === undefined ? null : await Route.findOne({
    _id: id(routeId, 'routeId'), isActive: true, 'stops.stopId': stop._id
  }).lean();
  if (routeId !== undefined && !route) throw conflict('Stop is outside the selected active route');
  const sessionHash = req.user ? undefined : createHmac('sha256', config.jwtSecret)
    .update(JSON.stringify([req.ip, req.get('user-agent')?.slice(0, 250) ?? ''])).digest('hex');
  const userId = req.user?._id;
  const identityKey = userId ? String(userId) : sessionHash;
  const expiresAt = new Date(Date.now() + 30 * minute);
  const scope = { stopId: stop._id, identityKey };
  const changes = { $set: { expiresAt, rescueOptIn, userId, sessionHash } };
  if (route) changes.$set.routeId = route._id;
  else changes.$unset = { routeId: 1 };
  try {
    await HaltCheckIn.findOneAndUpdate(scope, changes, { upsert: true, runValidators: true });
  } catch (error) {
    if (error.code !== 11000) throw error;
    await HaltCheckIn.updateOne(scope, changes, { runValidators: true });
  }
  return { stopId: stop._id, routeId: route?._id ?? null, expiresAt,
    rescueOptIn, waitingCount: await waitingCount(stop._id, route?._id), message: 'Your check-in was recorded.' };
}

export async function subscribe(userId, input) {
  fields(input, ['routeId', 'stopId', 'busId', 'eventTypes'], ['eventTypes']);
  const { bus, route } = await validateTransportReferences(input);
  const stop = input.stopId === undefined ? null : await Stop.findOne({
    _id: id(input.stopId, 'stopId'), isActive: true
  }).lean();
  if (input.stopId !== undefined && !stop) throw missing('Stop');
  if (!route && !bus && !stop) throw bad('Select at least one bus, route or stop');
  if (!Array.isArray(input.eventTypes) || !input.eventTypes.length ||
      new Set(input.eventTypes).size !== input.eventTypes.length ||
      input.eventTypes.some((event) => !events.includes(event))) throw bad('Invalid event types');
  return AlertSubscription.create({ ...input, userId });
}

export async function subscriptionTargets({ busId, routeId, stopId, stopIds = [] }) {
  const stops = [...stopIds];
  if (stopId) stops.push(stopId);
  if (routeId && !stops.length) {
    const route = await Route.findById(routeId).select('stops.stopId').lean();
    stops.push(...(route?.stops.map((stop) => stop.stopId) ?? []));
  }
  const targets = [];
  if (busId) targets.push({ busId });
  if (routeId) targets.push({ routeId });
  if (stops.length) targets.push({ stopId: { $in: stops } });
  return targets;
}

export async function currentAlerts(userId, now = new Date()) {
  const subscriptions = await AlertSubscription.find({ userId, isActive: true }).limit(200).lean();
  if (!subscriptions.length) return [];
  const stopIds = subscriptions.map(({ stopId }) => stopId).filter(Boolean);
  const stopRoutes = await Route.find({ isActive: true, 'stops.stopId': { $in: stopIds } }).select('stops.stopId').lean();
  const busIds = subscriptions.map(({ busId }) => busId).filter(Boolean);
  const buses = await Bus.find({ _id: { $in: busIds } }).select('routeId').lean();
  const routeIds = [...subscriptions.map(({ routeId }) => routeId).filter(Boolean),
    ...stopRoutes.map(({ _id }) => _id), ...buses.map(({ routeId }) => routeId)];
  const [incidents, hazards] = await Promise.all([
    Incident.find({ $or: [{ routeId: { $in: routeIds } }, { busId: { $in: busIds } }],
      status: { $in: ['open', 'acknowledged', 'investigating'] } }).sort({ updatedAt: -1, _id: -1 }).limit(200).lean(),
    RouteHazard.find({ routeId: { $in: routeIds }, expiresAt: { $gt: now }, status: { $in: ['active', 'unverified'] } })
      .select('-dedupeKey').sort({ observedAt: -1, _id: -1 }).limit(200).lean()
  ]);
  function matches(item, event) {
    const routes = stopRoutes.filter(({ _id }) => String(_id) === String(item.routeId));
    const itemStops = new Set(routes.flatMap(({ stops }) => stops.map(({ stopId }) => String(stopId))));
    return subscriptions.some((sub) => sub.eventTypes.includes(event) && (
      (sub.busId && (String(sub.busId) === String(item.busId) ||
        (!item.busId && buses.some((bus) => String(bus._id) === String(sub.busId) && String(bus.routeId) === String(item.routeId))))) ||
      (sub.routeId && String(sub.routeId) === String(item.routeId)) ||
      (sub.stopId && itemStops.has(String(sub.stopId)))
    ));
  }
  return [...incidents.flatMap((item) => {
    const relevant = item.type === 'last_bus_risk' ? ['rescue:risk', 'incident:new', 'incident:updated'] :
      ['incident:new', 'incident:updated'];
    const type = relevant.find((event) => matches(item, event));
    return type ? [{ type, ...incidentSummary(item) }] : [];
  }), ...hazards.filter((item) => matches(item, 'hazard:new')).map((item) => ({ ...item, hazardType: item.type, type: 'hazard:new' }))]
    .sort((a, b) => +b.updatedAt - +a.updatedAt || String(a._id).localeCompare(String(b._id))).slice(0, 100);
}
