import { ApiError, type ApiErrorKind, type FieldError } from '../errors';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function slugOf(problemType: string | undefined): string {
  if (!problemType) {
    return '';
  }
  const parts = problemType.split(/[:/]/);
  return parts[parts.length - 1] ?? '';
}

export function isRefreshInProgress(error: ApiError): boolean {
  if (error.status !== 409) {
    return false;
  }
  const slug = slugOf(error.problemType);
  return slug === 'refresh-in-progress' || slug === 'refresh_in_progress';
}

export function parseRetryAfter(value: string | null, nowMs = Date.now()): number | undefined {
  if (!value) {
    return undefined;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return undefined;
  }
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const seconds = Number(trimmed);
    return Number.isFinite(seconds) && seconds >= 0 ? seconds : undefined;
  }
  const dateMs = Date.parse(trimmed);
  if (Number.isNaN(dateMs)) {
    return undefined;
  }
  return Math.max(0, Math.ceil((dateMs - nowMs) / 1000));
}

function parseFieldErrors(value: unknown): FieldError[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }
  const errors: FieldError[] = [];
  for (const item of value) {
    if (!isRecord(item)) {
      continue;
    }
    const locRaw = item.loc;
    const type = item.type;
    const msg = item.msg;
    if (!Array.isArray(locRaw) || typeof type !== 'string' || typeof msg !== 'string') {
      continue;
    }
    const loc: Array<string | number> = [];
    let locValid = true;
    for (const part of locRaw) {
      if (typeof part === 'string' || typeof part === 'number') {
        loc.push(part);
      } else {
        locValid = false;
        break;
      }
    }
    if (!locValid) {
      continue;
    }
    errors.push({ loc, type, msg });
  }
  return errors.length > 0 ? errors : undefined;
}

const DEFAULT_DETAILS: Record<number, string> = {
  400: 'The request could not be understood.',
  401: 'Sign in to continue.',
  403: 'You do not have permission to do that.',
  404: 'The requested resource was not found.',
  409: 'The resource changed. Reload and try again.',
  422: 'Check the highlighted fields and try again.',
  429: 'Too many requests. Wait a moment and try again.',
  500: 'Something went wrong on the server.',
  503: 'The service is temporarily unavailable. Try again shortly.',
};

export async function errorFromResponse(response: Response, fallbackRequestId: string): Promise<ApiError> {
  let body: unknown = null;
  try {
    const text = await response.text();
    if (text.length > 0) {
      body = JSON.parse(text) as unknown;
    }
  } catch {
    body = null;
  }
  const problem = isRecord(body) ? body : {};
  const status = response.status;
  const problemType = typeof problem.type === 'string' && problem.type.length > 0 ? problem.type : undefined;
  const title =
    typeof problem.title === 'string' && problem.title.length > 0
      ? problem.title
      : response.statusText || 'Request failed';
  const detail =
    typeof problem.detail === 'string' && problem.detail.length > 0
      ? problem.detail
      : DEFAULT_DETAILS[status] ?? 'The request could not be completed.';
  const requestId =
    typeof problem.request_id === 'string' && problem.request_id.length > 0
      ? problem.request_id
      : response.headers.get('x-request-id') ?? fallbackRequestId;
  const retryAfterS = parseRetryAfter(response.headers.get('retry-after'));
  const fieldErrors = parseFieldErrors(problem.errors);
  const wwwAuthenticate = response.headers.get('www-authenticate') ?? '';
  const slug = slugOf(problemType);
  let kind: ApiErrorKind = 'http';
  if (
    status === 401 &&
    (wwwAuthenticate.includes('insufficient_user_authentication') ||
      slug === 'step-up-required' ||
      slug === 'step_up_required')
  ) {
    kind = 'step_up';
  }
  const retryable = status === 429 || status >= 500;
  const init: {
    kind: ApiErrorKind;
    status: number;
    problemType?: string;
    title: string;
    detail: string;
    requestId: string;
    retryAfterS?: number;
    fieldErrors?: FieldError[];
    retryable: boolean;
  } = {
    kind,
    status,
    title,
    detail,
    requestId,
    retryable,
  };
  if (problemType !== undefined) init.problemType = problemType;
  if (retryAfterS !== undefined) init.retryAfterS = retryAfterS;
  if (fieldErrors !== undefined) init.fieldErrors = fieldErrors;
  return new ApiError(init);
}

export function malformedResponseError(status: number, requestId: string): ApiError {
  return new ApiError({
    kind: 'parse',
    status,
    title: 'Unexpected response',
    detail: 'The server returned a response that could not be read.',
    requestId,
  });
}

export function abortedError(requestId: string): ApiError {
  return new ApiError({
    kind: 'aborted',
    title: 'Request aborted',
    detail: 'The request was aborted.',
    requestId,
  });
}

export function timeoutError(requestId: string): ApiError {
  return new ApiError({
    kind: 'timeout',
    title: 'Request timed out',
    detail: 'The request took too long. Try again.',
    requestId,
    retryable: true,
  });
}

export function networkError(requestId: string): ApiError {
  return new ApiError({
    kind: 'network',
    title: 'Network error',
    detail: 'Unable to reach the server. Check your connection and try again.',
    requestId,
    retryable: true,
  });
}
