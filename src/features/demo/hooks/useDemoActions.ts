import { useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useApi } from '../../../api/context';

export function useDemoActions() {
  const api = useApi();
  const queryClient = useQueryClient();

  return useMemo(
    () => ({
      available: Boolean(api.demo),
      async reset(): Promise<void> {
        if (!api.demo) {
          return;
        }
        await api.demo.reset();
        queryClient.clear();
      },
      async expireSession(): Promise<void> {
        if (!api.demo) {
          return;
        }
        await api.demo.expireSession();
      },
    }),
    [api, queryClient],
  );
}
