import dotenv from 'dotenv';
import dns from 'node:dns';
import { isIP } from 'node:net';
import { fileURLToPath } from 'node:url';

export function createMongoLookup(servers) {
  if (!servers.length) return undefined;
  const resolver = new dns.Resolver();
  resolver.setServers(servers);

  const query = (hostname, family) => new Promise((resolve, reject) => {
    resolver[family === 4 ? 'resolve4' : 'resolve6'](hostname, (error, addresses) => {
      if (error) reject(error);
      else resolve(addresses.map((address) => ({ address, family })));
    });
  });

  return (hostname, options, callback) => {
    if (typeof options === 'function') {
      callback = options;
      options = {};
    }
    const requestedFamily = typeof options === 'number' ? options : options?.family ?? 0;
    const all = typeof options === 'object' && options?.all === true;
    const families = requestedFamily === 4 ? [4] : requestedFamily === 6 ? [6] : [4, 6];

    Promise.allSettled(families.map((family) => query(hostname, family))).then((results) => {
      const addresses = results.flatMap((result) => result.status === 'fulfilled' ? result.value : []);
      if (!addresses.length) {
        const error = results.find((result) => result.status === 'rejected')?.reason ?? new Error(`getaddrinfo ENOTFOUND ${hostname}`);
        callback(error);
      } else if (all) callback(null, addresses);
      else callback(null, addresses[0].address, addresses[0].family);
    }).catch(callback);
  };
}

export function loadConfig(env = process.env) {
  if (env === process.env) dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)) });
  const positive = (key, fallback, max = Infinity) => {
    const value = Number(env[key] ?? fallback);
    if (!Number.isInteger(value) || value < 1 || value > max) throw new Error(`Invalid ${key}`);
    return value;
  };
  const mongoDnsServers = (env.MONGODB_DNS_SERVERS ?? '').split(',').map((value) => value.trim()).filter(Boolean);
  if (mongoDnsServers.some((server) => !isIP(server))) throw new Error('MONGODB_DNS_SERVERS must contain comma-separated IP addresses');
  if (!env.MONGODB_URI?.match(/^mongodb(?:\+srv)?:\/\//)) throw new Error('MONGODB_URI is required');
  if (!env.JWT_SECRET || env.JWT_SECRET.length < 32 || env.JWT_SECRET.startsWith('replace_')) {
    throw new Error('JWT_SECRET must contain at least 32 characters');
  }
  const origins = (env.CLIENT_URL ?? 'http://localhost:5173').split(',').map((value) => value.trim());
  if (origins.some((origin) => !/^https?:\/\//.test(origin) || new URL(origin).origin !== origin)) {
    throw new Error('CLIENT_URL must contain exact HTTP origins');
  }
  const lastBusStart = env.LAST_BUS_START ?? '18:30';
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(lastBusStart)) throw new Error('Invalid LAST_BUS_START');
  const jwtExpiresIn = env.JWT_EXPIRES_IN ?? '7d';
  if (!/^[1-9]\d*[smhd]$/.test(jwtExpiresIn)) throw new Error('Invalid JWT_EXPIRES_IN');
  return {
    port: positive('PORT', 5000, 65535), uri: env.MONGODB_URI, jwtSecret: env.JWT_SECRET, mongoDnsServers,
    jwtExpiresIn, origins,
    proxyHops: env.TRUST_PROXY_HOPS === undefined || env.TRUST_PROXY_HOPS === '0' ? 0 : positive('TRUST_PROXY_HOPS', 0, 10),
    production: env.NODE_ENV === 'production',
    swaggerEnabled: env.SWAGGER_UI_ENABLED === undefined ? env.NODE_ENV !== 'production' : env.SWAGGER_UI_ENABLED === 'true',
    geminiKey: env.GEMINI_API_KEY, geminiModel: env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
    imageEnabled: env.GEMINI_IMAGE_RETENTION_REVIEWED === 'true',
    weatherEnabled: env.WEATHER_ENABLED === 'true', weatherInterval: positive('WEATHER_INTERVAL_MS', 900000),
    lastBusStart, lastBusGrace: positive('LAST_BUS_GRACE_MINUTES', 15),
    stoppageMinutes: positive('ANOMALY_STOPPAGE_MINUTES', 10),
    gpsLossSeconds: positive('ANOMALY_GPS_LOSS_SECONDS', 60),
    simulatorEnabled: env.SIMULATOR_ENABLED === 'true' && env.NODE_ENV !== 'production',
    simulatorInterval: positive('SIMULATOR_INTERVAL_MS', 4000)
  };
}
