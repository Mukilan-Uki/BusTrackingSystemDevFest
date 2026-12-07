import { get, write } from './http.js';

export const authApi = {
  login: (data) => write('post', '/auth/login', data, { anonymous: true }),
  register: (data) => write('post', '/auth/register', data, { anonymous: true }),
  me: (signal) => get('/auth/me', undefined, signal),
  profile: (data) => write('patch', '/auth/profile', data)
};
