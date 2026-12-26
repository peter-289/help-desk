import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../errors';
import { createTransport } from './client';
import { errorFromResponse, parseRetryAfter } from './problem';

const BASE = 'https://api.helpdesk.test';
const server = setupServer();

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
});
afterEach(() => {
  server.resetHandlers();
  vi.restoreAllMocks();
});
afterAll(() => {
  server.close();
});

async function caughtError(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(ApiError);
    return error as ApiError;
  }
  throw new Error('Expected request to fail');
}

describe('problem details parsing', () => {
  it('parses Retry-After seconds and HTTP dates', () => {
    expect(parseRetryAfter(null)).toBeUndefined();
    expect(parseRetryAfter('')).toBeUndefined();
    expect(parseRetryAfter('   ')).toBeUndefined();
    expect(parseRetryAfter('3')).toBe(3);
    expect(parseRetryAfter('1.5')).toBe(1.5);
    expect(parseRetryAfter('nonsense')).toBeUndefined();
    expect(parseRetryAfter('Wed, 21 Oct 2015 07:28:00 GMT', Date.parse('2015-10-21T07:27:58Z'))).toBe(2);
    expect(parseRetryAfter('Wed, 21 Oct 2015 07:28:00 GMT', Date.parse('2015-10-21T07:28:05Z'))).toBe(0);
    expect(parseRetryAfter('bad-date-value')).toBeUndefined();
  });

  it('parses problem+json, filters invalid field errors and derives defaults', async () => {
    const response = new Response(
      JSON.stringify({
        type: 'urn:helpdesk:problem:validation',
        title: 'Validation failed',
        detail: 'Check the form.',
        request_id: 'srv-req-1',
        errors: [
          { loc: ['body', 'title'], type: 'too_small', msg: 'Title is too short' },
          { loc: ['body', { nested: true }], type: 'bad', msg: 'Bad location' },
          { loc: 'not-an-array', type: 'bad', msg: 'Bad loc' },
          { loc: ['body', 'x'] },
          'not-an-object',
        ],
      }),
      {
        status: 422,
        headers: {
          'content-type': 'application/problem+json',
          'x-request-id': 'header-req',
          'retry-after': '4',
        },
      },
    );
    const error = await errorFromResponse(response, 'fallback-req');
    expect(error.kind).toBe('http');
    expect(error.status).toBe(422);
    expect(error.problemType).toBe('urn:helpdesk:problem:validation');
    expect(error.title).toBe('Validation failed');
    expect(error.detail).toBe('Check the form.');
    expect(error.requestId).toBe('srv-req-1');
    expect(error.retryAfterS).toBe(4);
    expect(error.retryable).toBe(false);
    expect(error.fieldErrors).toEqual([
      { loc: ['body', 'title'], type: 'too_small', msg: 'Title is too short' },
    ]);
  });

  it('falls back when problem body is empty, malformed or lacks a type', async () => {
    const empty = await errorFromResponse(
      new Response('', { status: 503, statusText: 'Service Unavailable' }),
      'fallback-empty',
    );
    expect(empty.kind).toBe('http');
    expect(empty.status).toBe(503);
    expect(empty.title).toBe('Service Unavailable');
    expect(empty.detail).toContain('temporarily unavailable');
    expect(empty.requestId).toBe('fallback-empty');
    expect(empty.retryable).toBe(true);
    expect(empty.problemType).toBeUndefined();

    const malformed = await errorFromResponse(
      new Response('not-json', {
        status: 404,
        headers: { 'x-request-id': 'header-404' },
      }),
      'fallback-malformed',
    );
    expect(malformed.kind).toBe('http');
    expect(malformed.title).toBe('Request failed');
    expect(malformed.detail).toBe('The requested resource was not found.');
    expect(malformed.requestId).toBe('header-404');

    const unknownStatus = await errorFromResponse(new Response('{}', { status: 418 }), 'fallback-418');
    expect(unknownStatus.detail).toBe('The request could not be completed.');
  });

  it('classifies step-up 401s from WWW-Authenticate or the problem type slug', async () => {
    const viaHeader = await errorFromResponse(
      new Response(
        JSON.stringify({
          type: 'urn:helpdesk:problem:unauthenticated',
          title: 'Unauthenticated',
        }),
        {
          status: 401,
          headers: {
            'content-type': 'application/problem+json',
            'www-authenticate': 'Bearer error="insufficient_user_authentication"',
          },
        },
      ),
      'req-header',
    );
    expect(viaHeader.kind).toBe('step_up');

    const viaSlug = await errorFromResponse(
      new Response(
        JSON.stringify({ type: 'urn:helpdesk:problem:step-up-required', title: 'Confirm MFA' }),
        {
          status: 401,
          headers: { 'content-type': 'application/problem+json' },
        },
      ),
      'req-slug',
    );
    expect(viaSlug.kind).toBe('step_up');

    const snakeSlug = await errorFromResponse(
      new Response(
        JSON.stringify({ type: 'https://helpdesk.test/problems/step_up_required', title: 'Confirm' }),
        {
          status: 401,
          headers: { 'content-type': 'application/json' },
        },
      ),
      'req-snake',
    );
    expect(snakeSlug.kind).toBe('step_up');

    const refreshSlug = await errorFromResponse(
      new Response(
        JSON.stringify({ type: 'urn:helpdesk:problem:refresh-in-progress', title: 'Refresh race' }),
        {
          status: 409,
          headers: { 'content-type': 'application/problem+json' },
        },
      ),
      'req-refresh',
    );
    expect(refreshSlug.kind).toBe('http');
    expect(refreshSlug.status).toBe(409);
    expect(refreshSlug.problemType).toContain('refresh');
  });
});

