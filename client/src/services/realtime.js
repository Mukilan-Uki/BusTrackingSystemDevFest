import { io } from 'socket.io-client';
import { socketOrigin } from '../api/http.js';

export const events = ['bus:location', 'bus:verification', 'bus:status', 'bus:occupancy', 'bus:eta',
  'incident:new', 'incident:updated', 'crowding:updated', 'hazard:new', 'hazard:cleared', 'rescue:risk', 'rescue:options'];
const gpsEvents = new Set(['bus:location', 'bus:verification']);

export function applyEvent(cache, event, raw) {
  const { eventId, schemaVersion, occurredAt, ...data } = raw;
  const { busId, routeId } = data;
  const refresh = (...keys) => keys.forEach((queryKey) => void cache.invalidateQueries({ queryKey }));
  if (gpsEvents.has(event) && busId) {
    const merge = (previous) => {
      if (previous?.sourceTimestamp && data.sourceTimestamp &&
        Date.parse(previous.sourceTimestamp) > Date.parse(data.sourceTimestamp)) return previous;
      return { ...previous, ...data };
    };
    cache.setQueryData(['location', busId], merge);
    cache.setQueryData(['bus', busId], (previous) => previous && merge(previous));
    return;
  }
  if (event === 'bus:eta' && busId) {
    cache.setQueryData(['eta', busId], (previous) => {
      const previousTime = previous?.sourceTimestamp && Date.parse(previous.sourceTimestamp);
      const nextTime = data.sourceTimestamp && Date.parse(data.sourceTimestamp);
      if (previousTime && nextTime && previousTime > nextTime) return previous;
      return data;
    });
    refresh(['arrivals']);
    return;
  }
  if ((event === 'bus:occupancy' || event === 'crowding:updated') && busId) {
    const merge = (current) => current?.reportedAt && data.reportedAt &&
      Date.parse(current.reportedAt) > Date.parse(data.reportedAt) ? current : { ...current, ...data };
    cache.setQueryData(['crowding', busId], merge);
    cache.setQueryData(['bus', busId], (current) => current && merge(current));
    refresh(['fleet'], ['arrivals']);
    return;
  }
  if (event === 'bus:status' && busId) {
    cache.setQueryData(['bus', busId], (current) => current && { ...current, ...data });
    refresh(['bus', busId], ['location', busId], ['eta', busId], ['fleet'], ['overview'], ['arrivals']);
    return;
  }
  if (event.startsWith('incident:')) refresh(['incidents'], ['incident', data._id], ['operational-alerts'], ['overview'], ['alerts']);
  if (event.startsWith('hazard:')) refresh(['hazards'], ['hazards', routeId], ['nearby-hazards'], ['hazard-review'], ['overview'], ['alerts']);
  if (event.startsWith('rescue:')) refresh(['rescue-risks'], ['rescue-review'], ['operational-alerts'], ['alerts'], ['overview']);
}

export function createRealtime(token, { onStatus, onRoomError, onEvent, onSync, verify }, factory = io) {
  const socket = factory(socketOrigin, { autoConnect: false, auth: { token } });
  const desired = new Map();
  const joined = new Set();
  const seen = new Set();
  let syncInProgress = false;
  let closed = false;
  let generation = 0;
  let actions = [];
  let connectAgain = false;
  let needsSnapshot = false;
  let retryTimer;
  let budgetTimer;
  const listeners = new Map(events.map((event) => [event, (data) => {
    if (data?.schemaVersion !== 1 || !data.eventId || seen.has(data.eventId)) return;
    seen.add(data.eventId);
    if (seen.size > 512) seen.delete(seen.values().next().value);
    onEvent(event, data);
  }]));

  async function syncRooms() {
    if (syncInProgress || !socket.connected || closed) return;
    syncInProgress = true;
    const attempt = generation;
    try {
      actions = actions.filter((time) => Date.now() - time < 60000);
      const rooms = [...new Set([...joined, ...desired.keys()])];
      for (const room of rooms) {
        if (closed || generation !== attempt) break;
        const shouldJoin = desired.has(room);
        if (shouldJoin === joined.has(room)) continue;
        if (actions.length >= 58) {
          clearTimeout(budgetTimer);
          budgetTimer = setTimeout(syncRooms, 61000 - (Date.now() - actions[0]));
          break;
        }
        try {
          actions.push(Date.now());
          const result = await socket.timeout(5000).emitWithAck(shouldJoin ? 'room:join' : 'room:leave', room);
          if (generation !== attempt || closed) break;
          if (result?.success) {
            if (shouldJoin) joined.add(room);
            else joined.delete(room);
            onRoomError(room, null);
          } else {
            onRoomError(room, result?.code ?? 'UNAVAILABLE');
          }
        } catch {
          if (!closed && generation === attempt) {
            onRoomError(room, 'TIMEOUT');
            clearTimeout(retryTimer);
            retryTimer = setTimeout(syncRooms, 5000);
          }
        }
      }
    } finally {
      syncInProgress = false;
      if (connectAgain) {
        connectAgain = false;
        void syncRooms();
      } else if (needsSnapshot && !closed && socket.connected && generation === attempt) {
        needsSnapshot = false;
        onSync();
        onStatus('Connected');
      }
    }
  }

  function queueSync() {
    if (syncInProgress) connectAgain = true;
    else void syncRooms();
  }

  socket.on('connect', () => {
    generation += 1;
    actions = [];
    joined.clear();
    needsSnapshot = true;
    onStatus('Synchronizing');
    queueSync();
  });
  socket.on('connect_error', async (error) => {
    if (closed) return;
    onStatus(error.message === 'Authentication required' ? 'Authentication required' : 'Reconnecting');
    if (error.message === 'Authentication required') {
      try { const user = await verify(); if (user && !closed) socket.connect(); } catch { /* Auth owns expiry. */ }
    }
  });
  socket.on('disconnect', async (reason) => {
    generation += 1;
    joined.clear();
    if (closed) return;
    onStatus('Disconnected');
    if (reason === 'io server disconnect') {
      try { const user = await verify(); if (user && !closed) socket.connect(); } catch { /* Auth owns expiry. */ }
    }
  });

  for (const [event, listener] of listeners) socket.on(event, listener);
  onStatus('Connecting');
  socket.connect();

  return {
    subscribe(room) {
      if (!desired.has(room) && desired.size >= 40) { onRoomError(room, 'ROOM_LIMIT'); return () => {}; }
      desired.set(room, (desired.get(room) ?? 0) + 1);
      queueSync();
      return () => {
        const count = desired.get(room);
        if (count > 1) desired.set(room, count - 1);
        else { desired.delete(room); onRoomError(room, null); queueSync(); }
      };
    },
    close() {
      closed = true;
      clearTimeout(retryTimer);
      clearTimeout(budgetTimer);
      socket.removeAllListeners();
      socket.disconnect();
      desired.clear();
      joined.clear();
      seen.clear();
    }
  };
}
