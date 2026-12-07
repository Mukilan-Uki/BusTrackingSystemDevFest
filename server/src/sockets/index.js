import { randomUUID } from 'node:crypto';
import { Server } from 'socket.io';
import { AlertSubscription, Bus, Route, User } from '../models/index.js';
import { operations, staff } from '../middleware/auth.js';
import { subscriptionTargets } from '../services/passengers.js';

export function attachSockets(server, auth, config) {
  const io = new Server(server, {
    cors: { origin: config.origins },
    allowRequest: (req, callback) => callback(null, !req.headers.origin || config.origins.includes(req.headers.origin)),
    maxHttpBufferSize: 8192
  });
  io.use(async (socket, next) => {
    try {
      const user = await auth.authenticate(socket.handshake.auth.token);
      socket.data.userId = String(user._id);
      next();
    } catch {
      next(new Error('Authentication required'));
    }
  });
  io.on('connection', (socket) => {
    let roomRequests = 0;
    let windowStart = Date.now();
    const accountRoom = `user:${socket.data.userId}`;
    socket.join(accountRoom);
    const validate = async (room, action, ack) => {
      const done = typeof ack === 'function' ? ack : () => {};
      try {
        if (Date.now() - windowStart >= 60000) {
          roomRequests = 0;
          windowStart = Date.now();
        }
        if (++roomRequests > 60) return done({ success: false, code: 'RATE_LIMITED' });
        if (typeof room !== 'string' || !/^(bus|route):[\da-f]{24}$/i.test(room)) {
          return done({ success: false, code: 'INVALID_ROOM' });
        }
        const normalized = room.toLowerCase();
        if (action === 'leave') {
          await socket.leave(normalized);
          return done({ success: true });
        }
        if (socket.rooms.size >= 42) return done({ success: false, code: 'ROOM_LIMIT' });
        const user = await auth.authenticate(socket.handshake.auth.token);
        const [entity, entityId] = normalized.split(':');
        const item = entity === 'bus' ? await Bus.findById(entityId).lean() :
          await Route.findOne({ _id: entityId, isActive: true }).lean();
        if (!item) return done({ success: false, code: 'NOT_FOUND' });
        if (staff.includes(user.role)) {
          const assignment = user.role === 'driver' ? { driverId: user._id } : { conductorId: user._id };
          const scope = entity === 'bus' ? { _id: entityId } : { routeId: entityId };
          if (!(await Bus.exists({ ...scope, ...assignment }))) return done({ success: false, code: 'FORBIDDEN' });
        }
        await socket.join(normalized);
        done({ success: true });
      } catch {
        done({ success: false, code: 'UNAVAILABLE' });
      }
    };
    socket.on('room:join', (room, ack) => void validate(room, 'join', ack));
    socket.on('room:leave', (room, ack) => void validate(room, 'leave', ack));
  });

  const refresh = setInterval(async () => {
    for (const socket of io.sockets.sockets.values()) {
      try {
        const user = await auth.authenticate(socket.handshake.auth.token);
        if (staff.includes(user.role)) {
          const assignment = user.role === 'driver' ? { driverId: user._id } : { conductorId: user._id };
          const buses = await Bus.find(assignment).select('routeId').lean();
          const allowed = new Set(buses.flatMap((bus) => [`bus:${bus._id}`, `route:${bus.routeId}`]));
          for (const room of socket.rooms) {
            if (/^(bus|route):/.test(room) && !allowed.has(room)) await socket.leave(room);
          }
        }
      } catch {
        socket.disconnect(true);
      }
    }
  }, 15000);
  refresh.unref();

  return {
    io,
    stop: () => { clearInterval(refresh); return io.close(); },
    async publish(event, data) {
      const payload = { ...data, eventId: randomUUID(), occurredAt: new Date().toISOString(), schemaVersion: 1 };
      const rooms = new Set();
      if (data.busId) rooms.add(`bus:${data.busId}`);
      if (data.routeId) rooms.add(`route:${data.routeId}`);
      if (event.startsWith('incident:') || event.startsWith('rescue:') || event.startsWith('hazard:')) {
        const ids = [...new Set([...io.sockets.sockets.values()].map((socket) => socket.data.userId))];
        const accounts = await User.find({ _id: { $in: ids }, role: { $in: operations }, isActive: true }).select('_id').lean();
        for (const account of accounts) rooms.add(`user:${account._id}`);
      }
      if (io.sockets.sockets.size) {
        const targets = await subscriptionTargets(data);
        if (targets.length) {
          const ids = [...new Set([...io.sockets.sockets.values()].map((socket) => socket.data.userId))];
          const subscribers = await AlertSubscription.distinct('userId', {
            userId: { $in: ids }, isActive: true, eventTypes: event, $or: targets
          });
          const accounts = await User.find({ _id: { $in: subscribers }, role: 'passenger', isActive: true }).select('_id').lean();
          for (const account of accounts) rooms.add(`user:${account._id}`);
        }
      }
      if (rooms.size) io.to([...rooms]).emit(event, payload);
    }
  };
}
