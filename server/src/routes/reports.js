import { Bus, CrowdReport, Incident, Route, RouteHazard, ServiceFeedback, Stop, hazardTypes, incidentStatuses,
  incidentTypes, severities, crowdLevels } from '../models/index.js';
import { operations, reporters } from '../middleware/auth.js';
import { bad, conflict, fields, handle, id, limit, list, location, missing, numeric, ok, oneOf,
  record, string, windowFilter } from '../middleware/http.js';
import { incidentSummary } from '../services/tracking.js';
import { validateTransportReferences, crowdSnapshot } from '../services/registry.js';
import { hazardView, ongoingHazards, routesNear } from '../services/hazards.js';
import { openStatuses, rescueOptions } from '../services/rescue.js';
import { minute } from '../utils/time.js';
import { proximity } from './registry.js';

export function incidentFilter(query) {
  const filter = {};
  for (const key of ['busId', 'routeId']) if (query[key] !== undefined) filter[key] = id(query[key], key);
  if (query.type !== undefined) filter.type = oneOf(query.type, incidentTypes, 'type');
  if (query.status !== undefined) filter.status = oneOf(query.status, incidentStatuses, 'status');
  if (query.from !== undefined || query.to !== undefined) filter.createdAt = windowFilter(query);
  return filter;
}

