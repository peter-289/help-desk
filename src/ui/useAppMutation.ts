import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { notify } from './notify';

/**
 * useAppMutation - wraps TanStack useMutation with conventions:
 * - sets meta (successMessage, errorHandling: 'global' | 'local')
 * - invalidates query keys on success
 * - calls notify on success/error
 *
 * Options:
 *  - successMessage: string shown in toast
 *  - errorHandling: 'global' (shows error via notify) | 'local' (throws error)
 *  - onSuccess: additional handler
 *  - onError: additional handler
 *  - invalidateKeys: key or keys for invalidation
 */
export function useAppMutation(fn, options) {
  const _navigate = useNavigate(); // kept for API compatibility
  const queryClient = options?.queryClient;

  return useMutation(fn, {
    meta: {
      successMessage: options?.successMessage,
      errorHandling: options?.errorHandling ?? 'global',
    },
    onSuccess: function () {
      // Notify success
      if (options?.successMessage) {
        notify.success(options.successMessage);
      }
      // Invalidate keys
      if (options?.invalidateKeys) {
        const keys =
          options.invalidateKeys.constructor === Array
            ? options.invalidateKeys
            : [options.invalidateKeys];
        keys.forEach(function (key) {
          queryClient.invalidateQueries({ queryKey: key });
        });
      }
      if (options?.onSuccess) {
        options.onSuccess.apply(this, arguments);
      }
    },
    onError: function () {
      // Notify error
      if (options?.errorHandling === 'global') {
        notify.error(options?.errorMessage ?? 'An unexpected error occurred');
      }
      if (options?.onError) {
        options.onError.apply(this, arguments);
      }
    },
    ...options,
  });
}

/** @deprecated Use onSuccess/onError callbacks instead */
export function useAppMutationLegacy(fn, onSuccess, onError) {
  const navigate = useNavigate();
  return useMutation(fn, {
    onSuccess: onSuccess,
    onError: onError,
  });
}
