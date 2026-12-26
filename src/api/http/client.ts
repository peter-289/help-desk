import { generateRequestId } from '../../lib/ids';
import {
  abortedError,
  errorFromResponse,
  malformedResponseError,
  networkError,
  timeoutError,
} from './problem';

export interface TransportRequestOptions {
  method?: string | undefined;
  body?: unknown;
  signal?: AbortSignal | undefined;
  accessToken?: string | null | undefined;
  headers?: Record<string, string> | undefined;
  timeoutMs?: number | undefined;
  expectJson?: boolean | undefined;
}

export interface TransportResponse {
  value: unknown;
  requestId: string;
  status: number;
}

export interface Transport {
  readonly baseUrl: string;
  readonly timeoutMs: number;
  requestEnvelope(pathOrUrl: string, options?: TransportRequestOptions): Promise<TransportResponse>;
  request<T>(pathOrUrl: string, options?: TransportRequestOptions): Promise<T>;
}

export interface TransportOptions {
  baseUrl: string;
  timeoutMs: number;
  fetchImpl?: typeof fetch | undefined;
}

function isAbsoluteUrl(value: string): boolean {
  return /^https?:\/\//i.test(value);
}

function isAuthRoute(pathOrUrl: string): boolean {
  return !isAbsoluteUrl(pathOrUrl) && pathOrUrl.startsWith('/v1/auth/');
}

function buildUrl(baseUrl: string, pathOrUrl: string): string {
  if (isAbsoluteUrl(pathOrUrl)) {
    return pathOrUrl;
  }
  const base = baseUrl.replace(/\/+$/, '');
  const path = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
  return `${base}${path}`;
}

function hasHeader(headers: Record<string, string>, name: string): boolean {
  const target = name.toLowerCase();
  return Object.keys(headers).some((key) => key.toLowerCase() === target);
}

export function createTransport(options: TransportOptions): Transport {
  const fetchImpl = options.fetchImpl ?? fetch;
  const baseUrl = options.baseUrl;
  const defaultTimeoutMs = options.timeoutMs;

  async function requestEnvelope(
    pathOrUrl: string,
    requestOptions: TransportRequestOptions = {},
  ): Promise<TransportResponse> {
    const url = buildUrl(baseUrl, pathOrUrl);
    const method = (requestOptions.method ?? 'GET').toUpperCase();
    const authRoute = isAuthRoute(pathOrUrl);
    const requestId = generateRequestId();
    const callerSignal = requestOptions.signal;

    if (callerSignal?.aborted) {
      throw abortedError(requestId);
    }

    const headers: Record<string, string> = {
      Accept: 'application/json, application/problem+json',
      'X-Request-ID': requestId,
      ...(authRoute ? { 'X-Helpdesk-Client': 'web' } : {}),
      ...(requestOptions.accessToken ? { Authorization: `Bearer ${requestOptions.accessToken}` } : {}),
      ...(requestOptions.headers ?? {}),
    };

    let body: string | undefined;
    if (requestOptions.body !== undefined) {
      body = JSON.stringify(requestOptions.body);
      if (!hasHeader(headers, 'Content-Type')) {
        headers['Content-Type'] = 'application/json';
      }
    }

    const timeoutMs = requestOptions.timeoutMs ?? defaultTimeoutMs;
    let timeoutSignal: AbortSignal | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let timedOut = false;
    if (timeoutMs > 0) {
      if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
        timeoutSignal = AbortSignal.timeout(timeoutMs);
      } else {
        const timeoutController = new AbortController();
        timer = setTimeout(() => {
          timedOut = true;
          timeoutController.abort();
        }, timeoutMs);
        timeoutSignal = timeoutController.signal;
      }
    }

    let signal: AbortSignal | undefined;
    let onCallerAbort: (() => void) | undefined;
    let onTimeoutAbort: (() => void) | undefined;
    if (callerSignal && timeoutSignal) {
      if (typeof AbortSignal.any === 'function') {
        signal = AbortSignal.any([callerSignal, timeoutSignal]);
      } else {
        const combinedController = new AbortController();
        onCallerAbort = () => combinedController.abort();
        onTimeoutAbort = () => combinedController.abort();
        if (callerSignal.aborted || timeoutSignal.aborted) {
          combinedController.abort();
        } else {
          callerSignal.addEventListener('abort', onCallerAbort, { once: true });
          timeoutSignal.addEventListener('abort', onTimeoutAbort, { once: true });
        }
        signal = combinedController.signal;
      }
    } else {
      signal = callerSignal ?? timeoutSignal;
    }

    const isTimeout = (): boolean =>
      timedOut ||
      (timeoutSignal?.aborted === true && callerSignal?.aborted !== true);

    try {
      let response: Response;
      try {
        response = await fetchImpl(url, {
          method,
          headers,
          ...(body !== undefined ? { body } : {}),
          credentials: authRoute ? 'include' : 'omit',
          ...(signal !== undefined ? { signal } : {}),
        });
      } catch {
        if (callerSignal?.aborted) {
          throw abortedError(requestId);
        }
        if (isTimeout()) {
          throw timeoutError(requestId);
        }
        throw networkError(requestId);
      }

      if (!response.ok) {
        throw await errorFromResponse(response, requestId);
      }

      const responseRequestId = response.headers.get('x-request-id') ?? requestId;
      if (response.status === 204 || requestOptions.expectJson === false) {
        return { value: undefined, requestId: responseRequestId, status: response.status };
      }

      let text: string;
      try {
        text = await response.text();
      } catch {
        if (callerSignal?.aborted) {
          throw abortedError(requestId);
        }
        if (isTimeout()) {
          throw timeoutError(requestId);
        }
        throw malformedResponseError(response.status, responseRequestId);
      }

      if (text.length === 0) {
        return { value: undefined, requestId: responseRequestId, status: response.status };
      }

      const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
      if (contentType.length > 0 && !contentType.includes('json')) {
        throw malformedResponseError(response.status, responseRequestId);
      }

      try {
        return { value: JSON.parse(text) as unknown, requestId: responseRequestId, status: response.status };
      } catch {
        throw malformedResponseError(response.status, responseRequestId);
      }
    } finally {
      if (timer !== undefined) {
        clearTimeout(timer);
      }
      if (callerSignal && onCallerAbort) {
        callerSignal.removeEventListener('abort', onCallerAbort);
      }
      if (timeoutSignal && onTimeoutAbort) {
        timeoutSignal.removeEventListener('abort', onTimeoutAbort);
      }
    }
  }

  async function request<T>(
    pathOrUrl: string,
    requestOptions: TransportRequestOptions = {},
  ): Promise<T> {
    const response = await requestEnvelope(pathOrUrl, requestOptions);
    return response.value as T;
  }

  return {
    baseUrl,
    timeoutMs: defaultTimeoutMs,
    requestEnvelope,
    request,
  };
}
