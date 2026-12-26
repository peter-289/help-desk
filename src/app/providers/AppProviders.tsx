import { useMemo, type ReactNode } from 'react';
import { createApi } from '../../api';
import { ApiProvider } from '../../api/context';
import { AuthProvider } from '../../features/auth';
import { FeatureFlagsProvider } from '../../features/common';
import { getFeatureFlags } from '../config/features';
import type { Env } from '../config/env';
import { QueryProvider } from './QueryProvider';
import { ThemeProvider } from './ThemeProvider';

export function AppProviders({ env, children }: { env: Env; children: ReactNode }) {
  const api = useMemo(
    () =>
      createApi({
        mode: env.VITE_API_MODE,
        baseUrl: env.VITE_API_BASE_URL,
        timeoutMs: env.VITE_API_TIMEOUT_MS,
        mockLatency: env.VITE_MOCK_LATENCY,
      }),
    [env],
  );
  const flags = useMemo(() => getFeatureFlags(env), [env]);

  return (
    <QueryProvider>
      <ApiProvider api={api}>
        <FeatureFlagsProvider flags={flags}>
          <ThemeProvider>
            <AuthProvider>{children}</AuthProvider>
          </ThemeProvider>
        </FeatureFlagsProvider>
      </ApiProvider>
    </QueryProvider>
  );
}