export default function reportRoutes(router, { auth, publish }) {
  const submissionLimit = limit(minute, 20);
  router.post('/incidents', submissionLimit, auth.require(...reporters), handle(async (req, res) => {
    const input = fields(req.body, ['type', 'description', 'severity', 'busId', 'routeId', 'location'], ['type', 'description']);
    const { routeId } = await validateTransportReferences(input);
    const item = await Incident.create({
      busId: input.busId, routeId, reportedBy: req.user._id, type: oneOf(input.type, incidentTypes, 'type'),
      source: req.user.role, severity: oneOf(input.severity ?? 'low', severities, 'severity'),
      description: string(input.description, 'description', 2000), signalStatus: 'unverified',
      location: input.location === undefined ? undefined : location(input.location)
    });
    await publish('incident:new', incidentSummary(item));
    ok(res, item, 201);
  }));
  router.get('/incidents', auth.optional, handle(async (req, res) => {
    const result = await list(Incident.find(incidentFilter(req.query)).select('-dedupeKey'), req.query,
      { createdAt: -1, _id: -1 });
    ok(res, operations.includes(req.user?.role) ? result : { ...result, items: result.items.map(incidentSummary) });
  }));
  router.get('/incidents/:id', auth.optional, handle(async (req, res) => {
    const { dedupeKey, ...item } = await record(Incident, req.params.id);
    ok(res, operations.includes(req.user?.role) ? item : incidentSummary(item));
  }));
  router.patch('/incidents/:id/status', auth.require(...operations), handle(async (req, res) => {
    const input = fields(req.body, ['status', 'resolutionNotes', 'severity', 'type'], ['status']);
    const status = oneOf(input.status, incidentStatuses.filter((item) => item !== 'open'), 'status');
    const terminal = ['resolved', 'rejected'].includes(status);
    const changes = { status, assignedTo: req.user._id };
    if (input.resolutionNotes !== undefined || terminal) changes.resolutionNotes = string(input.resolutionNotes, 'resolutionNotes', 2000);
    if (input.severity !== undefined) changes.severity = oneOf(input.severity, severities, 'severity');
    if (input.type !== undefined) changes.type = oneOf(input.type, incidentTypes, 'type');
    if (terminal) changes.resolvedAt = new Date();
    const previous = await record(Incident, req.params.id);
    if (previous.signalStatus === 'unverified' && status !== 'rejected') changes.signalStatus = 'confirmed';
    const update = { $set: changes };
    if (terminal && previous.dedupeKey?.startsWith('bus:')) update.$unset = { dedupeKey: 1 };
    const item = await Incident.findOneAndUpdate({ _id: previous._id, updatedAt: previous.updatedAt },
      update, { new: true, runValidators: true }).select('-dedupeKey');
    if (!item) throw conflict('Incident changed during review; reload it and retry');
    await publish('incident:updated', incidentSummary(item));
    ok(res, item);
  }));
  router.post('/feedback', submissionLimit, auth.require(), handle(async (req, res) => {
    const input = fields(req.body, ['busId', 'routeId', 'rating', 'comment'], ['rating']);
    const { routeId } = await validateTransportReferences(input);
    ok(res, await ServiceFeedback.create({ ...input, routeId, reportedBy: req.user._id,
      rating: numeric(input.rating, 'rating', 1, 5, true),
      comment: input.comment === undefined ? undefined : string(input.comment, 'comment', 2000) }), 201);
  }));
  router.post('/crowd-reports', submissionLimit, auth.require(...reporters), handle(async (req, res) => {
    const input = fields(req.body, ['busId', 'routeId', 'level'], ['busId', 'level']);
    const { bus, routeId } = await validateTransportReferences(input);
    const level = oneOf(input.level, crowdLevels, 'level');
    const expiresAt = new Date(Date.now() + 20 * minute);
    const report = await CrowdReport.create({ busId: bus._id, routeId, level, expiresAt,
      reportedBy: req.user._id, source: req.user.role });
    const result = { busId: bus._id, routeId, ...await crowdSnapshot(bus) };
    await publish('crowding:updated', result);
    ok(res, { id: report._id, level, expiresAt, ...result }, 201);
  }));
  router.get('/routes/:id/hazards', handle(async (req, res) => {
    const route = await record(Route, req.params.id, { isActive: true });
    const result = await list(RouteHazard.find({ routeId: route._id, ...ongoingHazards() }), req.query,
      { observedAt: -1, _id: -1 });
    ok(res, { ...result, items: result.items.map(hazardView) });
  }));
  router.get('/hazards/nearby', handle(async (req, res) => {
    const stop = req.query.stopId === undefined ? null : await record(Stop, req.query.stopId, { isActive: true });
    if (stop && (req.query.lng !== undefined || req.query.lat !== undefined)) throw bad('Use a stop or coordinates');
    const input = stop ? { ...req.query, lng: String(stop.location.coordinates[0]), lat: String(stop.location.coordinates[1]) } : req.query;
    const { $geometry, $maxDistance } = proximity(input);
    const result = await list(RouteHazard.find({ ...ongoingHazards(),
      location: { $geoWithin: { $centerSphere: [$geometry.coordinates, $maxDistance / 6371000] } } }), req.query,
    { observedAt: -1, _id: -1 });
    ok(res, { ...result, items: result.items.map(hazardView) });
  }));
  router.post('/hazard-reports', submissionLimit, auth.require(...reporters, ...operations), handle(async (req, res) => {
    const input = fields(req.body, ['type', 'location', 'description', 'severity', 'routeId'], ['type', 'location', 'description']);
    const point = location(input.location);
    const routeId = input.routeId === undefined ? undefined : id(input.routeId, 'routeId');
    const routes = await routesNear(point.coordinates, routeId);
    if (routeId && !routes.length) throw conflict('Hazard is outside the selected route corridor');
    const now = new Date();
    const item = await RouteHazard.create({
      type: oneOf(input.type, hazardTypes, 'type'), location: point, routeId: routes[0]?._id,
      description: string(input.description, 'description', 2000), severity: oneOf(input.severity ?? 'low', severities, 'severity'),
      source: operations.includes(req.user.role) ? 'authority' : req.user.role === 'conductor' ? 'driver' : req.user.role,
      observedAt: now, expiresAt: new Date(+now + 120 * minute), status: 'unverified'
    });
    const hazard = hazardView(item);
    await publish('hazard:new', hazard);
    ok(res, hazard, 201);
  }));
  router.get('/rescue/risks', handle(async (req, res) => {
    const filter = { type: 'last_bus_risk', status: { $in: openStatuses },
      createdAt: { $gte: new Date(Date.now() - 12 * 60 * minute) } };
    if (req.query.routeId !== undefined) filter.routeId = id(req.query.routeId, 'routeId');
    if (req.query.stopId !== undefined) {
      const stop = await record(Stop, req.query.stopId, { isActive: true });
      const routes = await Route.find({ isActive: true, 'stops.stopId': stop._id, ...(filter.routeId && { _id: filter.routeId }) })
        .select('_id').lean();
      filter.routeId = { $in: routes.map(({ _id }) => _id) };
    }
    const result = await list(Incident.find(filter).select('-dedupeKey'), req.query, { createdAt: -1, _id: -1 });
    ok(res, { ...result, items: result.items.map((item) => ({
      ...incidentSummary(item), scheduledTripId: item.scheduledTripId
    })) });
  }));
  router.get('/rescue/options', limit(minute, 20), handle(async (req, res) => {
    const [origin, destination] = await Promise.all([
      record(Stop, id(req.query.originStopId, 'originStopId'), { isActive: true }),
      record(Stop, id(req.query.destinationStopId, 'destinationStopId'), { isActive: true })
    ]);
    const incidentId = req.query.incidentId === undefined ? undefined : id(req.query.incidentId, 'incidentId');
    const result = await rescueOptions(origin, destination, incidentId, publish);
    if (!result) throw missing('Rescue plan');
    ok(res, result);
  }));
}
