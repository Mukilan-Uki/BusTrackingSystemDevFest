import { get, write, segment } from './http.js';

const path = (resource, id, end = '') => '/' + resource + '/' + segment(id) + end;
const read = (resource, id, end, params, signal) => get(path(resource, id, end), params, signal, true);

export const transport = {
  journeys: (params, signal) => get('/journeys/search', params, signal, true),
  buses: (params, signal) => get('/buses', params, signal, !params?.assigned),
  nearby: (params, signal) => get('/buses/nearby', params, signal, true),
  routes: (params, signal) => get('/routes', params, signal, true),
  stops: (params, signal) => get('/stops', params, signal, true),
  bus: (id, params, signal) => read('buses', id, '', params, signal),
  route: (id, params, signal) => read('routes', id, '', params, signal),
  stop: (id, params, signal) => read('stops', id, '', params, signal),
  routeBuses: (id, params, signal) => read('routes', id, '/buses', params, signal),
  routeStops: (id, params, signal) => read('routes', id, '/stops', params, signal),
  schedules: (id, params, signal) => read('routes', id, '/schedules', params, signal),
  fare: (id, params, signal) => read('routes', id, '/fare', params, signal),
  arrivals: (id, params, signal) => read('stops', id, '/arrivals', params, signal),
  location: (id, params, signal) => read('buses', id, '/location', params, signal),
  history: (id, params, signal) => read('buses', id, '/history', params, signal),
  eta: (id, params, signal) => read('buses', id, '/eta', params, signal),
  crowding: (id, params, signal) => read('buses', id, '/crowding', params, signal),
  ping: (id, data, signal) => write('post', path('buses', id, '/location'), data, { signal }),
  copilot: (id, data, signal) => write('post', '/telemetry/copilot', { ...data, busId: id }, { signal }),
  status: (id, data) => write('patch', path('buses', id, '/status'), data),
  occupancy: (id, data) => write('patch', path('buses', id, '/occupancy'), data),
  departure: (id, data) => write('post', path('trips', id, '/departure'), data)
};
