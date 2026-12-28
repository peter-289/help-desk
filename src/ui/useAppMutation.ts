import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { notify } from './notify';

export interface AppMutationOptions<TData, TVariables> {
  successMessage?: string;
  errorMessage?: string;
  errorHandling?: 'global' | 'local';
  invalidateKeys?: QueryKey | QueryKey[];
  onSuccess?: (data: TData, variables: TVariables) => void;
  onError?: (error: Error, variables: TVariables) => void;
}

/** Wraps TanStack useMutation with app conventions: metadata, invalidation and notification. */
export function useAppMutation<TData, TVariables = void>(
  fn: (variables: TVariables) => Promise<TData>,
  options: AppMutationOptions<TData, TVariables> = {},
) {
  const queryClient = useQueryClient();

  return useMutation<TData, Error, TVariables>({
    mutationFn: fn,
    meta: {
      successMessage: options.successMessage,
      errorHandling: options.errorHandling ?? 'global',
    },
    onSuccess: (data, variables) => {
      if (options.successMessage) {
        notify.success(options.successMessage);
      }
      if (options.invalidateKeys) {
        const keys = Array.isArray(options.invalidateKeys)
          ? options.invalidateKeys
          : [options.invalidateKeys];
        for (const key of keys) {
          void queryClient.invalidateQueries({ queryKey: key });
        }
      }
      options.onSuccess?.(data, variables);
    },
    onError: (error, variables) => {
      if (options.errorHandling !== 'local') {
        notify.error(options.errorMessage ?? 'An unexpected error occurred');
      }
      options.onError?.(error, variables);
    },
  });
}
