import { get, write, segment } from './http.js';

export const passenger = {
  alerts: (params, signal) => get('/alerts', params, signal),
  subscribe: (data) => write('post', '/alert-subscriptions', data),
  unsubscribe: (id) => write('delete', '/alert-subscriptions/' + segment(id)),
  checkIn: (id, data, anonymous) => write('post', '/stops/' + segment(id) + '/check-ins', data, { anonymous }),
  optIn: (data) => write('post', '/rescue/opt-ins', data),
  risks: (params, signal) => get('/rescue/risks', params, signal, true),
  rescue: (params, signal) => get('/rescue/options', params, signal, true)
};
