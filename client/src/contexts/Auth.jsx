import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { authApi } from '../api/auth.js';
import { configureSession } from '../api/http.js';

const AuthContext = createContext(null);
const storageKey = 'busmind.accessToken';
const readToken = () => {
  try { return sessionStorage.getItem(storageKey); } catch { return null; }
};

export function AuthProvider({ children }) {
  const cache = useQueryClient();
  const tokenRef = useRef(null);
  const [state, setState] = useState(() => ({ pending: Boolean(readToken()) }));

  const setSession = useCallback((token, user, expired = false) => {
    if (token !== tokenRef.current) cache.clear();
    tokenRef.current = token;
    configureSession(token, (invalidToken) => {
      if (invalidToken === tokenRef.current) setSession(null, null, true);
    });
    try {
      if (token) sessionStorage.setItem(storageKey, token);
      else sessionStorage.removeItem(storageKey);
    } catch { /* The in-memory session is still usable. */ }
    setState({ token, user, expired, pending: false });
  }, [cache]);

  const verify = useCallback(async (signal) => {
    const token = tokenRef.current || readToken();
    if (!token) return;
    tokenRef.current = token;
    setState((previous) => ({ ...previous, pending: !previous.user, error: null }));
    configureSession(token, (invalidToken) => {
      if (invalidToken === tokenRef.current) setSession(null, null, true);
    });
    try {
      const user = await authApi.me(signal);
      if (!signal?.aborted && token === tokenRef.current) {
        if (user.role !== cache.getQueryData(['session-role'])) {
          cache.clear();
          cache.setQueryData(['session-role'], user.role);
        }
        setSession(token, user);
        return user;
      }
    } catch (error) {
      if (!signal?.aborted && token === tokenRef.current) {
        setState((previous) => ({ ...previous, pending: false, error }));
      }
      throw error;
    }
  }, [cache, setSession]);

  useEffect(() => {
    const controller = new AbortController();
    verify(controller.signal).catch(() => {});
    return () => controller.abort();
  }, [verify]);

  useEffect(() => {
    if (!state.token) return;
    let expiresAt;
    try { expiresAt = JSON.parse(atob(state.token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).exp * 1000; }
    catch { return; }
    if (!Number.isFinite(expiresAt)) return;
    const check = () => { if (Date.now() >= expiresAt) setSession(null, null, true); };
    const timer = setInterval(check, 1000);
    check();
    return () => clearInterval(timer);
  }, [state.token, setSession]);

  async function signIn(method, data) {
    const { accessToken, user } = await authApi[method](data);
    setSession(accessToken, user);
    cache.setQueryData(['session-role'], user.role);
    return user;
  }

  async function updateProfile(data) {
    const token = tokenRef.current;
    const user = await authApi.profile(data);
    if (token === tokenRef.current) setState((previous) => ({ ...previous, user }));
    return user;
  }

  return <AuthContext.Provider value={{ ...state, signIn, verify, updateProfile,
    logout: () => setSession(null, null) }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
