import { Route, RouteHazard, Stop } from '../models/index.js';
import { project } from '../utils/geo.js';
import { minute } from '../utils/time.js';

export const ongoingHazards = (now = new Date()) => ({
  status: { $in: ['active', 'unverified'] }, expiresAt: { $gt: now }
});
const weatherCodes = new Set([65, 67, 82, 95, 96, 99]);

export function hazardView(item) {
  const { _id, type, location, routeId, severity, source, description, observedAt, expiresAt, status } = item;
  return { _id, type, location, routeId, severity, source, description, observedAt, expiresAt, status };
}

async function routeGeometry(routes) {
  const stops = await Stop.find({ _id: { $in: routes.flatMap((route) => route.stops.map(({ stopId }) => stopId)) } })
    .select('location').lean();
  const coordinates = new Map(stops.map((stop) => [String(stop._id), stop.location.coordinates]));
  return routes.map((route) => ({
    ...route, line: route.polyline?.length >= 2 ? route.polyline :
      route.stops.map(({ stopId }) => coordinates.get(String(stopId))).filter(Boolean)
  })).filter(({ line }) => line.length >= 2);
}

export async function routesNear(coordinates, routeId) {
  const routes = await Route.find({ isActive: true, ...(routeId && { _id: routeId }) }).lean();
  const enriched = await routeGeometry(routes);
  return enriched.filter(({ line }) => project(coordinates, line).distance <= 1)
    .sort((a, b) => project(coordinates, a.line).distance - project(coordinates, b.line).distance);
}

async function weatherAt(coordinates, fetchWeather, now) {
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({ latitude: coordinates[1], longitude: coordinates[0],
    current: 'weather_code,precipitation', timezone: 'UTC' });
  const response = await fetchWeather(url, { signal: AbortSignal.timeout(6000) });
  if (!response.ok) throw new Error('Weather service unavailable');
  const { current } = await response.json();
  if (!current || !Number.isFinite(current.weather_code) || !Number.isFinite(current.precipitation)) {
    throw new Error('Weather response invalid');
  }
  const time = typeof current.time === 'string' ? new Date(`${current.time}Z`) : new Date(NaN);
  if (!Number.isFinite(+time) || +now - +time > 60 * minute || +time > +now + 5 * minute) return null;
  return { time, heavy: weatherCodes.has(current.weather_code) || current.precipitation >= 3 };
}

export async function scanWeather(publish, fetchWeather = fetch, now = new Date()) {
  const routes = await routeGeometry(await Route.find({ isActive: true }).sort({ _id: 1 }).lean());
  const points = new Map();
  for (const { line } of routes) {
    for (const vertex of [line[0], line[Math.floor(line.length / 2)], line.at(-1)]) {
      const coordinates = vertex.map((number) => +number.toFixed(2));
      const key = coordinates.join(',');
      if (!points.has(key)) points.set(key, coordinates);
    }
  }
  // Sample a bounded, rotating set of weather grid cells per cycle.
  const cells = [...points];
  const batch = Math.ceil(cells.length / 20);
  const offset = batch ? Math.floor(+now / (15 * minute)) % batch * 20 : 0;
  for (const [key, coordinates] of cells.slice(offset, offset + 20)) {
    let observation;
    try {
      observation = await weatherAt(coordinates, fetchWeather, now);
    } catch {
      console.warn('Weather provider request failed');
      continue;
    }
    if (!observation) continue;
    for (const route of routes.filter(({ line }) => project(coordinates, line).distance <= 1)) {
      const dedupeKey = `weather:${route._id}:${key}`;
      if (!observation.heavy) {
        const cleared = await RouteHazard.findOneAndUpdate({ dedupeKey, status: 'active', observedAt: { $lt: observation.time } },
          { $set: { status: 'cleared' } }, { new: true });
        if (cleared) await publish('hazard:cleared', hazardView(cleared));
        continue;
      }
      const current = await RouteHazard.findOne({ dedupeKey }).lean();
      if (current && +current.observedAt >= +observation.time) continue;
      const changes = { type: 'heavy_rain', routeId: route._id, location: { type: 'Point', coordinates },
        severity: 'medium', source: 'weather_api', status: 'active', observedAt: observation.time,
        expiresAt: new Date(+observation.time + 45 * minute), description: 'Heavy rain indicated by Open-Meteo weather model' };
      let result;
      try {
        const filter = current ? { _id: current._id, observedAt: current.observedAt } : { dedupeKey };
        result = await RouteHazard.findOneAndUpdate(
          filter, { $set: changes, ...(current ? {} : { $setOnInsert: { dedupeKey } }) },
          { upsert: !current, new: true, runValidators: true }
        );
      } catch (error) {
        if (error.code === 11000) continue;
        throw error;
      }
      if (result && (!current || current.status === 'cleared' || +current.expiresAt <= +now)) {
        await publish('hazard:new', hazardView(result));
      }
    }
  }
}
