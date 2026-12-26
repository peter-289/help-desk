export type ApiErrorKind = 'http' | 'network' | 'timeout' | 'aborted' | 'parse' | 'step_up';

export interface FieldError {
  loc: (string | number)[];
  type: string;
  msg: string;
}

export interface ApiErrorInit {
  kind: ApiErrorKind;
  status?: number;
  problemType?: string;
  title?: string;
  detail?: string;
  requestId?: string;
  retryAfterS?: number;
  fieldErrors?: FieldError[];
  retryable?: boolean;
}

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status: number | undefined;
  readonly problemType: string | undefined;
  readonly title: string | undefined;
  readonly detail: string | undefined;
  readonly requestId: string | undefined;
  readonly retryAfterS: number | undefined;
  readonly fieldErrors: FieldError[] | undefined;
  readonly retryable: boolean;

  constructor(init: ApiErrorInit) {
    super(init.detail ?? init.title ?? init.kind);
    this.name = 'ApiError';
    this.kind = init.kind;
    this.status = init.status;
    this.problemType = init.problemType;
    this.title = init.title;
    this.detail = init.detail;
    this.requestId = init.requestId;
    this.retryAfterS = init.retryAfterS;
    this.fieldErrors = init.fieldErrors;
    this.retryable = init.retryable ?? false;
  }
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error;
  }
  if (error instanceof DOMException && error.name === 'AbortError') {
    return new ApiError({ kind: 'aborted', title: 'Request aborted' });
  }
  if (error instanceof TypeError) {
    return new ApiError({
      kind: 'network',
      title: 'Network error',
      detail: 'Unable to reach the server',
      retryable: true,
    });
  }
  const message = error instanceof Error ? error.message : 'Unknown error';
  return new ApiError({ kind: 'parse', title: 'Unexpected error', detail: message });
}
