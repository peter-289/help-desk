import { ApiError } from '../errors';
import type { FieldError } from '../errors';
import { generateRequestId } from '../../lib/ids';

export type ProblemSlug =
  | 'unauthenticated'
  | 'step-up-required'
  | 'forbidden'
  | 'not-found'
  | 'conflict'
  | 'validation'
  | 'slot-unavailable'
  | 'rate-limited'
  | 'service-unavailable'
  | 'network-error';

const TITLES: Record<ProblemSlug, string> = {
  unauthenticated: 'Authentication required',
  'step-up-required': 'Additional verification required',
  forbidden: 'You do not have permission to do that',
  'not-found': 'Not found',
  conflict: 'Conflict',
  validation: 'Validation failed',
  'slot-unavailable': 'That slot is no longer available',
  'rate-limited': 'Too many requests',
  'service-unavailable': 'Service unavailable',
  'network-error': 'Network error',
};

export function problem(
  slug: ProblemSlug,
  status: number,
  detail: string,
  options?: {
    retryAfterS?: number;
    fieldErrors?: FieldError[];
    kind?: 'http' | 'step_up' | 'network';
  },
): ApiError {
  return new ApiError({
    kind: options?.kind ?? 'http',
    status,
    problemType: `urn:helpdesk:problem:${slug}`,
    title: TITLES[slug],
    detail,
    requestId: generateRequestId(),
    ...(options?.retryAfterS !== undefined ? { retryAfterS: options.retryAfterS } : {}),
    ...(options?.fieldErrors !== undefined ? { fieldErrors: options.fieldErrors } : {}),
    retryable: status === 429 || status >= 500 || slug === 'network-error',
  });
}

export function unauthenticated(detail = 'Sign in to continue.'): ApiError {
  return problem('unauthenticated', 401, detail);
}

export function stepUpRequired(): ApiError {
  return problem('step-up-required', 401, 'Confirm your identity with a verification code.', {
    kind: 'step_up',
  });
}

export function forbidden(detail = 'You do not have permission to do that.'): ApiError {
  return problem('forbidden', 403, detail);
}

export function notFound(detail = 'The requested resource was not found.'): ApiError {
  return problem('not-found', 404, detail);
}

export function conflict(detail = 'The resource was changed by someone else. Reload and try again.'): ApiError {
  return problem('conflict', 409, detail);
}

export function slotUnavailable(): ApiError {
  return problem('slot-unavailable', 409, 'That time slot was just booked. Choose another slot.');
}

export function validationError(detail: string, fieldErrors?: FieldError[]): ApiError {
  return problem('validation', 422, detail, fieldErrors ? { fieldErrors } : undefined);
}

export function invalidCursor(): ApiError {
  return problem('validation', 422, 'The pagination cursor is invalid.', {
    fieldErrors: [{ loc: ['query', 'cursor'], type: 'invalid_cursor', msg: 'Invalid cursor' }],
  });
}
