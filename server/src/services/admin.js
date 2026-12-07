import { Bus, FareTable, Route, Schedule, ScheduledTrip, Stop, User, languages, serviceTypes, weekdays } from '../models/index.js';
import { transaction } from '../config/transaction.js';
import { bad, bool, conflict, fields, id, location, missing, numeric, oneOf, string, timestamp } from '../middleware/http.js';
import { localDay, localInstant, nextDay, weekday } from '../utils/time.js';

const baseText = (keys) => Object.fromEntries(keys.map((key) => [key, (value) => string(value, key)]));
const bools = (...keys) => Object.fromEntries(keys.map((key) => [key, (value) => bool(value, key)]));
const ref = (key, nullable = false) => (value) => nullable && value === null ? null : id(value, key);
const array = (items, label, min, max, transform) => {
  if (!Array.isArray(items) || items.length < min || items.length > max) throw bad(`Invalid ${label}`);
  return items.map(transform);
};

const resources = {
  buses: { model: Bus, required: ['busNumber', 'registrationNumber', 'operator', 'routeId', 'capacity'], validators: {
    ...baseText(['busNumber', 'registrationNumber', 'operator']), routeId: ref('routeId'), driverId: ref('driverId', true),
    conductorId: ref('conductorId', true), ...bools('conductorGpsEnabled', 'isExample'),
    capacity: (value) => numeric(value, 'capacity', 1, 500, true)
  } },
  routes: { model: Route, required: ['routeNumber', 'name', 'operator', 'province', 'district', 'serviceType', 'stops',
    'estimatedDurationMinutes'], validators: {
    ...baseText(['routeNumber', 'name', 'operator', 'province', 'district']), ...bools('isActive', 'isExample'),
    serviceType: (value) => oneOf(value, serviceTypes, 'serviceType'),
    estimatedDurationMinutes: (value) => numeric(value, 'estimatedDurationMinutes', 1, 1440, true),
    polyline: (value) => array(value, 'polyline', 0, 10000, (coords) => location({ type: 'Point', coordinates: coords }).coordinates),
    stops: (value) => array(value, 'stops', 2, 300, (stop) => {
      const keys = ['stopId', 'sequence', 'distanceFromStartKm', 'fareStageFromStart'];
      fields(stop, keys, keys);
      return { stopId: id(stop.stopId, 'stopId'), sequence: numeric(stop.sequence, 'sequence', 0, 10000, true),
        distanceFromStartKm: numeric(stop.distanceFromStartKm, 'distanceFromStartKm', 0, 10000),
        fareStageFromStart: numeric(stop.fareStageFromStart, 'fareStageFromStart', 0, 10000, true) };
    })
  } },
  stops: { model: Stop, required: ['name', 'location', 'province', 'district'], validators: {
    ...baseText(['province', 'district']), ...bools('isActive', 'isExample'), location,
    aliases: (value) => array(value, 'aliases', 0, 50, (alias) => string(alias, 'alias')),
    name: (value) => {
      fields(value, languages, languages);
      return Object.fromEntries(languages.map((key) => [key, string(value[key], key)]));
    }
  } },
  schedules: { model: Schedule, required: ['routeId', 'departureTime', 'operatingDays', 'tripOrder',
    'estimatedDurationMinutes'], validators: {
    routeId: ref('routeId'), busId: ref('busId', true), ...bools('isActive', 'isExample'),
    departureTime: (value) => string(value, 'departureTime', 5),
    operatingDays: (value) => array(value, 'operatingDays', 1, 7, (day) => oneOf(day, weekdays, 'operating day')),
    tripOrder: (value) => numeric(value, 'tripOrder', 0, 10000, true),
    estimatedDurationMinutes: (value) => numeric(value, 'estimatedDurationMinutes', 1, 1440, true)
  } },
  fares: { model: FareTable, required: ['serviceType', 'sourceLabel', 'stages', 'effectiveFrom'], validators: {
    serviceType: (value) => oneOf(value, serviceTypes, 'serviceType'), ...baseText(['sourceLabel']),
    operator: (value) => value === null ? null : string(value, 'operator'),
    ...bools('isOfficial', 'isExample'), currency: (value) => oneOf(value, ['LKR'], 'currency'),
    effectiveFrom: (value) => timestamp(value, 'effectiveFrom'),
    effectiveTo: (value) => value === null ? null : timestamp(value, 'effectiveTo'),
    stages: (value) => array(value, 'stages', 1, 300, (row) => {
      fields(row, ['stage', 'fareLkr'], ['stage', 'fareLkr']);
      return { stage: numeric(row.stage, 'stage', 1, 10000, true), fareLkr: numeric(row.fareLkr, 'fareLkr', 0, 100000) };
    })
  } }
};
export const adminResources = Object.keys(resources);

