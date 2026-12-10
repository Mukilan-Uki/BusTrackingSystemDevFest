import axios from 'axios';

const configuredApiBase = import.meta.env.VITE_API_BASE_URL?.trim();
export const missingHostedApiBase = import.meta.env.PROD && !configuredApiBase;
export const apiBase = (configuredApiBase || '/api/v1').replace(/\/$/, '');
export const socketOrigin = import.meta.env.VITE_SOCKET_URL ||
  (/^https?:/.test(apiBase) ? new URL(apiBase).origin : import.meta.env.DEV ? 'http://localhost:5000' : undefined);

export class ApiError extends Error {
  constructor(message, { status, code, details, retryAfter } = {}) {
    super(message);
    this.name = 'ApiError';
    Object.assign(this, { status, code, details, retryAfter });
  }
}

export const client = axios.create({ baseURL: apiBase, timeout: 15000 });
let session = { token: null };
export function configureSession(token, onExpired) {
  session = { token, onExpired };
}

client.interceptors.request.use((config) => {
  if (missingHostedApiBase) {
    return Promise.reject(new ApiError('VITE_API_BASE_URL is missing in Vercel. Set it to your Render service URL ending in /api/v1, then redeploy the frontend.'));
  }
  if (!config.anonymous && session.token) {
    config.headers.set('Authorization', 'Bearer ' + session.token);
    config.sessionToken = session.token;
  }
  return config;
});

client.interceptors.response.use(({ data }) => {
  if (data?.success === true && 'data' in data) return data.data;
  throw new ApiError('The transport service returned an unexpected response.');
}, (error) => {
  if (error instanceof ApiError) throw error;
  if (axios.isCancel(error)) throw error;
  const status = error.response?.status;
  const token = error.config?.sessionToken;
  if (status === 401 && token && token === session.token) session.onExpired?.(token);
  const body = error.response?.data?.error;
  const retryAfter = Number(error.response?.headers?.['retry-after']) || undefined;
  const message = body?.message || (error.code === 'ECONNABORTED'
    ? 'The request timed out. Please try again.'
    : error.code === 'ERR_NETWORK' || !status
      ? 'Could not reach the backend at ' + apiBase + '. Check the Vercel VITE_API_BASE_URL, Render service health, and the backend CLIENT_URL allowlist.'
    : status ? 'Request failed (' + status + ').' : 'The transport service could not be reached.');
  throw new ApiError(message, { status, code: body?.code, details: body?.details, retryAfter });
});

export const get = (path, params, signal, anonymous = false) => client.get(path, { params, signal, anonymous });
export const write = (method, path, data, options) => client.request({ method, url: path, data, ...options });
export const segment = (value) => encodeURIComponent(value);
