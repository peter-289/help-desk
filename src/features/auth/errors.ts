import { toApiError } from '../../api/errors';
import { authCopy } from './copy';

export function apiErrorMessage(error: unknown, fallback: string): string {
  const apiError = toApiError(error);
  if (apiError.kind === 'network') {
    return authCopy.errors.network;
  }
  if (apiError.kind === 'timeout') {
    return authCopy.errors.timeout;
  }
  if (apiError.kind === 'aborted') {
    return authCopy.errors.aborted;
  }
  if (apiError.kind === 'step_up') {
    return authCopy.errors.stepUp;
  }
  return apiError.detail ?? apiError.title ?? fallback;
}