async function verify(model, filter, session) {
  if (!await model.exists(filter).session(session)) throw missing(model.modelName);
}

async function validateResource(resource, item, session) {
  if (resource === 'buses') {
    await verify(Route, { _id: item.routeId, isActive: true }, session);
    if (item.driverId) await verify(User, { _id: item.driverId, role: 'driver', isActive: true }, session);
    if (item.conductorId) await verify(User, { _id: item.conductorId, role: 'conductor', isActive: true }, session);
    if (item.conductorGpsEnabled && !item.conductorId) throw bad('Assign a conductor before enabling conductor GPS');
    if (item.availableSeats > item.capacity) item.availableSeats = undefined;
  } else if (resource === 'routes') {
    const count = await Stop.countDocuments({ _id: { $in: item.stops.map(({ stopId }) => stopId) }, isActive: true }).session(session);
    if (count !== new Set(item.stops.map(({ stopId }) => String(stopId))).size) throw missing('Active route stop');
  } else if (resource === 'schedules') {
    await verify(Route, { _id: item.routeId, ...(item.isActive && { isActive: true }) }, session);
    if (item.busId) await verify(Bus, { _id: item.busId, routeId: item.routeId }, session);
  } else if (resource === 'fares') {
    if (item.isOfficial && item.isExample) throw bad('Example fares cannot be designated official');
    if (item.effectiveTo && +item.effectiveTo <= +item.effectiveFrom) throw bad('Fare end must be after its effective start');
  }
}

async function refreshSchedule(schedule, session, now) {
  const next = [localDay(now), nextDay(localDay(now))].filter((day) =>
    schedule.isActive && schedule.operatingDays.includes(weekday(day))).map((day) => localInstant(day, schedule.departureTime))
    .filter((instant) => +instant >= +now);
  await ScheduledTrip.updateMany({ scheduleId: schedule._id, scheduledDepartureAt: { $gte: now, $nin: next },
    departureStatus: 'scheduled' }, { $set: { isActive: false } }, { session });
  for (const instant of next) {
    const filter = { scheduleId: schedule._id, scheduledDepartureAt: instant };
    const existing = await ScheduledTrip.findOne(filter).session(session);
    if (existing && existing.departureStatus !== 'scheduled') continue;
    const changes = { ...filter, routeId: schedule.routeId, busId: schedule.busId ?? null,
      isExample: schedule.isExample, isActive: true };
    if (existing) await ScheduledTrip.updateOne(filter, { $set: changes }, { session, runValidators: true });
    else await ScheduledTrip.create([changes], { session });
  }
}

export async function writeResource(resource, input, itemId) {
  const { model, validators, required } = resources[resource];
  fields(input, Object.keys(validators), itemId ? [] : required);
  if (!Object.keys(input).length) throw bad('No updates supplied');
  const changes = Object.fromEntries(Object.entries(input).map(([key, value]) => [key, validators[key](value)]));
  return transaction(async (session) => {
    const item = itemId ? await model.findById(id(itemId)).session(session) : new model();
    if (!item) throw missing(model.modelName);
    const previousRoute = String(item.routeId);
    item.set(changes);
    await validateResource(resource, item, session);
    if (resource === 'buses' && itemId && previousRoute !== String(item.routeId)) {
      const stillScheduled = await Schedule.exists({ busId: item._id, isActive: true }).session(session);
      if (stillScheduled) throw conflict('Update the future schedule assignment before moving this bus');
      item.set({
        latestLocation: undefined, speedKmh: undefined, heading: undefined, locationSource: undefined,
        locationRecordedAt: undefined, isSimulation: false, currentStatus: 'offline'
      });
    }
    await item.save({ session });
    if (resource === 'schedules') await refreshSchedule(item, session, new Date());
    return item.toObject();
  });
}
