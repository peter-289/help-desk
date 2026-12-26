import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../../api/errors';
import { useApi } from '../../api/context';
import type { DemoPersonaId, LoginInput } from '../../api/ports';
import type { AuthSessionResult, LoginResult, Principal } from '../../domain';
import {
  AuthContext,
  type AuthContextValue,
  type AuthStatus,
  type PendingChallenge,
} from './AuthContext';
import { authCopy } from './copy';
import { isAuthPath, safeNextOrNull } from './landing';

function isPublicPath(pathname: string): boolean {
  return (
    isAuthPath(pathname) ||
    pathname === '/forbidden' ||
    pathname === '/error' ||
    pathname === '/demo' ||
    pathname === '/demo/stories' ||
    pathname === '/design-system'
  );
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();

  const [status, setStatus] = useState<AuthStatus>('restoring');
  const [principal, setPrincipal] = useState<Principal | null>(null);
  const [pendingChallenge, setPendingChallenge] = useState<PendingChallenge | null>(null);

  const applyAuthenticated = useCallback(
    (nextPrincipal: Principal, clearCache: boolean) => {
      if (clearCache) {
        queryClient.clear();
      }
      setPrincipal(nextPrincipal);
      setStatus('authenticated');
      setPendingChallenge(null);
    },
    [queryClient],
  );

  const completeSession = useCallback(
    (result: AuthSessionResult) => {
      applyAuthenticated(result.principal, true);
    },
    [applyAuthenticated],
  );

  const clearPendingChallenge = useCallback(() => {
    setPendingChallenge(null);
  }, []);

  const login = useCallback(
    async (input: LoginInput, next?: string | null): Promise<LoginResult> => {
      const result = await api.auth.login(input);
      if (result.kind === 'authenticated') {
        applyAuthenticated(result.principal, true);
      } else {
        setPendingChallenge({
          token: result.challengeToken,
          kind: result.kind,
          next: safeNextOrNull(next),
        });
      }
      return result;
    },
    [api, applyAuthenticated],
  );

  const signInPersona = useCallback(
    async (persona: DemoPersonaId): Promise<Principal> => {
      if (!api.demo) {
        throw new ApiError({
          kind: 'http',
          status: 404,
          title: 'Demo sign-in unavailable',
          detail: authCopy.login.demoUnavailable,
        });
      }
      const result = await api.demo.signInPersona(persona);
      applyAuthenticated(result.principal, true);
      return result.principal;
    },
    [api, applyAuthenticated],
  );

  const refreshPrincipal = useCallback(async (): Promise<Principal> => {
    const nextPrincipal = await api.auth.getMe();
    setPrincipal(nextPrincipal);
    return nextPrincipal;
  }, [api]);

  const signOut = useCallback(async (): Promise<void> => {
    try {
      await api.auth.logout();
    } catch {
      // Local state must still be cleared if the sign-out request fails.
    }
    queryClient.clear();
    setPrincipal(null);
    setStatus('unauthenticated');
    setPendingChallenge(null);
    navigate('/login', { replace: true });
  }, [api, navigate, queryClient, location]);

  // Silent restore: the adapter owns the refresh cookie / mock session.
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    api.auth
      .getMe(controller.signal)
      .then((me) => {
        if (!active) {
          return;
        }
        setPrincipal(me);
        setStatus('authenticated');
      })
      .catch((error: unknown) => {
        if (!active) {
          return;
        }
        if (error instanceof ApiError && error.kind === 'aborted') {
          return;
        }
        setPrincipal(null);
        setStatus('unauthenticated');
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [api]);

  // Adapter-driven sign-out (session expiry, revocation, token reuse, logout).
  useEffect(() => {
    const unsubscribe = api.onSessionChange((reason) => {
      queryClient.clear();
      setPrincipal(null);
      setStatus('unauthenticated');
      setPendingChallenge(null);
      const current = location;
      if (isPublicPath(current.pathname)) {
        return;
      }
      const path = `${current.pathname}${current.search}${current.hash}`;
      const params = new URLSearchParams();
      if (reason !== 'user_action' && safeNextOrNull(path)) {
        params.set('next', path);
        params.set('reason', reason);
      }
      const search = params.toString();
      navigate(search ? `/login?${search}` : '/login', { replace: true });
    });
    return unsubscribe;
  }, [api, navigate, queryClient, location]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      principal,
      pendingChallenge,
      login,
      signInPersona,
      completeSession,
      clearPendingChallenge,
      signOut,
      refreshPrincipal,
    }),
    [
      status,
      principal,
      pendingChallenge,
      login,
      signInPersona,
      completeSession,
      clearPendingChallenge,
      signOut,
      refreshPrincipal,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
