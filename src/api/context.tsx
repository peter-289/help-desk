import { createContext, useContext, type ReactNode } from 'react';
import type { HelpdeskApi } from './ports';

const ApiContext = createContext<HelpdeskApi | null>(null);

export function ApiProvider({ api, children }: { api: HelpdeskApi; children: ReactNode }) {
  return <ApiContext.Provider value={api}>{children}</ApiContext.Provider>;
}

export function useApi(): HelpdeskApi {
  const api = useContext(ApiContext);
  if (!api) {
    throw new Error('useApi must be used within ApiProvider');
  }
  return api;
}
