import type { IsoDateString } from '../../domain';
import { ApiError } from '../errors';
import type { SessionEndReason } from '../ports';
import type { Transport } from './client';
import { mapRefreshTokens } from './mappers';
import { isRefreshInProgress } from './problem';

export interface SessionTokens {
  accessToken: string;
  expiresAt: IsoDateString;
}

export interface SessionOptions {
  transport: Transport;
  now?: () => number;
  random?: () => number;
  sleep?: (ms: number) => Promise<void>;
  proactiveLeadMs?: number;
  proactiveJitterMs?: number;
  focusWindowMs?: number;
}

export interface SessionController {
  getAccessToken(): string | null;
  getExpiresAt(): string | null;
  setSession(tokens: SessionTokens): void;
  refreshOnce(): Promise<boolean>;
  endSession(reason: SessionEndReason, forceEmit?: boolean): void;
  subscribe(listener: (reason: SessionEndReason) => void): () => void;
  dispose(): void;
}

interface LockManagerLike {
  request<T>(name: string, callback: () => Promise<T>): Promise<T>;
}

const DEFAULT_PROACTIVE_LEAD_MS = 60_000;
const DEFAULT_PROACTIVE_JITTER_MS = 15_000;
const DEFAULT_FOCUS_WINDOW_MS = 120_000;
const REFRESH_LOCK_NAME = 'helpdesk-auth-refresh';

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function getLocks(): LockManagerLike | null {
  if (typeof navigator === 'undefined') {
    return null;
  }
  const candidate = (navigator as Navigator & { locks?: LockManagerLike }).locks;
  return candidate && typeof candidate.request === 'function' ? candidate : null;
}

export function createSessionController(options: SessionOptions): SessionController {
  const { transport } = options;
  const now = options.now ?? (() => Date.now());
  const random = options.random ?? Math.random;
  const sleep = options.sleep ?? defaultSleep;
  const proactiveLeadMs = options.proactiveLeadMs ?? DEFAULT_PROACTIVE_LEAD_MS;
  const proactiveJitterMs = options.proactiveJitterMs ?? DEFAULT_PROACTIVE_JITTER_MS;
  const focusWindowMs = options.focusWindowMs ?? DEFAULT_FOCUS_WINDOW_MS;

  const listeners = new Set<(reason: SessionEndReason) => void>();
  let accessToken: string | null = null;
  let expiresAtIso: string | null = null;
  let expiresAtMs: number | null = null;
  let signedOutEmitted = false;
  let refreshPromise: Promise<boolean> | null = null;
  let proactiveTimer: ReturnType<typeof setTimeout> | undefined;

  function cancelProactive(): void {
    if (proactiveTimer !== undefined) {
      clearTimeout(proactiveTimer);
      proactiveTimer = undefined;
    }
  }

  function scheduleProactive(): void {
    cancelProactive();
    if (accessToken === null || expiresAtMs === null) {
      return;
    }
    const remaining = expiresAtMs - now();
    if (remaining <= 0) {
      return;
    }
    const jitter = Math.floor(random() * Math.max(0, proactiveJitterMs));
    const delay = Math.max(0, remaining - proactiveLeadMs - jitter);
    const timer = setTimeout(() => {
      proactiveTimer = undefined;
      void refreshOnce();
    }, delay);
    proactiveTimer = timer;
    const maybeUnref = timer as unknown as { unref?: () => void };
    if (maybeUnref && typeof maybeUnref.unref === 'function') {
      maybeUnref.unref();
    }
  }

  function setSession(tokens: SessionTokens): void {
    accessToken = tokens.accessToken;
    expiresAtIso = tokens.expiresAt;
    const parsed = Date.parse(tokens.expiresAt);
    expiresAtMs = Number.isNaN(parsed) ? null : parsed;
    signedOutEmitted = false;
    scheduleProactive();
  }

  function endSession(reason: SessionEndReason, forceEmit = false): void {
    accessToken = null;
    expiresAtIso = null;
    expiresAtMs = null;
    cancelProactive();
    if (!forceEmit && signedOutEmitted) {
      return;
    }
    signedOutEmitted = true;
    for (const listener of listeners) {
      listener(reason);
    }
  }

  async function performRefresh(): Promise<boolean> {
    for (let attempt = 0; attempt <= 2; attempt += 1) {
      try {
        const response = await transport.requestEnvelope('/v1/auth/refresh', {
          method: 'POST',
          body: {},
        });
        setSession(mapRefreshTokens(response.value, response.requestId));
        return true;
      } catch (error) {
        if (error instanceof ApiError) {
          if (isRefreshInProgress(error) && attempt < 2) {
            const seconds = Math.min(error.retryAfterS ?? 1, 2);
            await sleep(Math.max(0, seconds * 1000));
            continue;
          }
          if (error.status === 401 || isRefreshInProgress(error)) {
            endSession('expired');
          }
        }
        return false;
      }
    }
    return false;
  }

  async function withRefreshLock<T>(operation: () => Promise<T>): Promise<T> {
    const locks = getLocks();
    if (!locks) {
      return operation();
    }
    return locks.request(REFRESH_LOCK_NAME, () => operation());
  }

  function refreshOnce(): Promise<boolean> {
    if (refreshPromise) {
      return refreshPromise;
    }
    const run = withRefreshLock(performRefresh).catch(() => false);
    const tracked = run.finally(() => {
      if (refreshPromise === tracked) {
        refreshPromise = null;
      }
    });
    refreshPromise = tracked;
    return tracked;
  }

  function handleFocus(): void {
    if (accessToken === null || expiresAtMs === null) {
      return;
    }
    if (expiresAtMs - now() <= focusWindowMs) {
      void refreshOnce();
    }
  }

  function handleVisibility(): void {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      handleFocus();
    }
  }

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('focus', handleFocus);
  }
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', handleVisibility);
  }

  function dispose(): void {
    cancelProactive();
    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('focus', handleFocus);
    }
    if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
      document.removeEventListener('visibilitychange', handleVisibility);
    }
    listeners.clear();
  }

  return {
    getAccessToken: () => accessToken,
    getExpiresAt: () => expiresAtIso,
    setSession,
    refreshOnce,
    endSession,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispose,
  };
}
