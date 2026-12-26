import type { MockDb } from './store';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface MockStorage {
  local: StorageLike;
  session: StorageLike;
}

export interface StoredSession {
  sessionId: string;
  userId: string;
}

const DB_KEY = 'helpdesk.mock.db';
const SESSION_KEY = 'helpdesk.mock.session';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

function safeBrowserStorage(kind: 'localStorage' | 'sessionStorage'): StorageLike | null {
  try {
    if (typeof window === 'undefined') {
      return null;
    }
    return window[kind];
  } catch {
    return null;
  }
}

export function createMockStorage(override?: Partial<MockStorage>): MockStorage {
  return {
    local: override?.local ?? safeBrowserStorage('localStorage') ?? createMemoryStorage(),
    session: override?.session ?? safeBrowserStorage('sessionStorage') ?? createMemoryStorage(),
  };
}

export function loadDb(storage: StorageLike, version: number): MockDb | null {
  try {
    const raw = storage.getItem(DB_KEY);
    if (!raw) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      (parsed as { version?: unknown }).version !== version
    ) {
      return null;
    }
    return parsed as MockDb;
  } catch {
    return null;
  }
}

export function saveDb(storage: StorageLike, db: MockDb): void {
  try {
    storage.setItem(DB_KEY, JSON.stringify(db));
  } catch {
    // Storage can be full or unavailable; the in-memory database still works.
  }
}

export function clearDb(storage: StorageLike): void {
  try {
    storage.removeItem(DB_KEY);
  } catch {
    // ignore
  }
}

export function loadStoredSession(storage: StorageLike): StoredSession | null {
  try {
    const raw = storage.getItem(SESSION_KEY);
    if (!raw) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      typeof (parsed as StoredSession).sessionId === 'string' &&
      typeof (parsed as StoredSession).userId === 'string'
    ) {
      return parsed as StoredSession;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveStoredSession(storage: StorageLike, session: StoredSession): void {
  try {
    storage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // ignore
  }
}

export function clearStoredSession(storage: StorageLike): void {
  try {
    storage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}
