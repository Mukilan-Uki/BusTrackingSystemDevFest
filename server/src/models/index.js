import mongoose from 'mongoose';

export const roles = ['passenger', 'driver', 'conductor', 'authority', 'admin'];
export const languages = ['en', 'si', 'ta'];
export const serviceTypes = ['sltb', 'private', 'semi_luxury', 'luxury', 'expressway', 'other'];
export const statuses = ['active', 'delayed', 'stopped', 'breakdown', 'offline', 'short_turned'];
export const crowdLevels = ['low', 'moderate', 'crowded'];
export const gpsSources = ['driver', 'conductor', 'passenger_copilot', 'simulator', 'admin'];
export const severities = ['low', 'medium', 'high', 'critical'];
export const incidentTypes = ['breakdown', 'overcrowding', 'delay', 'route_deviation', 'unsafe_driving',
  'gps_loss', 'halt_dwell', 'short_turn', 'last_bus_risk', 'flood', 'landslide', 'road_closure', 'traffic', 'strike', 'other'];
export const incidentStatuses = ['open', 'acknowledged', 'investigating', 'resolved', 'rejected'];
export const hazardTypes = ['flood', 'landslide', 'road_closure', 'heavy_rain', 'other'];
export const departureStatuses = ['scheduled', 'departed', 'cancelled', 'unknown'];
export const departureSources = ['driver', 'conductor', 'gps_rule', 'authority', 'simulator'];
export const weekdays = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
export const events = ['bus:location', 'bus:verification', 'bus:status', 'bus:occupancy', 'bus:eta',
  'incident:new', 'incident:updated', 'crowding:updated', 'hazard:new', 'hazard:cleared', 'rescue:risk', 'rescue:options'];

const { Schema } = mongoose;
const nested = (fields) => new Schema(fields, { _id: false, strict: 'throw' });
const ref = (model, required = false) => ({ type: Schema.Types.ObjectId, ref: model, required });
const str = (required = false, maxlength = 160) => ({ type: String, required, trim: true, maxlength });
const choice = (values, fallback) => ({ type: String, enum: values, required: true, default: fallback });
const number = (min = 0, max = Infinity, required = true) => ({ type: Number, min, max, required });
const integer = (min = 0, max = Infinity, required = true) => ({
  ...number(min, max, required), validate: Number.isInteger
});
const date = (required = false) => ({ type: Date, required });
const active = { type: Boolean, default: true };
const example = { type: Boolean, default: false };
export const validCoordinates = (value) => Array.isArray(value) && value.length === 2 &&
  value.every(Number.isFinite) && Math.abs(value[0]) <= 180 && Math.abs(value[1]) <= 90;

const point = nested({
  type: choice(['Point'], 'Point'),
  coordinates: { type: [Number], required: true, validate: validCoordinates }
});
const make = (name, fields, indexes = []) => {
  const schema = new Schema(fields, { timestamps: true, strict: 'throw', versionKey: false });
  for (const [keys, options] of indexes) schema.index(keys, options);
  return mongoose.model(name, schema);
};

