import { Bus, Incident, Route, ScheduledTrip } from '../models/index.js';
import { id, record, windowFilter } from '../middleware/http.js';
import { minute } from '../utils/time.js';

export async function routeMetrics(input) {
  const range = windowFilter(input);
  const routeId = input.routeId === undefined ? undefined : (await record(Route, id(input.routeId)))._id;
  const filter = routeId ? { routeId } : {};
  const [fleet, incidents, departures] = await Promise.all([
    Bus.aggregate([{ $match: filter }, { $group: { _id: '$currentStatus', count: { $sum: 1 } } }]),
    Incident.aggregate([{ $match: { ...filter, createdAt: range } },
      { $group: { _id: '$type', count: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
    ScheduledTrip.aggregate([{ $match: { ...filter, isActive: true, scheduledDepartureAt: range } },
      { $group: { _id: { status: '$departureStatus', isSimulation: '$isSimulation', isExample: '$isExample' }, count: { $sum: 1 } } }])
  ]);
  return { routeId: routeId ?? null, from: range.$gte, to: range.$lte,
    fleet: Object.fromEntries(fleet.map((row) => [row._id, row.count])),
    incidents: incidents.map(({ _id, count }) => ({ type: _id, count })),
    departures: departures.map(({ _id, count }) => ({ ..._id, count })) };
}

export function verifiedDepartureMetrics(filter) {
  return ScheduledTrip.aggregate([{ $match: { ...filter, isActive: true, departureStatus: 'departed',
    departureSource: { $in: ['driver', 'conductor', 'gps_rule', 'authority'] },
    isSimulation: false, isExample: false, lastVerifiedAt: { $type: 'date' }, actualDepartureAt: { $type: 'date' }
  } }, { $project: { routeId: 1, delayMinutes: {
    $divide: [{ $subtract: ['$actualDepartureAt', '$scheduledDepartureAt'] }, minute]
  } } }, { $group: {
    _id: '$routeId', verifiedDepartures: { $sum: 1 },
    delayedDepartures: { $sum: { $cond: [{ $gt: ['$delayMinutes', 0] }, 1, 0] } },
    averageDelayMinutes: { $avg: { $max: ['$delayMinutes', 0] } }
  } }, { $sort: { _id: 1 } }]);
}
