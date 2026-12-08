import { get, write, segment } from './http.js';

const dashboard = (path) => (params, signal) => get('/dashboard/' + path, params, signal);
export const operations = {
  overview: dashboard('overview'), fleet: dashboard('fleet'), alerts: dashboard('alerts'),
  analytics: dashboard('analytics'), delays: dashboard('delays'), performance: dashboard('route-performance'),
  risks: dashboard('rescue-risks'), hazards: dashboard('hazards'), feedback: dashboard('feedback'),
  reviewHazard: (id, data) => write('patch', '/dashboard/hazards/' + segment(id), data),
  reviewFeedback: (id, data) => write('patch', '/dashboard/feedback/' + segment(id), data)
};
export const admin = {
  users: (params, signal) => get('/admin/users', params, signal),
  save: (resource, id, data) => write(id ? 'patch' : 'post',
    '/admin/' + resource + (id ? '/' + segment(id) : ''), data)
};
export const simulator = {
  status: (signal) => get('/simulator/status', undefined, signal),
  action: (action, data = {}) => write('post', '/simulator/' + action, data)
};
