import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';
import { validCoordinates } from '../models/index.js';

export class HttpError extends Error {
  constructor(status, code, message, details) {
    super(message);
    Object.assign(this, { status, code, details });
  }
}

export const bad = (message) => new HttpError(400, 'INVALID_INPUT', message);
export const unauthorized = () => new HttpError(401, 'UNAUTHENTICATED', 'Valid authentication is required');
export const forbidden = () => new HttpError(403, 'FORBIDDEN', 'Permission denied');
export const missing = (name = 'Resource') => new HttpError(404, 'NOT_FOUND', `${name} not found`);
export const conflict = (message) => new HttpError(409, 'CONFLICT', message);
export const unavailable = (message) => new HttpError(503, 'SERVICE_UNAVAILABLE', message);
export const ok = (res, data, status = 200) => res.status(status).json({ success: true, data });

export function handle(fn) {
  return (req, res, next) => Promise.resolve().then(() => fn(req, res, next)).catch(next);
}

export function limit(windowMs, max) {
  return rateLimit({
    windowMs, limit: max, standardHeaders: 'draft-7', legacyHeaders: false,
    handler: (_req, _res, next) => next(new HttpError(429, 'RATE_LIMITED', 'Too many requests'))
  });
}

export function errorHandler(error, _req, res, next) {
  if (res.headersSent) return next(error);
  let result = error;
  if (error.code === 11000) result = conflict('A record already exists with those values');
  else if (error instanceof mongoose.Error.ValidationError || error instanceof mongoose.Error.CastError ||
      error instanceof mongoose.Error.StrictModeError) result = bad('Invalid record fields');
  else if (error.type === 'entity.parse.failed' || error.type === 'entity.too.large' ||
      error.name === 'MulterError') result = bad('Invalid or oversized request body');
  else if (['MongoServerSelectionError', 'MongoNetworkError', 'MongoNotConnectedError',
    'MongooseServerSelectionError', 'MongoPoolClearedError'].includes(error.name)) {
    result = unavailable('Database temporarily unavailable');
  }
  if (!(result instanceof HttpError)) {
    console.error('Request failed', error.name, error.code ?? '');
    result = new HttpError(500, 'INTERNAL_ERROR', 'The request could not be completed');
  }
  return res.status(result.status).json({
    success: false, error: { code: result.code, message: result.message, ...(result.details && { details: result.details }) }
  });
}

export function fields(value, allowed, required = []) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).some((key) => !allowed.includes(key)) ||
      required.some((key) => value[key] === undefined || value[key] === null)) {
    throw bad('Missing or unsupported fields');
  }
  return value;
}

export function id(value, label = 'ID') {
  if (typeof value !== 'string' || !/^[\da-f]{24}$/i.test(value)) throw bad(`Invalid ${label}`);
  return value.toLowerCase();
}

export function string(value, label, max = 160) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) throw bad(`Invalid ${label}`);
  return value.trim();
}

export function oneOf(value, choices, label) {
  if (!choices.includes(value)) throw bad(`Invalid ${label}`);
  return value;
}

export function numeric(value, label, min, max, integer = false) {
  if (!Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value))) {
    throw bad(`Invalid ${label}`);
  }
  return value;
}

export function queryNumber(value, label, min, max, integer = false) {
  if (typeof value !== 'string' || !/^-?\d+(?:\.\d+)?$/.test(value)) throw bad(`Invalid ${label}`);
  return numeric(Number(value), label, min, max, integer);
}

export function bool(value, label) {
  if (typeof value !== 'boolean') throw bad(`Invalid ${label}`);
  return value;
}

export function timestamp(value, label) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(value)) {
    throw bad(`Invalid ${label}; use a UTC ISO 8601 timestamp`);
  }
  const parsed = new Date(value);
  if (!Number.isFinite(+parsed) || parsed.toISOString().slice(0, 19) !== value.slice(0, 19)) throw bad(`Invalid ${label}`);
  return parsed;
}

export function location(value) {
  fields(value, ['type', 'coordinates'], ['type', 'coordinates']);
  if (value.type !== 'Point' || !validCoordinates(value.coordinates)) throw bad('Invalid GeoJSON Point');
  return value;
}

export function escaped(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function search(value, label = 'q') {
  return new RegExp(escaped(string(value, label, 80)), 'iu');
}

export function windowFilter(query, maxDays = 31, now = new Date()) {
  const to = query.to === undefined ? now : timestamp(query.to, 'to');
  const from = query.from === undefined ? new Date(+to - maxDays * 86400000) : timestamp(query.from, 'from');
  if (+from >= +to || +to - +from > maxDays * 86400000) throw bad('Invalid time window');
  return { $gte: from, $lte: to };
}

export function pagination(query) {
  const page = query.page === undefined ? 1 : queryNumber(query.page, 'page', 1, 10000, true);
  const size = query.limit === undefined ? 20 : queryNumber(query.limit, 'limit', 1, 100, true);
  return { page, limit: size, skip: (page - 1) * size };
}

export async function list(query, input, sort = { _id: 1 }) {
  const { page, limit: size, skip } = pagination(input);
  const items = await query.sort(sort).skip(skip).limit(size + 1).lean();
  return { items: items.slice(0, size), page, limit: size, hasMore: items.length > size };
}

export async function record(model, value, query = {}, name = model.modelName) {
  const result = await model.findOne({ _id: id(String(value)), ...query }).lean();
  if (!result) throw missing(name);
  return result;
}
