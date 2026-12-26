import { useQuery } from '@tanstack/react-query';
import { useApi } from '../../api/context';
import type { Session } from '../../domain';

export const authQueryKeys = {
  all: ['auth'] as const,
  sessions: () => [...authQueryKeys.all, 'sessions'] as const,
};

export function useSessionsQuery() {
  const api = useApi();
  return useQuery<Session[]>({
    queryKey: authQueryKeys.sessions(),
    queryFn: ({ signal }) => api.auth.listSessions(signal),
  });
}
