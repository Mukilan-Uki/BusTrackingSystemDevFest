import jwt from 'jsonwebtoken';
import { User } from '../models/index.js';
import { forbidden, handle, unauthorized } from './http.js';

export const staff = ['driver', 'conductor'];
export const operations = ['authority', 'admin'];
export const reporters = ['passenger', ...staff];

export function publicProfile(user) {
  const { _id, name, email, role, preferredLanguage, isActive, lastLoginAt } = user;
  return { id: String(_id), name, email, role, preferredLanguage, isActive, lastLoginAt };
}

export function createAuth(config) {
  async function authenticate(token) {
    if (typeof token !== 'string' || token.length > 2048) throw unauthorized();
    let subject;
    try {
      ({ sub: subject } = jwt.verify(token, config.jwtSecret, {
        algorithms: ['HS256'], issuer: 'busmind-sl', audience: 'busmind-api'
      }));
    } catch {
      throw unauthorized();
    }
    if (typeof subject !== 'string' || !/^[\da-f]{24}$/i.test(subject)) throw unauthorized();
    const user = await User.findOne({ _id: subject, isActive: true }).lean();
    if (!user) throw unauthorized();
    return user;
  }

  function bearer(req) {
    const header = req.get('authorization');
    if (!header) return undefined;
    const match = /^Bearer (\S+)$/i.exec(header);
    if (!match) throw unauthorized();
    return match[1];
  }

  return {
    authenticate,
    issue: (user) => jwt.sign({}, config.jwtSecret, {
      algorithm: 'HS256', subject: String(user._id), issuer: 'busmind-sl',
      audience: 'busmind-api', expiresIn: config.jwtExpiresIn
    }),
    optional: handle(async (req, _res, next) => {
      const token = bearer(req);
      if (token) req.user = await authenticate(token);
      next();
    }),
    require: (...roles) => handle(async (req, _res, next) => {
      req.user = await authenticate(bearer(req));
      if (roles.length && !roles.includes(req.user.role)) throw forbidden();
      next();
    })
  };
}

export function assertAssigned(bus, user, gps = false) {
  const { role, _id } = user;
  if (operations.includes(role) && !gps) return;
  if (role === 'driver' && String(bus.driverId) === String(_id)) return;
  if (role === 'conductor' && String(bus.conductorId) === String(_id) && (!gps || bus.conductorGpsEnabled)) return;
  throw forbidden();
}
