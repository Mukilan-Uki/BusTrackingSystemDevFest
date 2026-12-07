import { useCallback, useEffect, useRef, useState } from 'react';
import { transport } from '../api/transport.js';

export function makePing(position) {
  const { coords, timestamp } = position;
  const speed = coords.speed == null ? undefined : coords.speed * 3.6;
  return {
    pingId: crypto.randomUUID(),
    location: { type: 'Point', coordinates: [coords.longitude, coords.latitude] },
    recordedAt: new Date(timestamp).toISOString(),
    ...(speed >= 0 && speed <= 130 && { speedKmh: speed }),
    ...(coords.heading != null && coords.heading >= 0 && coords.heading <= 359.99 && { heading: coords.heading }),
    consent: true
  };
}

export function useTelemetry(busId, enabled, copilot = false) {
  const active = useRef(null);
  const [state, setState] = useState({});
  const stop = useCallback(() => {
    const session = active.current;
    active.current = null;
    if (session) {
      navigator.geolocation.clearWatch(session.watchId);
      clearTimeout(session.timer);
      session.controller.abort();
    }
  }, []);
  useEffect(() => {
    setState({});
    return stop;
  }, [busId, enabled, stop]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden && active.current) { stop(); setState({ message: 'Sharing stopped when the page became hidden.' }); }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [stop]);

  function start() {
    if (!enabled || active.current) return;
    if (!navigator.geolocation || !globalThis.crypto?.randomUUID) {
      setState({ error: new Error('GPS sharing requires a secure page with browser location support.') });
      return;
    }
    const session = { controller: new AbortController(), lastSent: 0, queued: null, pending: false };
    active.current = session;
    const delay = copilot ? 10000 : 5000;
    const send = copilot ? transport.copilot : transport.ping;
    setState({ active: true, message: 'Waiting for the browser’s location permission and first fix.' });

    function schedule(ms) {
      clearTimeout(session.timer);
      session.timer = setTimeout(flush, ms);
    }

    async function flush() {
      if (active.current !== session || session.pending || !session.queued) return;
      const wait = session.lastSent + delay - Date.now();
      if (wait > 0) { schedule(wait); return; }
      const ping = session.queued;
      if (Date.now() - Date.parse(ping.recordedAt) > (copilot ? 40000 : 120000)) { session.queued = null; return; }
      session.queued = null;
      session.retrying = false;
      session.pending = true;
      session.lastSent = Date.now();
      let backoff = delay;
      try {
        await send(busId, ping, session.controller.signal);
        if (active.current === session) setState({ active: true, message: 'Location sent.', lastSent: ping.recordedAt });
      } catch (error) {
        if (active.current !== session) return;
        if ([401, 403].includes(error.status)) {
          stop();
          setState({ error });
          return;
        }
        setState({ active: true, error, message: 'Location sharing is waiting for another valid fix.' });
        if (!error.status || error.status >= 500 || error.status === 429) {
          session.queued = ping;
          session.retrying = true;
          backoff = Math.max(delay, (error.retryAfter ?? (error.status === 429 ? 60 : 10)) * 1000);
          session.lastSent = Date.now() + backoff - delay;
        }
      } finally {
        session.pending = false;
        if (active.current === session && session.queued) schedule(backoff);
      }
    }

    session.watchId = navigator.geolocation.watchPosition((position) => {
      if (active.current !== session) return;
      if (!session.queued || Date.parse(session.queued.recordedAt) < position.timestamp) {
        if (!session.queued || !session.retrying) session.queued = makePing(position);
      }
      if (session.queued) void flush();
    }, (error) => {
      if (active.current !== session) return;
      stop();
      setState({ error: new Error(error.code === 1 ? 'Location permission was denied.' : 'A GPS fix is unavailable. Try starting again.') });
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  }

  return { ...state, start, stop: () => { stop(); setState({ message: 'Location sharing stopped.' }); } };
}
