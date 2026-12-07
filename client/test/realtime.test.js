import { QueryClient } from '@tanstack/react-query';
import { EventEmitter } from 'node:events';
import { expect, test, vi } from 'vitest';
import { applyEvent, createRealtime } from '../src/services/realtime.js';
import { toLatLng } from '../src/utils/geo.js';

test('converts GeoJSON to Leaflet order and rejects invalid points', () => {
  expect(toLatLng({ type: 'Point', coordinates: [79.9, 6.8] })).toEqual([6.8, 79.9]);
  expect(toLatLng([79.9, 160])).toBeNull();
});

test('late GPS events preserve newer data', () => {
  const cache = new QueryClient();
  const tick = (sourceTimestamp, coordinates) => applyEvent(cache, 'bus:location',
    { busId: 'bus', sourceTimestamp, location: { coordinates } });
  tick('2026-10-01T02:00:00Z', [79.9, 6.8]);
  tick('2026-10-01T01:00:00Z', [77.1, 6.7]);
  expect(cache.getQueryData(['location', 'bus']).location.coordinates).toEqual([79.9, 6.8]);
});

test('reference-counts rooms, deduplicates events, and rejoins after reconnect', async () => {
  class Socket extends EventEmitter {
    connected = false;
    connect() { this.connected = true; this.emit('connect'); }
    disconnect() { this.connected = false; this.emit('disconnect', 'transport close'); }
    timeout() { return this; }
    emitWithAck = vi.fn(async () => ({ success: true }));
  }
  const socket = new Socket();
  const onEvent = vi.fn();
  const onSync = vi.fn();
  const service = createRealtime('isolated-test-token', {
    onEvent, onSync, onStatus: vi.fn(), onRoomError: vi.fn()
  }, vi.fn(() => socket));
  const one = service.subscribe('bus:test');
  const two = service.subscribe('bus:test');
  await vi.waitFor(() => expect(socket.emitWithAck).toHaveBeenCalledTimes(1));
  one();
  await Promise.resolve();
  expect(socket.emitWithAck).toHaveBeenCalledTimes(1);
  const event = { schemaVersion: 1, eventId: 'unique' };
  socket.emit('bus:location', event);
  socket.emit('bus:location', event);
  expect(onEvent).toHaveBeenCalledTimes(1);
  socket.disconnect();
  socket.connect();
  await vi.waitFor(() => expect(socket.emitWithAck).toHaveBeenCalledTimes(2));
  expect(onSync).toHaveBeenCalledTimes(2);
  two();
  await vi.waitFor(() => expect(socket.emitWithAck).toHaveBeenLastCalledWith('room:leave', 'bus:test'));
  service.close();
  expect(socket.listenerCount('bus:location')).toBe(0);
});
