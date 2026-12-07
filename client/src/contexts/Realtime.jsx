import { createContext, useContext, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from './Auth.jsx';
import { applyEvent, createRealtime } from '../services/realtime.js';
import { isObjectId } from '../utils/format.js';

const Context = createContext({ status: 'REST snapshots', errors: {}, recent: [] });
export function RealtimeProvider({ children }) {
  const { token, user, verify } = useAuth();
  const cache = useQueryClient();
  const [service, setService] = useState(null);
  const [status, setStatus] = useState('REST snapshots');
  const [errors, setErrors] = useState({});
  const [recent, setRecent] = useState([]);
  const userId = user?.id;
  useEffect(() => {
    setErrors({});
    setRecent([]);
    if (!token || !userId) { setService(null); setStatus('REST snapshots'); return; }
    const service = createRealtime(token, {
      verify,
      onStatus: setStatus,
      onRoomError(room, error) {
        setErrors((current) => {
          if (current[room] === error || (!error && !current[room])) return current;
          const next = { ...current };
          if (error) next[room] = error;
          else delete next[room];
          return next;
        });
      },
      onSync: () => void cache.invalidateQueries(),
      onEvent(event, data) {
        applyEvent(cache, event, data);
        const subject = data.busId ?? data.routeId ?? data.stopId ?? 'account';
        const receiptKey = event.startsWith('bus:') || event === 'crowding:updated' ? event + ':' + subject : data.eventId;
        setRecent((current) => [{ event, receiptKey, ...data }, ...current.filter((item) => item.receiptKey !== receiptKey)].slice(0, 25));
      }
    });
    setService(service);
    return () => service.close();
  }, [token, userId, verify, cache]);
  return <Context.Provider value={{ status, service, errors, recent }}>{children}</Context.Provider>;
}
export const useRealtime = () => useContext(Context);
export function useRoom(kind, id) {
  const { status, service, errors } = useRealtime();
  const room = isObjectId(id) ? kind + ':' + id.toLowerCase() : null;
  useEffect(() => {
    if (room && service) return service.subscribe(room);
  }, [room, service]);
  return { status, error: errors[room] };
}
