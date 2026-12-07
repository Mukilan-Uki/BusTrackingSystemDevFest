import { Bus, Route, Schedule, ScheduledTrip, Stop, languages, serviceTypes, statuses } from '../models/index.js';
import { bad, fields, forbidden, handle, id, list, missing, ok, oneOf, queryNumber, record, search, string, unauthorized } from '../middleware/http.js';
import { busLocation, calculateFare, fareTables, journeySearch, orderedStops, publicBus } from '../services/registry.js';
import { localDay, localInstant, nextDay } from '../utils/time.js';

export function proximity(query) {
  return {
    $geometry: { type: 'Point', coordinates: [
      queryNumber(query.lng, 'lng', -180, 180), queryNumber(query.lat, 'lat', -90, 90)
    ] },
    $maxDistance: (query.radiusKm === undefined ? 5 : queryNumber(query.radiusKm, 'radiusKm', 0.1, 50)) * 1000
  };
}

export function busFilters(query) {
  const filter = {};
  if (query.routeId !== undefined) filter.routeId = id(query.routeId, 'routeId');
  if (query.operator !== undefined) filter.operator = search(query.operator, 'operator');
  if (query.status !== undefined) filter.currentStatus = oneOf(query.status, statuses, 'status');
  if (query.q !== undefined) {
    const match = search(query.q);
    filter.$or = [{ busNumber: match }, { registrationNumber: match }, { operator: match }];
  }
  if (query.lat !== undefined || query.lng !== undefined || query.radiusKm !== undefined) {
    // $geoWithin allows stable pagination independent of distance ties.
    const near = proximity(query);
    filter.latestLocation = { $geoWithin: { $centerSphere: [near.$geometry.coordinates, near.$maxDistance / 6371000] } };
  }
  return filter;
}

export default function registryRoutes(router, { config, auth }) {
  const threshold = config.gpsLossSeconds;
  async function buses(res, input, filter, assignedUser) {
    const result = await list(Bus.find(filter), input, { busNumber: 1, _id: 1 });
    ok(res, { ...result, items: await Promise.all(result.items.map(async (bus) => ({
      ...await publicBus(bus, threshold),
      ...(assignedUser && { gpsSharingAllowed: assignedUser.role === 'driver' || bus.conductorGpsEnabled })
    }))) });
  }
  router.get('/buses', auth.optional, handle(async (req, res) => {
    const filter = busFilters(req.query);
    if (req.query.assigned === undefined) return buses(res, req.query, filter);
    if (req.query.assigned !== 'true') throw bad('Invalid assigned filter');
    if (!req.user) throw unauthorized();
    if (!['driver', 'conductor'].includes(req.user.role)) throw forbidden();
    const assignment = req.user.role === 'driver' ? 'driverId' : 'conductorId';
    return buses(res, req.query, { ...filter, [assignment]: req.user._id }, req.user);
  }));
  router.get('/buses/nearby', handle(async (req, res) => {
    proximity(req.query);
    return buses(res, req.query, busFilters(req.query));
  }));
  router.get('/buses/:id', handle(async (req, res) => ok(res, await publicBus(await record(Bus, req.params.id), threshold))));
  router.get('/buses/:id/location', handle(async (req, res) => ok(res, busLocation(await record(Bus, req.params.id), undefined, threshold))));
  router.get('/routes', handle(async (req, res) => {
    const filter = { isActive: true };
    if (req.query.q !== undefined) {
      const match = search(req.query.q);
      filter.$or = [{ routeNumber: match }, { name: match }, { operator: match }];
    }
    for (const key of ['province', 'district', 'operator']) {
      if (req.query[key] !== undefined) filter[key] = search(req.query[key], key);
    }
    if (req.query.serviceType !== undefined) filter.serviceType = oneOf(req.query.serviceType, serviceTypes, 'serviceType');
    ok(res, await list(Route.find(filter).select('-stops -polyline'), req.query, { routeNumber: 1, _id: 1 }));
  }));
  router.get('/journeys/search', handle(async (req, res) => {
    fields(req.query, ['origin', 'destination', 'via', 'language'], ['origin', 'destination']);
    ok(res, await journeySearch(req.query));
  }));
  router.get('/routes/:id', handle(async (req, res) => {
    const route = await record(Route, req.params.id, { isActive: true });
    ok(res, { ...route, stops: await orderedStops(route) });
  }));
  router.get('/routes/:id/buses', handle(async (req, res) => {
    const route = await record(Route, req.params.id, { isActive: true });
    return buses(res, req.query, { ...busFilters(req.query), routeId: route._id });
  }));
  router.get('/routes/:id/stops', handle(async (req, res) => {
    ok(res, await orderedStops(await record(Route, req.params.id, { isActive: true })));
  }));
  router.get('/routes/:id/schedules', handle(async (req, res) => {
    const route = await record(Route, req.params.id, { isActive: true });
    const day = req.query.date === undefined ? localDay() : string(req.query.date, 'date', 10);
    if (!/^\d{4}-\d\d-\d\d$/.test(day) || !Number.isFinite(+localInstant(day)) || localDay(localInstant(day)) !== day) {
      throw bad('Invalid local service date');
    }
    const filter = { routeId: route._id, isActive: true };
    if (req.query.busId !== undefined) filter.busId = id(req.query.busId, 'busId');
    const result = await list(Schedule.find(filter), req.query, { departureTime: 1, tripOrder: 1, _id: 1 });
    const trips = await ScheduledTrip.find({
      scheduleId: { $in: result.items.map(({ _id }) => _id) }, isActive: true,
      scheduledDepartureAt: { $gte: localInstant(day), $lt: localInstant(nextDay(day)) }
    }).lean();
    const bySchedule = new Map(trips.map((trip) => [String(trip.scheduleId), trip]));
    ok(res, { ...result, serviceDate: day, timeZone: 'Asia/Colombo', items: result.items.map((schedule) => {
      const trip = bySchedule.get(String(schedule._id)) ?? null;
      return { ...schedule, trip, verified: Boolean(trip?.lastVerifiedAt && !trip.isSimulation) };
    }) });
  }));
  router.get('/routes/:id/fare', handle(async (req, res) => {
    const route = await record(Route, req.params.id, { isActive: true });
    const fare = calculateFare(route, id(req.query.fromStopId, 'fromStopId'), id(req.query.toStopId, 'toStopId'), await fareTables(new Date()));
    if (!fare) throw missing('Effective fare');
    ok(res, fare);
  }));
  router.get('/stops', handle(async (req, res) => {
    const filter = { isActive: true };
    if (req.query.q !== undefined) {
      const match = search(req.query.q);
      filter.$or = [...languages.map((lang) => ({ [`name.${lang}`]: match })), { aliases: match }, { district: match }];
    }
    if (req.query.lat !== undefined || req.query.lng !== undefined || req.query.radiusKm !== undefined) {
      const { $geometry, $maxDistance } = proximity(req.query);
      filter.location = { $geoWithin: { $centerSphere: [$geometry.coordinates, $maxDistance / 6371000] } };
    }
    ok(res, await list(Stop.find(filter), req.query, { 'name.en': 1, _id: 1 }));
  }));
  router.get('/stops/:id', handle(async (req, res) => ok(res, await record(Stop, req.params.id, { isActive: true }))));
}
