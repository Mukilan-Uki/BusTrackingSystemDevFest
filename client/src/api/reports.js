import { get, write, segment } from './http.js';

export const incidentTypes = ['breakdown', 'overcrowding', 'delay', 'route_deviation', 'unsafe_driving',
  'gps_loss', 'halt_dwell', 'short_turn', 'last_bus_risk', 'flood', 'landslide', 'road_closure', 'traffic', 'strike', 'other'];
export const incidentStatuses = ['open', 'acknowledged', 'investigating', 'resolved', 'rejected'];
export const severities = ['low', 'medium', 'high', 'critical'];
export const hazardTypes = ['flood', 'landslide', 'road_closure', 'heavy_rain', 'other'];

export const reports = {
  incidents: (params, signal) => get('/incidents', params, signal),
  incident: (id, signal) => get('/incidents/' + segment(id), undefined, signal),
  reviewIncident: (id, data) => write('patch', '/incidents/' + segment(id) + '/status', data),
  reportIncident: (data) => write('post', '/incidents', data),
  reportCrowding: (data) => write('post', '/crowd-reports', data),
  feedback: (data) => write('post', '/feedback', data),
  hazards: (id, params, signal) => get('/routes/' + segment(id) + '/hazards', params, signal, true),
  nearbyHazards: (params, signal) => get('/hazards/nearby', params, signal, true),
  reportHazard: (data) => write('post', '/hazard-reports', data)
};