export const User = make('User', {
  name: str(true), email: { ...str(true, 254), lowercase: true, unique: true },
  passwordHash: { ...str(true), select: false }, role: choice(roles, 'passenger'),
  preferredLanguage: choice(languages, 'en'), isActive: active, lastLoginAt: date()
});
const stopNames = nested(Object.fromEntries(languages.map((lang) => [lang, str(true)])));
export const Stop = make('Stop', {
  name: { type: stopNames, required: true }, location: { type: point, required: true },
  aliases: [str()], district: str(true), province: str(true), isActive: active, isExample: example
}, [[{ location: '2dsphere' }], [{ 'name.en': 1 }], [{ 'name.si': 1 }], [{ 'name.ta': 1 }], [{ aliases: 1 }]]);
export const Route = make('Route', {
  routeNumber: str(true), name: str(true), operator: str(true), province: str(true), district: str(true),
  serviceType: choice(serviceTypes), isActive: active, isExample: example,
  stops: { type: [nested({
    stopId: ref('Stop', true), sequence: integer(), distanceFromStartKm: number(), fareStageFromStart: integer()
  })], required: true, validate: {
    validator: (stops) => stops.length >= 2 && stops.length <= 300 &&
      new Set(stops.map((stop) => String(stop.stopId))).size === stops.length &&
      stops.every((stop, index) => !index || (stop.sequence > stops[index - 1].sequence &&
        stop.distanceFromStartKm >= stops[index - 1].distanceFromStartKm &&
        stop.fareStageFromStart >= stops[index - 1].fareStageFromStart)),
    message: 'Stops must be unique and ordered with nondecreasing distances and fare stages'
  } },
  polyline: { type: [[Number]], validate: (line) => line.length <= 10000 &&
    (line.length === 0 || (line.length >= 2 && line.every(validCoordinates))) },
  estimatedDurationMinutes: integer(1, 1440)
}, [[{ routeNumber: 1 }], [{ name: 1 }], [{ 'stops.stopId': 1 }]]);
export const Bus = make('Bus', {
  busNumber: { ...str(true), uppercase: true, unique: true },
  registrationNumber: { ...str(true), uppercase: true, unique: true },
  operator: str(true), routeId: ref('Route', true), driverId: ref('User'), conductorId: ref('User'),
  conductorGpsEnabled: { type: Boolean, default: false }, capacity: integer(1, 500),
  currentStatus: choice(statuses, 'offline'), crowdLevel: choice([...crowdLevels, 'unknown'], 'unknown'),
  availableSeats: integer(0, 500, false), latestLocation: point, speedKmh: number(0, 130, false),
  heading: number(0, 359.99, false), locationRecordedAt: date(), locationSource: { type: String, enum: gpsSources },
  isSimulation: example, isExample: example
}, [[{ routeId: 1 }], [{ latestLocation: '2dsphere' }]]);
export const GPSLog = make('GPSLog', {
  busId: ref('Bus', true), routeId: ref('Route', true), location: { type: point, required: true },
  pingId: str(true, 100), speedKmh: number(0, 130, false), heading: number(0, 359.99, false),
  recordedAt: date(true), receivedAt: date(true), source: choice(gpsSources), isSimulation: example,
  contributorId: ref('User')
}, [[{ busId: 1, pingId: 1 }, { unique: true }], [{ busId: 1, recordedAt: -1 }], [{ routeId: 1, recordedAt: -1 }]]);
export const Incident = make('Incident', {
  busId: ref('Bus'), routeId: ref('Route'), reportedBy: ref('User'), assignedTo: ref('User'),
  scheduledTripId: ref('ScheduledTrip'), feedbackId: ref('ServiceFeedback'),
  dedupeKey: str(false, 240), type: choice(incidentTypes), description: str(true, 2000),
  source: choice(['passenger', 'driver', 'conductor', 'authority', 'weather_api', 'system']),
  severity: choice(severities, 'low'), location: point, status: choice(incidentStatuses, 'open'),
  aiSummary: str(false, 2000), resolutionNotes: str(false, 2000), resolvedAt: date(),
  signalStatus: { type: String, enum: ['unverified', 'confirmed', 'predicted_risk', 'timetable_only', 'unknown'] },
  isSimulation: example, isExample: example
}, [[{ dedupeKey: 1 }, { sparse: true, unique: true }], [{ status: 1, createdAt: -1 }],
  [{ busId: 1, createdAt: -1 }], [{ feedbackId: 1 }, { sparse: true, unique: true }]]);