describe('HTTP transport', () => {
  it('sends JSON requests with request ids, parses empty and JSON responses', async () => {
    const transport = createTransport({ baseUrl: `${BASE}/`, timeoutMs: 1000 });
    let seenHeaders: Headers | undefined;
    let seenUrl = '';
    let seenBody: unknown;
    server.use(
      http.post(`${BASE}/v1/echo`, async ({ request }) => {
        seenHeaders = request.headers;
        seenUrl = request.url;
        seenBody = await request.json();
        return HttpResponse.json({ ok: true }, { headers: { 'x-request-id': 'resp-id-1' } });
      }),
      http.delete(`${BASE}/v1/empty`, () => new HttpResponse(null, { status: 204 })),
      http.get(`${BASE}/v1/empty-json`, () => new HttpResponse('', { status: 200 })),
    );
    const result = await transport.requestEnvelope('/v1/echo', {
      method: 'POST',
      accessToken: 'tok-1',
      body: { hello: 'world' },
    });
    expect(result.value).toEqual({ ok: true });
    expect(result.requestId).toBe('resp-id-1');
    expect(result.status).toBe(200);
    expect(seenUrl).toBe(`${BASE}/v1/echo`);
    expect(seenBody).toEqual({ hello: 'world' });
    expect(seenHeaders?.get('content-type')).toBe('application/json');
    expect(seenHeaders?.get('accept')).toBe('application/json, application/problem+json');
    expect(seenHeaders?.get('authorization')).toBe('Bearer tok-1');
    expect(seenHeaders?.get('x-request-id')).toMatch(/^[A-Za-z0-9._-]{8,64}$/);
    expect(seenHeaders?.get('x-helpdesk-client')).toBeNull();

    const deleted = await transport.request<void>('/v1/empty', { method: 'DELETE' });
    expect(deleted).toBeUndefined();
    expect(await transport.request('/v1/empty-json')).toBeUndefined();
  });

  it('handles no-content-type JSON and rejects non-JSON, malformed JSON and failed bodies', async () => {
    const transport = createTransport({ baseUrl: BASE, timeoutMs: 1000 });
    server.use(
      http.get(`${BASE}/v1/no-type`, () => {
        const response = new Response('{"value":1}', { status: 200 });
        response.headers.delete('content-type');
        return response;
      }),
      http.get(
        `${BASE}/v1/html`,
        () =>
          new HttpResponse('<html>bad</html>', {
            status: 200,
            headers: { 'content-type': 'text/html', 'x-request-id': 'html-req' },
          }),
      ),
      http.get(
        `${BASE}/v1/bad-json`,
        () =>
          new HttpResponse('{bad json', {
            status: 200,
            headers: { 'content-type': 'application/json', 'x-request-id': 'bad-json-req' },
          }),
      ),
    );
    expect(await transport.request('/v1/no-type')).toEqual({ value: 1 });
    const html = await caughtError(transport.request('/v1/html'));
    expect(html.kind).toBe('parse');
    expect(html.requestId).toBe('html-req');
    const badJson = await caughtError(transport.request('/v1/bad-json'));
    expect(badJson.kind).toBe('parse');
    expect(badJson.requestId).toBe('bad-json-req');
  });

  it('maps network failures, timeouts and caller aborts without leaking bodies', async () => {
    const networkTransport = createTransport({
      baseUrl: BASE,
      timeoutMs: 1000,
      fetchImpl: () => Promise.reject(new TypeError('socket closed')),
    });
    const network = await caughtError(networkTransport.request('/v1/anything'));
    expect(network.kind).toBe('network');
    expect(network.retryable).toBe(true);
    expect(network.detail).toContain('Unable to reach');

    const hangingFetch = ((_input: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'));
        });
      })) as typeof fetch;
    const timeoutTransport = createTransport({
      baseUrl: BASE,
      timeoutMs: 5,
      fetchImpl: hangingFetch,
    });
    const timedOut = await caughtError(timeoutTransport.request('/v1/slow'));
    expect(timedOut.kind).toBe('timeout');
    expect(timedOut.retryable).toBe(true);

    const preAborted = new AbortController();
    preAborted.abort();
    let called = false;
    const neverFetch = (() => {
      called = true;
      return Promise.resolve(new Response('{}'));
    }) as unknown as typeof fetch;
    const abortTransport = createTransport({ baseUrl: BASE, timeoutMs: 0, fetchImpl: neverFetch });
    const preAbortedError = await caughtError(
      abortTransport.request('/v1/anything', { signal: preAborted.signal }),
    );
    expect(preAbortedError.kind).toBe('aborted');
    expect(called).toBe(false);

    const controller = new AbortController();
    const abortPromise = timeoutTransport.request('/v1/slow', { signal: controller.signal });
    controller.abort();
    const aborted = await caughtError(abortPromise);
    expect(aborted.kind).toBe('aborted');
  });

  it('supports the timeout/any fallback path when native AbortSignal helpers are unavailable', async () => {
    const originalTimeout = AbortSignal.timeout;
    const originalAny = AbortSignal.any;
    try {
      Object.defineProperty(AbortSignal, 'timeout', { configurable: true, value: undefined });
      Object.defineProperty(AbortSignal, 'any', { configurable: true, value: undefined });
      const hangingFetch = ((_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        })) as typeof fetch;
      const transport = createTransport({
        baseUrl: BASE,
        timeoutMs: 5,
        fetchImpl: hangingFetch,
      });
      const timeoutError = await caughtError(
        transport.request('/v1/slow', { signal: new AbortController().signal }),
      );
      expect(timeoutError.kind).toBe('timeout');

      const controller = new AbortController();
      const abortPromise = transport.request('/v1/slow', { signal: controller.signal });
      controller.abort();
      const abortError = await caughtError(abortPromise);
      expect(abortError.kind).toBe('aborted');
    } finally {
      Object.defineProperty(AbortSignal, 'timeout', {
        configurable: true,
        value: originalTimeout,
      });
      Object.defineProperty(AbortSignal, 'any', { configurable: true, value: originalAny });
    }
  });

  it('maps HTTP error statuses and Retry-After headers', async () => {
    const transport = createTransport({ baseUrl: BASE, timeoutMs: 1000 });
    server.use(
      http.get(
        `${BASE}/v1/limited`,
        () =>
          HttpResponse.json(
            { type: 'urn:helpdesk:problem:rate-limited', title: 'Too many requests' },
            {
              status: 429,
              headers: {
                'content-type': 'application/problem+json',
                'retry-after': '7',
                'x-request-id': 'rate-req',
              },
            },
          ),
      ),
      http.get(
        `${BASE}/v1/unavailable`,
        () =>
          HttpResponse.json(
            { type: 'urn:helpdesk:problem:unavailable', title: 'Unavailable' },
            { status: 503, headers: { 'content-type': 'application/problem+json' } },
          ),
      ),
      http.get(`${BASE}/v1/custom-url`, () => HttpResponse.json({ ok: true })),
    );
    const limited = await caughtError(transport.request('/v1/limited'));
    expect(limited.status).toBe(429);
    expect(limited.retryAfterS).toBe(7);
    expect(limited.retryable).toBe(true);
    expect(limited.requestId).toBe('rate-req');
    const unavailable = await caughtError(transport.request('/v1/unavailable'));
    expect(unavailable.status).toBe(503);
    expect(unavailable.retryable).toBe(true);
    expect(
      await transport.request(`${BASE}/v1/custom-url`),
    ).toEqual({ ok: true });
  });
});
