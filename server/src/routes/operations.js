import { Bus, Incident, RescuePlan, Route, RouteHazard, ScheduledTrip, ServiceFeedback, User, incidentTypes, roles,
  severities } from '../models/index.js';
import { transaction } from '../config/transaction.js';
import { operations, publicProfile } from '../middleware/auth.js';
import { bad, bool, conflict, fields, handle, id, limit, list, missing, ok, oneOf, record, search, string, windowFilter } from '../middleware/http.js';
import { adminResources, writeResource } from '../services/admin.js';
import { hazardView, ongoingHazards } from '../services/hazards.js';
import { openStatuses } from '../services/rescue.js';
import { incidentSummary } from '../services/tracking.js';
import { publicBus } from '../services/registry.js';
import { routeMetrics, verifiedDepartureMetrics } from '../services/metrics.js';
import { busFilters } from './registry.js';
import { incidentFilter } from './reports.js';
import { minute } from '../utils/time.js';

export default function operationRoutes(router, { config, auth, publish }) {
  const ops = auth.require(...operations);
  const admin = auth.require('admin');
  const writes = limit(minute, 60);
  router.get('/dashboard/overview', ops, handle(async (_req, res) => {
    const [fleet, incidents, activeHazards, openRisks] = await Promise.all([
      Bus.aggregate([{ $group: { _id: '$currentStatus', count: { $sum: 1 } } }]),
      Incident.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      RouteHazard.countDocuments(ongoingHazards()),
      Incident.countDocuments({ type: 'last_bus_risk', status: { $in: openStatuses } })
    ]);
    const counts = (rows) => Object.fromEntries(rows.map(({ _id, count }) => [_id, count]));
    ok(res, { fleet: counts(fleet), incidents: counts(incidents), activeHazards, openRisks });
  }));
  router.get('/dashboard/fleet', ops, handle(async (req, res) => {
    const page = await list(Bus.find(busFilters(req.query)), req.query, { busNumber: 1, _id: 1 });
    ok(res, { ...page, items: await Promise.all(page.items.map(async (bus) => ({
      ...await publicBus(bus, config.gpsLossSeconds), driverId: bus.driverId, conductorId: bus.conductorId,
      conductorGpsEnabled: bus.conductorGpsEnabled
    }))) });
  }));
  router.get('/dashboard/alerts', ops, handle(async (req, res) => ok(res, await list(Incident.find({
    ...incidentFilter(req.query), status: { $in: openStatuses }
  }).select('-dedupeKey'), req.query, { createdAt: -1, _id: -1 }))));
  router.get('/dashboard/analytics', ops, handle(async (req, res) => ok(res, await routeMetrics(req.query))));
  router.get('/dashboard/delays', ops, handle(async (req, res) => {
    const range = windowFilter(req.query);
    const filter = { scheduledDepartureAt: range };
    if (req.query.routeId !== undefined) filter.routeId = (await record(Route, req.query.routeId))._id;
    const [history, current] = await Promise.all([
      list(ScheduledTrip.find({ ...filter, isActive: true, departureStatus: 'departed',
        departureSource: { $in: ['driver', 'conductor', 'gps_rule', 'authority'] }, isSimulation: false, isExample: false,
        lastVerifiedAt: { $type: 'date' }, actualDepartureAt: { $type: 'date' },
        $expr: { $gt: ['$actualDepartureAt', '$scheduledDepartureAt'] }
      }), req.query, { scheduledDepartureAt: -1, _id: -1 }),
      list(Bus.find({ currentStatus: 'delayed', ...(filter.routeId && { routeId: filter.routeId }) })
        .select('busNumber routeId currentStatus isSimulation isExample'), req.query, { busNumber: 1, _id: 1 })
    ]);
    ok(res, { current, history: { ...history, items: history.items.map((trip) => ({
      ...trip, delayMinutes: Math.round((+trip.actualDepartureAt - +trip.scheduledDepartureAt) / minute)
    })) } });
  }));
  router.get('/dashboard/route-performance', ops, handle(async (req, res) => {
    const range = windowFilter(req.query);
    const page = await list(Route.find(req.query.routeId === undefined ? {} : { _id: id(req.query.routeId) })
      .select('routeNumber name isExample'), req.query, { routeNumber: 1, _id: 1 });
    const summary = await verifiedDepartureMetrics({
      routeId: { $in: page.items.map(({ _id }) => _id) }, scheduledDepartureAt: range
    });
    const byRoute = new Map(summary.map(({ _id, ...values }) => [String(_id), values]));
    ok(res, { ...page, items: page.items.map((route) => ({
      ...route, ...(byRoute.get(String(route._id)) ?? { verifiedDepartures: 0, delayedDepartures: 0, averageDelayMinutes: null })
    })) });
  }));
  router.get('/dashboard/rescue-risks', ops, handle(async (req, res) => {
    const page = await list(Incident.find({ ...incidentFilter(req.query), type: 'last_bus_risk',
      status: { $in: openStatuses } }).select('-dedupeKey'), req.query, { createdAt: -1, _id: -1 });
    const plans = await RescuePlan.find({ incidentId: { $in: page.items.map(({ _id }) => _id) },
      expiresAt: { $gt: new Date() } }).sort({ createdAt: -1, _id: -1 }).limit(200).lean();
    ok(res, { ...page, items: page.items.map((risk) => ({
      ...risk, plans: plans.filter(({ incidentId }) => String(incidentId) === String(risk._id))
    })) });
  }));
  router.get('/dashboard/hazards', ops, handle(async (req, res) => {
    const filter = ongoingHazards();
    if (req.query.routeId !== undefined) filter.routeId = id(req.query.routeId, 'routeId');
    const page = await list(RouteHazard.find(filter), req.query, { observedAt: -1, _id: -1 });
    ok(res, { ...page, items: page.items.map(hazardView) });
  }));
  router.patch('/dashboard/hazards/:id', writes, ops, handle(async (req, res) => {
    const input = fields(req.body, ['status', 'severity', 'description'], ['status']);
    const status = oneOf(input.status, ['active', 'cleared'], 'status');
    const changes = { status };
    if (input.severity !== undefined) changes.severity = oneOf(input.severity, severities, 'severity');
    if (input.description !== undefined) changes.description = string(input.description, 'description', 2000);
    const item = await RouteHazard.findByIdAndUpdate(id(req.params.id), { $set: changes }, { new: true, runValidators: true });
    if (!item) throw missing('Hazard');
    const hazard = hazardView(item);
    await publish(status === 'cleared' ? 'hazard:cleared' : 'hazard:new', hazard);
    ok(res, hazard);
  }));
  router.get('/dashboard/feedback', ops, handle(async (req, res) => {
    const filter = {};
    if (req.query.status !== undefined) filter.status = oneOf(req.query.status, ['open', 'reviewed', 'closed'], 'status');
    if (req.query.routeId !== undefined) filter.routeId = id(req.query.routeId, 'routeId');
    ok(res, await list(ServiceFeedback.find(filter), req.query, { createdAt: -1, _id: -1 }));
  }));
  router.patch('/dashboard/feedback/:id', writes, ops, handle(async (req, res) => {
    const input = fields(req.body, ['status', 'escalate'], ['status']);
    const status = oneOf(input.status, ['reviewed', 'closed'], 'status');
    if (input.escalate !== undefined) {
      fields(input.escalate, ['type', 'description', 'severity'], ['type', 'description']);
      oneOf(input.escalate.type, incidentTypes, 'type');
      string(input.escalate.description, 'description', 2000);
      if (input.escalate.severity !== undefined) oneOf(input.escalate.severity, severities, 'severity');
    }
    const result = await transaction(async (session) => {
      const feedback = await ServiceFeedback.findById(id(req.params.id)).session(session);
      if (!feedback) throw missing('Feedback');
      let incident = input.escalate && await Incident.findOne({ feedbackId: feedback._id }).session(session);
      const created = Boolean(input.escalate && !incident);
      await ServiceFeedback.updateOne({ _id: feedback._id }, { $set: { status, updatedAt: new Date() } }, { session });
      feedback.status = status;
      if (created) [incident] = await Incident.create([{
        ...input.escalate, feedbackId: feedback._id, busId: feedback.busId, routeId: feedback.routeId,
        reportedBy: feedback.reportedBy, assignedTo: req.user._id, source: 'authority', signalStatus: 'unverified'
      }], { session });
      return { feedback, incident, created };
    });
    if (result.created) await publish('incident:new', incidentSummary(result.incident));
    ok(res, { feedback: result.feedback, incidentId: result.incident?._id ?? null });
  }));
  for (const resource of adminResources) {
    router.post(`/admin/${resource}`, writes, admin, handle(async (req, res) => ok(res, await writeResource(resource, req.body), 201)));
    router.patch(`/admin/${resource}/:id`, writes, admin, handle(async (req, res) => {
      ok(res, await writeResource(resource, req.body, req.params.id));
    }));
  }
  router.get('/admin/users', admin, handle(async (req, res) => {
    const filter = {};
    if (req.query.q !== undefined) {
      const match = search(req.query.q);
      filter.$or = [{ name: match }, { email: match }];
    }
    if (req.query.role !== undefined) filter.role = oneOf(req.query.role, roles, 'role');
    if (req.query.isActive !== undefined) filter.isActive = oneOf(req.query.isActive, ['true', 'false'], 'isActive') === 'true';
    const page = await list(User.find(filter), req.query, { email: 1, _id: 1 });
    ok(res, { ...page, items: page.items.map(publicProfile) });
  }));
  router.patch('/admin/users/:id', writes, admin, handle(async (req, res) => {
    const input = fields(req.body, ['role', 'isActive']);
    if (!Object.keys(input).length) throw bad('No account changes supplied');
    if (input.role !== undefined) oneOf(input.role, roles, 'role');
    if (input.isActive !== undefined) bool(input.isActive, 'isActive');
    const target = id(req.params.id);
    if (String(req.user._id) === target && (input.role && input.role !== 'admin' || input.isActive === false)) {
      throw conflict('Use another administrator account to change your own permissions');
    }
    const user = await User.findByIdAndUpdate(target, { $set: input }, { new: true, runValidators: true });
    if (!user) throw missing('User');
    ok(res, publicProfile(user));
  }));
}
