import { transaction } from '../config/transaction.js';
import { AlertSubscription, Bus, CrowdReport, GPSLog, Route, Stop, crowdLevels, statuses } from '../models/index.js';
import { assertAssigned, operations, staff } from '../middleware/auth.js';
import { bad, fields, forbidden, handle, id, limit, list, missing, numeric, ok, oneOf, pagination, record, windowFilter } from '../middleware/http.js';
import { crowdSnapshot, verification } from '../services/registry.js';
import { busEta, haltArrivals, ingest, setSignal, updateDeparture } from '../services/tracking.js';
import { checkIn, currentAlerts, subscribe } from '../services/passengers.js';
import { minute } from '../utils/time.js';

export default function trackingRoutes(router, { config, auth, publish }) {
  const telemetryLimit = limit(minute, 120);
  const copilotLimit = limit(minute, 12);
  const checkInLimit = limit(minute, 12);
  router.get('/buses/:id/history', handle(async (req, res) => {
    const bus = await record(Bus, req.params.id);
    const page = await list(GPSLog.find({ busId: bus._id, recordedAt: windowFilter(req.query, 1) })
      .select('-contributorId -pingId'), req.query, { recordedAt: -1, _id: -1 });
    ok(res, { ...page, items: page.items.map((item) => ({
      ...item, ...verification({ locationRecordedAt: item.recordedAt, locationSource: item.source,
        isSimulation: item.isSimulation, isExample: bus.isExample }, undefined, config.gpsLossSeconds)
    })) });
  }));
  router.get('/buses/:id/eta', handle(async (req, res) => {
    const bus = await record(Bus, req.params.id);
    ok(res, await busEta(bus, await record(Route, bus.routeId, { isActive: true }), config));
  }));
  router.get('/buses/:id/crowding', handle(async (req, res) => ok(res, await crowdSnapshot(await record(Bus, req.params.id)))));
  router.post('/buses/:id/location', telemetryLimit, auth.require(...staff, 'admin'), handle(async (req, res) => {
    const simulator = req.user.role === 'admin';
    const result = await ingest({ busId: req.params.id, body: req.body, user: req.user, simulator, config, publish });
    ok(res, result, result.duplicate ? 200 : 201);
  }));
  router.post('/telemetry/copilot', copilotLimit, auth.require('passenger'), handle(async (req, res) => {
    const { busId, ...body } = fields(req.body,
      ['busId', 'consent', 'pingId', 'location', 'recordedAt', 'speedKmh', 'heading'], ['busId', 'consent']);
    const result = await ingest({ busId, body, user: req.user, config, publish });
    ok(res, result, result.duplicate ? 200 : 201);
  }));
  router.patch('/buses/:id/status', telemetryLimit, auth.require(...staff, ...operations), handle(async (req, res) => {
    fields(req.body, ['currentStatus'], ['currentStatus']);
    const currentStatus = oneOf(req.body.currentStatus, statuses, 'currentStatus');
    const bus = await transaction(async (session) => {
      const item = await Bus.findById(id(req.params.id)).session(session);
      if (!item) throw missing('Bus');
      assertAssigned(item, req.user);
      item.currentStatus = currentStatus;
      await item.save({ session });
      return item.toObject();
    });
    const result = { busId: bus._id, routeId: bus.routeId, currentStatus, isSimulation: bus.isSimulation };
    if (['breakdown', 'short_turned'].includes(currentStatus)) {
      await setSignal(bus, currentStatus === 'breakdown' ? 'breakdown' : 'short_turn', `Reported bus status: ${currentStatus}`, publish);
    }
    await publish('bus:status', result);
    ok(res, result);
  }));
  router.patch('/buses/:id/occupancy', telemetryLimit, auth.require(...staff, ...operations), handle(async (req, res) => {
    const { crowdLevel, availableSeats } = fields(req.body, ['crowdLevel', 'availableSeats'], ['crowdLevel']);
    oneOf(crowdLevel, crowdLevels, 'crowdLevel');
    const bus = await transaction(async (session) => {
      const item = await Bus.findById(id(req.params.id)).session(session);
      if (!item) throw missing('Bus');
      assertAssigned(item, req.user);
      if (availableSeats !== undefined) numeric(availableSeats, 'availableSeats', 0, item.capacity, true);
      item.set({ crowdLevel, availableSeats });
      await item.save({ session });
      await CrowdReport.create([{ busId: item._id, routeId: item.routeId, reportedBy: req.user._id,
        source: staff.includes(req.user.role) ? req.user.role : 'system', level: crowdLevel,
        expiresAt: new Date(Date.now() + 20 * minute) }], { session });
      return item.toObject();
    });
    const result = { busId: bus._id, routeId: bus.routeId, ...await crowdSnapshot(bus) };
    await publish('bus:occupancy', result);
    await publish('crowding:updated', result);
    ok(res, result);
  }));
  router.post('/trips/:id/departure', telemetryLimit, auth.require(...staff, ...operations), handle(async (req, res) => {
    const simulator = req.query.simulation === 'true';
    if (req.query.simulation !== undefined && !simulator) throw bad('Invalid simulation flag');
    if (simulator && (!config.simulatorEnabled || req.user.role !== 'admin')) throw forbidden();
    ok(res, await updateDeparture(req.params.id, req.body, { user: req.user, publish, simulator }));
  }));
  router.get('/stops/:id/arrivals', handle(async (req, res) => {
    const stop = await record(Stop, req.params.id, { isActive: true });
    const { page, limit: size, skip } = pagination(req.query);
    const arrivals = await haltArrivals(stop, config);
    ok(res, { arrivals: arrivals.slice(skip, skip + size), page, limit: size, hasMore: arrivals.length > skip + size });
  }));
  router.post('/stops/:id/check-ins', checkInLimit, auth.optional, handle(async (req, res) => {
    fields(req.body, ['routeId', 'rescueOptIn']);
    const result = await checkIn(req, await record(Stop, req.params.id, { isActive: true }), config);
    ok(res, result, 201);
  }));
  router.post('/rescue/opt-ins', checkInLimit, auth.require('passenger'), handle(async (req, res) => {
    fields(req.body, ['stopId', 'routeId', 'rescueOptIn'], ['stopId', 'rescueOptIn']);
    const result = await checkIn(req, await record(Stop, req.body.stopId, { isActive: true }), config, true);
    ok(res, result, 201);
  }));
  router.get('/alerts', auth.require('passenger'), handle(async (req, res) => {
    const { page, limit: size, skip } = pagination(req.query);
    const alerts = await currentAlerts(req.user._id);
    ok(res, { items: alerts.slice(skip, skip + size), page, limit: size, hasMore: alerts.length > skip + size });
  }));
  router.post('/alert-subscriptions', checkInLimit, auth.require('passenger'), handle(async (req, res) => {
    ok(res, await subscribe(req.user._id, req.body), 201);
  }));
  router.delete('/alert-subscriptions/:id', auth.require('passenger'), handle(async (req, res) => {
    const deleted = await AlertSubscription.findOneAndDelete({ _id: id(req.params.id), userId: req.user._id });
    if (!deleted) throw missing('Alert subscription');
    ok(res, { id: deleted._id, deleted: true });
  }));
}