export const CrowdReport = make('CrowdReport', {
  busId: ref('Bus', true), routeId: ref('Route'), reportedBy: ref('User'),
  level: choice(crowdLevels), source: choice(['passenger', 'driver', 'conductor', 'system', 'ai_camera']), expiresAt: date(true)
}, [[{ busId: 1, expiresAt: 1 }], [{ expiresAt: 1 }, { expireAfterSeconds: 0 }]]);
export const Schedule = make('Schedule', {
  routeId: ref('Route', true), busId: ref('Bus'), departureTime: {
    ...str(true, 5), match: /^(?:[01]\d|2[0-3]):[0-5]\d$/
  },
  operatingDays: { type: [{ type: String, enum: weekdays }], validate: (days) =>
    days.length > 0 && new Set(days).size === days.length },
  tripOrder: integer(), estimatedDurationMinutes: integer(1, 1440), isActive: active, isExample: example
}, [[{ routeId: 1, isActive: 1 }]]);
export const ScheduledTrip = make('ScheduledTrip', {
  scheduleId: ref('Schedule', true), routeId: ref('Route', true), busId: ref('Bus'),
  scheduledDepartureAt: date(true), actualDepartureAt: date(), departureStatus: choice(departureStatuses, 'scheduled'),
  departureSource: { type: String, enum: departureSources }, lastVerifiedAt: date(),
  isExample: example, isSimulation: example, isActive: active
}, [[{ routeId: 1, scheduledDepartureAt: 1 }], [{ scheduleId: 1, scheduledDepartureAt: 1 }, { unique: true }],
  [{ busId: 1, scheduledDepartureAt: 1 }]]);
export const FareTable = make('FareTable', {
  serviceType: choice(serviceTypes), operator: str(), currency: choice(['LKR'], 'LKR'),
  stages: { type: [nested({ stage: integer(1), fareLkr: number() })], validate: (stages) =>
    stages.length > 0 && stages.length <= 300 && new Set(stages.map(({ stage }) => stage)).size === stages.length },
  effectiveFrom: date(true), effectiveTo: date(), sourceLabel: str(true),
  isOfficial: example, isExample: example
}, [[{ serviceType: 1, effectiveFrom: -1 }]]);
export const HaltCheckIn = make('HaltCheckIn', {
  stopId: ref('Stop', true), routeId: ref('Route'), userId: ref('User'), sessionHash: { ...str(), select: false },
  identityKey: { ...str(true), select: false }, expiresAt: date(true), rescueOptIn: example
}, [[{ stopId: 1, expiresAt: 1 }], [{ expiresAt: 1 }, { expireAfterSeconds: 0 }],
  [{ stopId: 1, identityKey: 1 }, { unique: true }]]);
export const AlertSubscription = make('AlertSubscription', {
  userId: ref('User', true), routeId: ref('Route'), busId: ref('Bus'), stopId: ref('Stop'),
  eventTypes: { type: [{ type: String, enum: events }], validate: (items) =>
    items.length > 0 && new Set(items).size === items.length },
  isActive: active
}, [[{ userId: 1, isActive: 1 }]]);
export const ServiceFeedback = make('ServiceFeedback', {
  busId: ref('Bus'), routeId: ref('Route'), reportedBy: ref('User', true),
  rating: integer(1, 5), comment: str(false, 2000), status: choice(['open', 'reviewed', 'closed'], 'open')
}, [[{ status: 1, createdAt: -1 }]]);
export const RouteHazard = make('RouteHazard', {
  type: choice(hazardTypes), routeId: ref('Route'), location: { type: point, required: true },
  severity: choice(severities), source: choice(['weather_api', 'passenger', 'driver', 'authority', 'system']),
  description: str(true, 2000), observedAt: date(true), expiresAt: date(true),
  status: choice(['active', 'cleared', 'unverified'], 'unverified'), dedupeKey: str()
}, [[{ routeId: 1, status: 1, expiresAt: 1 }], [{ location: '2dsphere' }],
  [{ dedupeKey: 1 }, { sparse: true, unique: true }]]);
const leg = nested({ routeId: ref('Route', true), boardStopId: ref('Stop', true), alightStopId: ref('Stop', true) });
export const RescuePlan = make('RescuePlan', {
  incidentId: ref('Incident', true), originStopId: ref('Stop', true), destinationStopId: ref('Stop', true),
  expiresAt: date(true), options: [nested({
    legs: [leg], estimateMinutes: number(), fareLkr: number(0, Infinity, false), sourceConfidence: str(true)
  })]
}, [[{ incidentId: 1, originStopId: 1, destinationStopId: 1 }, { unique: true }],
  [{ expiresAt: 1 }, { expireAfterSeconds: 0 }]]);
