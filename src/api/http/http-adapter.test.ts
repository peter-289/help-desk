import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../errors';
import { createHttpApi, type HttpApiOptions } from './index';

const BASE = 'https://api.helpdesk.test';
const NOW = '2026-06-15T10:00:00.000Z';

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

function makeApi(overrides: Partial<HttpApiOptions> = {}) {
  const options: HttpApiOptions = {
    baseUrl: BASE,
    timeoutMs: 1500,
    fetchImpl: globalThis.fetch,
    now: () => Date.now(),
    random: () => 0,
    sleep: () => Promise.resolve(),
    proactiveLeadMs: 60_000,
    proactiveJitterMs: 0,
    focusWindowMs: 120_000,
    uploadPollIntervalMs: 0,
    uploadPollAttempts: 3,
    ...overrides,
  };
  return createHttpApi(options);
}

function userDto(overrides: Record<string, unknown> = {}) {
  return {
    id: 'u-1',
    email: 'wanjiru.mwangi@demo.example',
    display_name: 'Wanjiru Mwangi',
    roles: ['requester'],
    department: 'Finance',
    active: true,
    email_verified: true,
    mfa_enabled: false,
    mfa_verified_at: null,
    timezone: 'Africa/Nairobi',
    created_at: NOW,
    updated_at: NOW,
    ...overrides,
  };
}

function principalDto(overrides: Record<string, unknown> = {}) {
  return {
    id: 'u-1',
    email: 'wanjiru.mwangi@demo.example',
    display_name: 'Wanjiru Mwangi',
    roles: ['requester'],
    permissions: ['ticket:read:own'],
    mfa_enabled: false,
    mfa_verified_at: null,
    email_verified: true,
    timezone: 'Africa/Nairobi',
    ...overrides,
  };
}

function meDto(overrides: Record<string, unknown> = {}) {
  return { ...userDto(), permissions: ['ticket:read:own'], ...overrides };
}

function sessionDto(overrides: Record<string, unknown> = {}) {
  return {
    id: 'sess-1',
    user_id: 'u-1',
    created_at: NOW,
    last_seen_at: NOW,
    user_agent: 'Test Agent',
    ip_address: '127.0.0.1',
    current: true,
    ...overrides,
  };
}

function categoryDto(overrides: Record<string, unknown> = {}) {
  return {
    id: 'cat-laptop',
    name: 'Laptop',
    parent_id: 'cat-hardware',
    active: true,
    order: 2,
    ...overrides,
  };
}

function ticketDto(overrides: Record<string, unknown> = {}) {
  return {
    id: 'tkt-1',
    number: 10482,
    title: 'Laptop will not start',
    description: 'Black screen after update.',
    priority: 2,
    complexity: 'unassessed',
    status: 'open',
    version: 3,
    category_id: 'cat-laptop',
    requester_id: 'u-1',
    assignee_id: null,
    created_at: NOW,
    updated_at: NOW,
    resolved_at: null,
    closed_at: null,
    cancelled_at: null,
    cancellation_reason: null,
    solution_version: null,
    appointment_id: null,
    parent_ticket_id: null,
    allowed_actions: ['cancel', 'comment', 'attach'],
    ...overrides,
  };
}

function ticketSummaryDto(overrides: Record<string, unknown> = {}) {
  return {
    id: 'tkt-1',
    number: 10482,
    title: 'Laptop will not start',
    status: 'open',
    priority: 2,
    complexity: 'unassessed',
    category_id: 'cat-laptop',
    category_name: 'Laptop',
    requester_id: 'u-1',
    requester_name: 'Wanjiru Mwangi',
    assignee_id: null,
    assignee_name: null,
    created_at: NOW,
    updated_at: NOW,
    version: 3,
    ...overrides,
  };
}

function eventDto(overrides: Record<string, unknown> = {}) {
  return {
    id: 'evt-1',
    ticket_id: 'tkt-1',
    type: 'created',
    actor_id: 'u-1',
    at: NOW,
    message: 'Ticket created',
    data: { priority: 2 },
    ...overrides,
  };
}

function commentDto(overrides: Record<string, unknown> = {}) {
  return {
    id: 'cmt-1',
    ticket_id: 'tkt-1',
    author_id: 'u-1',
    body: 'Any update?',
    internal: false,
    created_at: NOW,
    updated_at: NOW,
    ...overrides,
  };
}

function attachmentDto(overrides: Record<string, unknown> = {}) {
  return {
    id: 'att-1',
    ticket_id: 'tkt-1',
    name: 'screen.png',
    size: 2048,
    mime_type: 'image/png',
    scan_status: 'pending',
    uploaded_by: 'u-1',
    uploaded_at: NOW,
    ...overrides,
  };
}

function solutionVersionDto(overrides: Record<string, unknown> = {}) {
  return {
    id: 'sol-1',
    ticket_id: 'tkt-1',
    version: 1,
    steps: [
      { id: 'step-1', order: 1, instruction: 'Check the cable', completed: false },
      { id: 'step-2', order: 2, instruction: 'Restart the laptop', completed: false },
    ],
    published_by: 'u-2',
    created_at: NOW,
    ...overrides,
  };
}

function appointmentDto(overrides: Record<string, unknown> = {}) {
  return {
    id: 'apt-1',
    ticket_id: 'tkt-1',
    status: 'proposed',
    rounds: 1,
    slots: [
      {
        id: 'slot-1',
        start: '2026-06-16T09:00:00.000Z',
        end: '2026-06-16T10:00:00.000Z',
        proposed_by: 'u-2',
        status: 'proposed',
      },
    ],
    selected_slot_id: null,
    scheduled_start: null,
    scheduled_end: null,
    created_by: 'u-2',
    created_at: NOW,
    updated_at: NOW,
    outcome_note: null,
    ...overrides,
  };
}

function ticketDetailDto(overrides: Record<string, unknown> = {}) {
  return {
    ticket: ticketDto(),
    requester: userDto(),
    assignee: null,
    category: categoryDto(),
    events: [eventDto()],
    comments: [commentDto()],
    attachments: [attachmentDto({ scan_status: 'clean' })],
    solution_versions: [solutionVersionDto()],
    appointment: appointmentDto(),
    linked_tickets: [ticketSummaryDto()],
    ...overrides,
  };
}

function notificationDto(overrides: Record<string, unknown> = {}) {
  return {
    id: 'ntf-1',
    user_id: 'u-1',
    type: 'ticket_updated',
    title: 'Ticket updated',
    body: 'A helper replied.',
    ticket_id: 'tkt-1',
    read: false,
    created_at: NOW,
    ...overrides,
  };
}

function auditEntryDto(overrides: Record<string, unknown> = {}) {
  return {
    id: 'aud-1',
    at: NOW,
    actor_id: 'u-1',
    actor_name: 'Wanjiru Mwangi',
    action: 'ticket.created',
    resource_type: 'ticket',
    resource_id: 'tkt-1',
    summary: 'Ticket created',
    metadata: { priority: 2 },
    ...overrides,
  };
}

function dashboardDto() {
  return {
    generated_at: NOW,
    totals: { total: 60, open: 22, resolved: 24, average_resolution_hours: 5.5 },
    volume_series: [{ date: '2026-06-15', created: 4, resolved: 3 }],
    volume_by_category: { 'cat-laptop': 8 },
    growth: [
      {
        category_id: 'cat-laptop',
        category_name: 'Laptop',
        current_30: 12,
        previous_30: 8,
        growth_rate: 50,
        low_volume: false,
      },
    ],
    workload: [
      {
        user_id: 'u-2',
        display_name: 'Kevin Kiptoo',
        assigned: 5,
        in_progress: 2,
        awaiting: 1,
        resolved_30: 7,
      },
    ],
    resolution: [
      {
        category_id: 'cat-laptop',
        category_name: 'Laptop',
        average_hours: 4.2,
        count: 12,
      },
    ],
    composition: { unassessed: 3, simple: 40, complex: 17 },
    spikes: [
      {
        category_id: 'cat-printer',
        category_name: 'Printer',
        message: 'Printer tickets spiked',
        count: 14,
        baseline: 4,
        detected_at: NOW,
      },
    ],
    upcoming_visits: [ticketSummaryDto()],
  };
}

async function jsonBody(request: Request): Promise<Record<string, unknown>> {
  return (await request.json()) as Record<string, unknown>;
}

async function expectApiError(
  promise: Promise<unknown>,
  expected: {
    kind?: string;
    status?: number;
    problemType?: string;
    title?: string;
    detail?: string;
    retryable?: boolean;
    retryAfterS?: number;
    requestId?: string;
  },
): Promise<ApiError> {
  let caught: unknown;
  try {
    await promise;
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(ApiError);
  const error = caught as ApiError;
  if (expected.kind !== undefined) expect(error.kind).toBe(expected.kind);
  if (expected.status !== undefined) expect(error.status).toBe(expected.status);
  if (expected.problemType !== undefined) expect(error.problemType).toBe(expected.problemType);
  if (expected.title !== undefined) expect(error.title).toBe(expected.title);
  if (expected.detail !== undefined) expect(error.detail).toBe(expected.detail);
  if (expected.retryable !== undefined) expect(error.retryable).toBe(expected.retryable);
  if (expected.retryAfterS !== undefined) expect(error.retryAfterS).toBe(expected.retryAfterS);
  if (expected.requestId !== undefined) expect(error.requestId).toBe(expected.requestId);
  return error;
}

describe('HTTP adapter auth and session lifecycle', () => {
  it('signs in, sends memory bearer and cookie/client headers correctly, and signs out', async () => {
    const captured: RequestInit[] = [];
    const fetchSpy = ((input: RequestInfo | URL, init?: RequestInit) => {
      captured.push(init ?? {});
      return globalThis.fetch(input, init);
    }) as typeof fetch;
    const api = makeApi({ fetchImpl: fetchSpy });
    const reasons: string[] = [];
    api.onSessionChange((reason) => reasons.push(reason));

    server.use(
      http.post(`${BASE}/v1/auth/login`, async ({ request }) => {
        expect(request.headers.get('x-helpdesk-client')).toBe('web');
        expect(request.headers.get('x-request-id')).toMatch(/^[A-Za-z0-9._-]{8,64}$/);
        const body = await jsonBody(request);
        expect(body).toEqual({ email: 'wanjiru.mwangi@demo.example', password: 'HelpDesk!2026' });
        return HttpResponse.json({
          kind: 'authenticated',
          principal: principalDto(),
          access_token: 'memory-token-1',
          expires_at: new Date(Date.now() + 3_600_000).toISOString(),
        });
      }),
      http.get(`${BASE}/v1/users/me`, ({ request }) => {
        expect(request.headers.get('authorization')).toBe('Bearer memory-token-1');
        return HttpResponse.json(meDto());
      }),
      http.post(`${BASE}/v1/auth/logout`, ({ request }) => {
        expect(request.headers.get('authorization')).toBe('Bearer memory-token-1');
        return new HttpResponse(null, { status: 204 });
      }),
    );

    const result = await api.auth.login({
      email: 'wanjiru.mwangi@demo.example',
      password: 'HelpDesk!2026',
    });
    expect(result).toEqual({ kind: 'authenticated', principal: expect.objectContaining({ userId: 'u-1' }) });
    expect(captured[0]?.credentials).toBe('include');
    expect(captured[0]?.headers).toMatchObject({ 'X-Helpdesk-Client': 'web' });

    const principal = await api.auth.getMe();
    expect(principal.userId).toBe('u-1');
    expect(captured[1]?.credentials).toBe('omit');
    expect(captured[1]?.headers).not.toMatchObject({ 'X-Helpdesk-Client': 'web' });

    await api.auth.logout();
    expect(reasons).toEqual(['user_action']);
    server.use(
      http.get(`${BASE}/v1/users/me`, () =>
        HttpResponse.json(
          { type: 'urn:helpdesk:problem:unauthenticated', title: 'Unauthorized' },
          { status: 401, headers: { 'content-type': 'application/problem+json' } },
        ),
      ),
      http.post(`${BASE}/v1/auth/refresh`, () =>
        HttpResponse.json(
          { type: 'urn:helpdesk:problem:unauthenticated', title: 'No session' },
          { status: 401, headers: { 'content-type': 'application/problem+json' } },
        ),
      ),
    );
    await expectApiError(api.auth.getMe(), { status: 401 });
  });

  it('handles registration, verification, password flows, MFA and step-up', async () => {
    const api = makeApi();
    let verificationToken = '';
    const seen: string[] = [];

    server.use(
      http.post(`${BASE}/v1/auth/register`, async ({ request }) => {
        seen.push('register');
        const body = await jsonBody(request);
        expect(body).toEqual({
          display_name: 'New Person',
          email: 'new.person@demo.example',
          password: 'StrongPass!2026',
          department: 'Finance',
        });
        return HttpResponse.json(
          { user_id: 'u-9', email: 'new.person@demo.example', requires_verification: true },
          { status: 201 },
        );
      }),
      http.post(`${BASE}/v1/auth/verify-email`, async ({ request }) => {
        const body = await jsonBody(request);
        verificationToken = String(body.token);
        return new HttpResponse(null, { status: 204 });
      }),
      http.post(`${BASE}/v1/auth/resend-verification`, async ({ request }) => {
        expect(await jsonBody(request)).toEqual({ email: 'new.person@demo.example' });
        return new HttpResponse(null, { status: 204 });
      }),
      http.post(`${BASE}/v1/auth/password/forgot`, async ({ request }) => {
        expect(await jsonBody(request)).toEqual({ email: 'new.person@demo.example' });
        return new HttpResponse(null, { status: 204 });
      }),
      http.post(`${BASE}/v1/auth/password/reset`, async ({ request }) => {
        expect(await jsonBody(request)).toEqual({ token: 'reset-token', password: 'NewStrongPass!2026' });
        return new HttpResponse(null, { status: 204 });
      }),
      http.post(`${BASE}/v1/auth/password/change`, async ({ request }) => {
        expect(request.headers.get('authorization')).toBe('Bearer token-mfa');
        expect(await jsonBody(request)).toEqual({
          current_password: 'OldPass!2026',
          new_password: 'NewStrongPass!2026',
        });
        return new HttpResponse(null, { status: 204 });
      }),
      http.post(`${BASE}/v1/auth/login`, async ({ request }) => {
        const body = await jsonBody(request);
        if (body.email === 'staff@demo.example') {
          return HttpResponse.json({ kind: 'mfa_required', challenge_token: 'challenge-1' });
        }
        if (body.email === 'enroll@demo.example') {
          return HttpResponse.json({
            kind: 'mfa_enrollment_required',
            challenge_token: 'challenge-2',
          });
        }
        return HttpResponse.json({
          kind: 'authenticated',
          principal: principalDto(),
          access_token: 'token-abc',
          expires_at: new Date(Date.now() + 3_600_000).toISOString(),
        });
      }),
      http.post(`${BASE}/v1/auth/mfa/enroll/start`, async ({ request }) => {
        expect(await jsonBody(request)).toEqual({ challenge_token: 'challenge-2' });
        return HttpResponse.json({
          secret: 'JBSWY3DPEHPK3PXP',
          otpauth_url: 'otpauth://totp/HelpDesk:enroll@demo.example?secret=JBSWY3DPEHPK3PXP',
          recovery_codes: ['AAAA-BBBB', 'CCCC-DDDD'],
        });
      }),
      http.post(`${BASE}/v1/auth/mfa/enroll/confirm`, async ({ request }) => {
        expect(await jsonBody(request)).toEqual({ challenge_token: 'challenge-2', code: '123456' });
        return HttpResponse.json({
          principal: principalDto({ mfa_enabled: true, mfa_verified_at: NOW }),
          access_token: 'token-mfa',
          expires_at: new Date(Date.now() + 3_600_000).toISOString(),
        });
      }),
      http.post(`${BASE}/v1/auth/mfa/verify`, async ({ request }) => {
        expect(await jsonBody(request)).toEqual({ challenge_token: 'challenge-1', code: '123456' });
        return HttpResponse.json({
          principal: principalDto({ roles: ['helper'], mfa_enabled: true, mfa_verified_at: NOW }),
          access_token: 'token-mfa',
          expires_at: new Date(Date.now() + 3_600_000).toISOString(),
        });
      }),
      http.post(`${BASE}/v1/auth/step-up`, async ({ request }) => {
        expect(request.headers.get('authorization')).toBe('Bearer token-mfa');
        expect(await jsonBody(request)).toEqual({ code: '123456' });
        return HttpResponse.json({ principal: principalDto({ roles: ['helper'] }) });
      }),
      http.get(`${BASE}/v1/auth/sessions`, ({ request }) => {
        expect(request.headers.get('authorization')).toBe('Bearer token-mfa');
        return HttpResponse.json({
          items: [sessionDto(), sessionDto({ id: 'sess-2', current: false })],
        });
      }),
      http.delete(`${BASE}/v1/auth/sessions/sess-2`, () => new HttpResponse(null, { status: 204 })),
      http.post(`${BASE}/v1/auth/logout-all`, () => new HttpResponse(null, { status: 204 })),
    );

    const registered = await api.auth.register({
      displayName: 'New Person',
      email: 'new.person@demo.example',
      password: 'StrongPass!2026',
      department: 'Finance',
    });
    expect(registered).toEqual({
      userId: 'u-9',
      email: 'new.person@demo.example',
      requiresVerification: true,
    });
    await api.auth.verifyEmail({ token: 'verify-token' });
    expect(verificationToken).toBe('verify-token');
    await api.auth.resendVerification('new.person@demo.example');
    await api.auth.forgotPassword('new.person@demo.example');
    await api.auth.resetPassword({ token: 'reset-token', password: 'NewStrongPass!2026' });

    const staffLogin = await api.auth.login({ email: 'staff@demo.example', password: 'x' });
    expect(staffLogin).toEqual({ kind: 'mfa_required', challengeToken: 'challenge-1' });
    const verified = await api.auth.mfaVerify({ challengeToken: 'challenge-1', code: '123456' });
    expect(verified.principal.roles).toEqual(['helper']);
    expect(verified.accessToken).toBeNull();
    expect(verified.expiresAt).toBeNull();

    const enrolled = await api.auth.mfaEnrollStart('challenge-2');
    expect(enrolled.recoveryCodes).toEqual(['AAAA-BBBB', 'CCCC-DDDD']);
    const confirmed = await api.auth.mfaEnrollConfirm({
      challengeToken: 'challenge-2',
      code: '123456',
    });
    expect(confirmed.principal.mfaEnabled).toBe(true);

    const steppedUp = await api.auth.stepUp('123456');
    expect(steppedUp.roles).toEqual(['helper']);
    const sessions = await api.auth.listSessions();
    expect(sessions).toHaveLength(2);
    expect(sessions[1]?.current).toBe(false);
    await api.auth.revokeSession('sess-2');
    await api.auth.changePassword({
      currentPassword: 'OldPass!2026',
      newPassword: 'NewStrongPass!2026',
    });
    await api.auth.logoutAll();
    expect(seen).toEqual(['register']);
  });

  it('maps account profile endpoints and surfaces parse errors on malformed DTOs', async () => {
    const api = makeApi();
    server.use(
      http.post(`${BASE}/v1/auth/login`, () =>
        HttpResponse.json({
          kind: 'authenticated',
          principal: principalDto(),
          access_token: 'tok',
          expires_at: new Date(Date.now() + 3_600_000).toISOString(),
        }),
      ),
      http.get(`${BASE}/v1/users/me`, () => HttpResponse.json(meDto({ department: 'Finance' }))),
      http.patch(`${BASE}/v1/users/me`, async ({ request }) => {
        expect(await jsonBody(request)).toEqual({
          display_name: 'Wanjiru M. Mwangi',
          department: 'Finance Ops',
          timezone: 'Europe/London',
        });
        return HttpResponse.json(meDto({ display_name: 'Wanjiru M. Mwangi', timezone: 'Europe/London' }));
      }),
    );
    await api.auth.login({ email: 'a@demo.example', password: 'x' });
    const profile = await api.account.getProfile();
    expect(profile.department).toBe('Finance');
    expect(profile.id).toBe('u-1');
    const updated = await api.account.updateProfile({
      displayName: 'Wanjiru M. Mwangi',
      department: 'Finance Ops',
      timezone: 'Europe/London',
    });
    expect(updated.displayName).toBe('Wanjiru M. Mwangi');

    server.use(
      http.get(
        `${BASE}/v1/users/me`,
        () => new HttpResponse(JSON.stringify({ id: 'u-1' }), {
          status: 200,
          headers: { 'content-type': 'application/json', 'x-request-id': 'req-parse-1' },
        }),
      ),
    );
    const parseError = await expectApiError(api.auth.getMe(), {
      kind: 'parse',
      requestId: 'req-parse-1',
    });
    expect(parseError.message).toContain('could not be read');
  });
});

describe('HTTP adapter ticket, comment and solution endpoints', () => {
  it('maps ticket listing, detail, events and all lifecycle mutations', async () => {
    const api = makeApi();
    const bodies: Record<string, unknown> = {};
    let idempotencyKey = '';
    let followUpKey = '';
    const capture = async (name: string, request: Request) => {
      bodies[name] = await jsonBody(request);
    };
    const ticketHandler = (name: string, method: 'post' | 'get' = 'post') =>
      http[method](`${BASE}/v1/tickets/:id/${name}`, async ({ request }) => {
        if (method === 'post') await capture(name, request);
        return HttpResponse.json(ticketDto({ id: 'tkt-1', status: 'in_progress', version: 4 }));
      });

    server.use(
      http.get(`${BASE}/v1/tickets`, ({ request }) => {
        const url = new URL(request.url);
        expect(url.searchParams.get('scope')).toBe('queue');
        expect(url.searchParams.get('status')).toBe('open');
        expect(url.searchParams.get('q')).toBe('printer');
        expect(url.searchParams.get('priority')).toBe('2');
        expect(url.searchParams.get('category_id')).toBe('cat-laptop');
        expect(url.searchParams.get('cursor')).toBe('cur-1');
        expect(url.searchParams.get('limit')).toBe('25');
        expect(url.searchParams.get('sort')).toBe('priority');
        expect(request.headers.get('authorization')).toBe('Bearer tok-1');
        return HttpResponse.json({ items: [ticketSummaryDto()], next_cursor: 'cur-2' });
      }),
      http.get(`${BASE}/v1/tickets/tkt-1`, () => HttpResponse.json(ticketDetailDto())),
      http.get(`${BASE}/v1/tickets/tkt-1/events`, () =>
        HttpResponse.json({ items: [eventDto(), eventDto({ id: 'evt-2', type: 'resolved' })] }),
      ),
      http.post(`${BASE}/v1/tickets`, async ({ request }) => {
        idempotencyKey = request.headers.get('idempotency-key') ?? '';
        await capture('create', request);
        return HttpResponse.json(ticketDto(), { status: 201 });
      }),
      http.post(`${BASE}/v1/tickets/tkt-1/follow-up`, async ({ request }) => {
        followUpKey = request.headers.get('idempotency-key') ?? '';
        await capture('follow-up', request);
        return HttpResponse.json(ticketDto({ id: 'tkt-2', parent_ticket_id: 'tkt-1' }), { status: 201 });
      }),
      ticketHandler('claim'),
      ticketHandler('assign'),
      ticketHandler('start'),
      ticketHandler('classify'),
      ticketHandler('resolve'),
      ticketHandler('confirm'),
      ticketHandler('still-broken'),
      ticketHandler('reopen'),
      ticketHandler('cancel'),
      ticketHandler('link'),
      http.post(`${BASE}/v1/tickets/bulk-reassign`, async ({ request }) => {
        await capture('bulk', request);
        return HttpResponse.json([ticketDto({ id: 'tkt-1', assignee_id: 'u-2' })]);
      }),
      http.post(`${BASE}/v1/auth/login`, () =>
        HttpResponse.json({
          kind: 'authenticated',
          principal: principalDto(),
          access_token: 'tok-1',
          expires_at: new Date(Date.now() + 3_600_000).toISOString(),
        }),
      ),
    );
    await api.auth.login({ email: 'a@demo.example', password: 'x' });

    const page = await api.tickets.list({
      scope: 'queue',
      status: 'open',
      q: 'printer',
      priority: 2,
      categoryId: 'cat-laptop',
      cursor: 'cur-1',
      limit: 25,
      sort: 'priority',
    });
    expect(page.nextCursor).toBe('cur-2');
    expect(page.items[0]).toEqual(
      expect.objectContaining({ id: 'tkt-1', categoryName: 'Laptop', requesterName: 'Wanjiru Mwangi' }),
    );
    const detail = await api.tickets.get('tkt-1');
    expect(detail.ticket.allowedActions).toEqual(['cancel', 'comment', 'attach']);
    expect(detail.events[0]?.data).toEqual({ priority: 2 });
    expect(detail.comments[0]?.body).toBe('Any update?');
    expect(detail.attachments[0]?.scanStatus).toBe('clean');
    expect(detail.solutionVersions[0]?.steps).toHaveLength(2);
    expect(detail.appointment?.slots[0]?.status).toBe('proposed');
    expect(detail.linkedTickets[0]?.id).toBe('tkt-1');
    const events = await api.tickets.getEvents('tkt-1');
    expect(events.map((event) => event.type)).toEqual(['created', 'resolved']);

    const createInput = {
      title: 'Laptop will not start',
      description: 'Black screen after update.',
      priority: 2 as const,
      categoryId: 'cat-laptop',
    };
    await api.tickets.create(createInput, { idempotencyKey: 'idem-1' });
    expect(idempotencyKey).toBe('idem-1');
    expect(bodies.create).toEqual({
      title: 'Laptop will not start',
      description: 'Black screen after update.',
      priority: 2,
      category_id: 'cat-laptop',
    });
    await api.tickets.createFollowUp('tkt-1', createInput, { idempotencyKey: 'idem-2' });
    expect(followUpKey).toBe('idem-2');

    await api.tickets.claim('tkt-1', 3);
    expect(bodies.claim).toEqual({ expected_version: 3 });
    await api.tickets.assign('tkt-1', { assigneeId: 'u-2' as never, expectedVersion: 3 });
    expect(bodies.assign).toEqual({ assignee_id: 'u-2', expected_version: 3 });
    await api.tickets.start('tkt-1', 3);
    expect(bodies.start).toEqual({ expected_version: 3 });
    await api.tickets.classify('tkt-1', {
      complexity: 'simple',
      categoryId: 'cat-laptop',
      expectedVersion: 3,
    });
    expect(bodies.classify).toEqual({
      complexity: 'simple',
      category_id: 'cat-laptop',
      expected_version: 3,
    });
    await api.tickets.resolve('tkt-1', 3);
    await api.tickets.confirmResolved('tkt-1', 3);
    await api.tickets.reportStillBroken('tkt-1', 3);
    await api.tickets.reopen('tkt-1', 3);
    await api.tickets.cancel('tkt-1', { reason: 'Fixed', expectedVersion: 3 });
    expect(bodies.cancel).toEqual({ reason: 'Fixed', expected_version: 3 });
    await api.tickets.link('tkt-1', { parentTicketId: 'tkt-2', expectedVersion: 3 });
    expect(bodies.link).toEqual({ parent_ticket_id: 'tkt-2', expected_version: 3 });
    expect(bodies.resolve).toEqual({ expected_version: 3 });
    expect(bodies.confirm).toEqual({ expected_version: 3 });
    expect(bodies['still-broken']).toEqual({ expected_version: 3 });
    expect(bodies.reopen).toEqual({ expected_version: 3 });

    const bulk = await api.tickets.bulkReassign({
      ticketIds: ['tkt-1'],
      assigneeId: 'u-2' as never,
    });
    expect(bulk[0]?.assigneeId).toBe('u-2');
    expect(bodies.bulk).toEqual({ ticket_ids: ['tkt-1'], assignee_id: 'u-2' });
  });

  it('maps comments, attachments with upload progress and polling, and solutions', async () => {
    const api = makeApi();
    const progress: number[] = [];
    let putInit: RequestInit | undefined;
    let pollCount = 0;
    const fetchSpy = ((input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).startsWith('https://upload.test/')) {
        putInit = init;
      }
      return globalThis.fetch(input, init);
    }) as typeof fetch;
    const wrapped = makeApi({ fetchImpl: fetchSpy, uploadPollAttempts: 2 });

    server.use(
      http.post(`${BASE}/v1/auth/login`, () =>
        HttpResponse.json({
          kind: 'authenticated',
          principal: principalDto(),
          access_token: 'tok-1',
          expires_at: new Date(Date.now() + 3_600_000).toISOString(),
        }),
      ),
      http.get(`${BASE}/v1/tickets/tkt-1/comments`, () =>
        HttpResponse.json({ items: [commentDto()] }),
      ),
      http.post(`${BASE}/v1/tickets/tkt-1/comments`, async ({ request }) => {
        expect(await jsonBody(request)).toEqual({ body: 'Internal note', internal: true });
        return HttpResponse.json(commentDto({ id: 'cmt-2', internal: true, body: 'Internal note' }));
      }),
      http.get(`${BASE}/v1/tickets/tkt-1/attachments`, () =>
        HttpResponse.json([attachmentDto({ scan_status: 'clean' })]),
      ),
      http.post(`${BASE}/v1/tickets/tkt-1/attachments`, async ({ request }) => {
        expect(await jsonBody(request)).toEqual({
          name: 'screen.png',
          size: 2048,
          mime_type: 'image/png',
        });
        return HttpResponse.json({
          attachment: attachmentDto(),
          upload_url: 'https://upload.test/signed/att-1',
          upload_method: 'PUT',
        });
      }),
      http.put('https://upload.test/signed/att-1', () => new HttpResponse(null, { status: 200 })),
      http.get(`${BASE}/v1/attachments/att-1`, () => {
        pollCount += 1;
        return HttpResponse.json(
          attachmentDto({ scan_status: pollCount >= 2 ? 'clean' : 'pending' }),
        );
      }),
      http.get(`${BASE}/v1/attachments/att-2`, () =>
        HttpResponse.json(attachmentDto({ id: 'att-2', scan_status: 'infected' })),
      ),
      http.get(`${BASE}/v1/tickets/tkt-1/solution`, () =>
        HttpResponse.json({ versions: [solutionVersionDto()] }),
      ),
      http.put(`${BASE}/v1/tickets/tkt-1/solution`, async ({ request }) => {
        expect(await jsonBody(request)).toEqual({ steps: ['Check cable', 'Restart'], expected_version: 3 });
        return HttpResponse.json(ticketDetailDto({ ticket: ticketDto({ status: 'awaiting_user', version: 4 }) }));
      }),
      http.put(`${BASE}/v1/tickets/tkt-1/solution/progress`, async ({ request }) => {
        expect(await jsonBody(request)).toEqual({ version: 1, step_id: 'step-1', completed: true });
        return HttpResponse.json(solutionVersionDto());
      }),
    );
    await wrapped.auth.login({ email: 'a@demo.example', password: 'x' });

    expect(await wrapped.comments.list('tkt-1')).toHaveLength(1);
    const added = await wrapped.comments.add('tkt-1', { body: 'Internal note', internal: true });
    expect(added.internal).toBe(true);
    expect(await wrapped.attachments.list('tkt-1')).toHaveLength(1);

    const uploaded = await wrapped.attachments.upload(
      'tkt-1',
      { name: 'screen.png', size: 2048, type: 'image/png' },
      { onProgress: (value) => progress.push(value) },
    );
    expect(progress).toEqual([20, 70, 100]);
    expect(pollCount).toBe(2);
    expect(uploaded.scanStatus).toBe('clean');
    expect(putInit?.method).toBe('PUT');
    expect(putInit?.credentials).toBe('omit');
    expect((putInit?.headers as Record<string, string>).Authorization).toBeUndefined();
    expect(putInit?.headers).toMatchObject({ 'Content-Type': 'image/png' });

    const directStatus = await wrapped.attachments.getStatus('att-2');
    expect(directStatus.scanStatus).toBe('infected');

    const versions = await wrapped.solutions.list('tkt-1');
    expect(versions[0]?.id).toBe('sol-1');
    const published = await wrapped.solutions.publish('tkt-1', {
      steps: ['Check cable', 'Restart'],
      expectedVersion: 3,
    });
    expect(published.ticket.status).toBe('awaiting_user');
    const progressed = await wrapped.solutions.setStepProgress('tkt-1', {
      version: 1,
      stepId: 'step-1',
      completed: true,
    });
    expect(progressed.version).toBe(1);
    void api;
  });
});

describe('HTTP adapter appointments, categories, admin, metrics and notifications', () => {
  it('maps scheduling, category, metrics, admin and notification endpoints', async () => {
    const api = makeApi();
    server.use(
      http.post(`${BASE}/v1/auth/login`, () =>
        HttpResponse.json({
          kind: 'authenticated',
          principal: principalDto({ roles: ['admin'] }),
          access_token: 'tok-admin',
          expires_at: new Date(Date.now() + 3_600_000).toISOString(),
        }),
      ),
      http.get(`${BASE}/v1/appointments`, ({ request }) => {
        expect(new URL(request.url).searchParams.get('scope')).toBe('upcoming');
        return HttpResponse.json([appointmentDto()]);
      }),
      http.post(`${BASE}/v1/tickets/tkt-1/appointments`, async ({ request }) => {
        expect(await jsonBody(request)).toEqual({
          slots: [{ start: '2026-06-16T09:00:00.000Z', end: '2026-06-16T10:00:00.000Z' }],
          expected_version: 3,
        });
        return HttpResponse.json(appointmentDto());
      }),
      http.post(`${BASE}/v1/appointments/counter`, async ({ request }) => {
        expect(await jsonBody(request)).toEqual({
          ticket_id: 'tkt-1',
          slots: [{ start: '2026-06-17T09:00:00.000Z', end: '2026-06-17T10:00:00.000Z' }],
          expected_version: 3,
        });
        return HttpResponse.json(appointmentDto({ rounds: 2 }));
      }),
      http.post(`${BASE}/v1/tickets/tkt-1/appointments/accept`, async ({ request }) => {
        expect(await jsonBody(request)).toEqual({ slot_id: 'slot-1', expected_version: 3 });
        return HttpResponse.json(appointmentDto({ status: 'confirmed' }));
      }),
      http.post(`${BASE}/v1/tickets/tkt-1/appointments/outcome`, async ({ request }) => {
        const body = await jsonBody(request);
        if (body.outcome === 'completed') {
          expect(body).toEqual({ outcome: 'completed', note: 'Done', expected_version: 3 });
          return HttpResponse.json(appointmentDto({ status: 'completed', outcome_note: 'Done' }));
        }
        expect(body).toEqual({ outcome: 'no_show', expected_version: 3 });
        return HttpResponse.json(appointmentDto({ status: 'no_show' }));
      }),
      http.post(`${BASE}/v1/appointments/apt-1/cancel`, async ({ request }) => {
        const body = await jsonBody(request);
        if ('reason' in body) {
          expect(body).toEqual({ reason: 'Office closed' });
          return HttpResponse.json(
            appointmentDto({ status: 'cancelled', outcome_note: 'Office closed' }),
          );
        }
        expect(body).toEqual({});
        return HttpResponse.json(appointmentDto({ status: 'cancelled' }));
      }),
      http.get(`${BASE}/v1/categories`, () =>
        HttpResponse.json({
          items: [
            {
              id: 'cat-hardware',
              name: 'Hardware',
              parent_id: null,
              active: true,
              order: 1,
              children: [
                categoryDto(),
                categoryDto({ id: 'cat-printer', name: 'Printer', active: false, order: 3 }),
              ],
            },
          ],
        }),
      ),
      http.post(`${BASE}/v1/categories`, async ({ request }) => {
        expect(await jsonBody(request)).toEqual({ name: 'Security', parent_id: null });
        return HttpResponse.json(categoryDto({ id: 'cat-security', name: 'Security', parent_id: null }));
      }),
      http.patch(`${BASE}/v1/categories/cat-security`, async ({ request }) => {
        expect(await jsonBody(request)).toEqual({
          name: 'Access',
          parent_id: 'cat-hardware',
          active: false,
          order: 4,
          expected_version: 2,
        });
        return HttpResponse.json(
          categoryDto({
            id: 'cat-security',
            name: 'Access',
            parent_id: 'cat-hardware',
            active: false,
            order: 4,
          }),
        );
      }),
      http.get(`${BASE}/v1/admin/metrics/dashboard`, ({ request }) => {
        const days = new URL(request.url).searchParams.get('days');
        if (days !== null) {
          expect(days).toBe('90');
        }
        return HttpResponse.json(dashboardDto());
      }),
      http.get(`${BASE}/v1/admin/users`, ({ request }) => {
        const url = new URL(request.url);
        expect(url.searchParams.get('q')).toBe('grace');
        expect(url.searchParams.get('cursor')).toBe('u-cur');
        expect(url.searchParams.get('limit')).toBe('10');
        return HttpResponse.json({
          items: [userDto({ id: 'u-2', display_name: 'Grace Njeri', roles: ['requester', 'helper'] })],
          next_cursor: null,
        });
      }),
      http.patch(`${BASE}/v1/admin/users/u-2`, async ({ request }) => {
        expect(await jsonBody(request)).toEqual({ roles: ['requester', 'helper'], active: false });
        return HttpResponse.json(
          userDto({ id: 'u-2', display_name: 'Grace Njeri', roles: ['requester', 'helper'], active: false }),
        );
      }),
      http.get(`${BASE}/v1/admin/audit`, ({ request }) => {
        const url = new URL(request.url);
        expect(url.searchParams.get('q')).toBe('ticket');
        expect(url.searchParams.get('actor_id')).toBe('u-1');
        expect(url.searchParams.get('resource_type')).toBe('ticket');
        expect(url.searchParams.get('from')).toBe('2026-06-01T00:00:00.000Z');
        expect(url.searchParams.get('to')).toBe('2026-06-15T00:00:00.000Z');
        expect(url.searchParams.get('cursor')).toBe('a-cur');
        expect(url.searchParams.get('limit')).toBe('5');
        return HttpResponse.json({ items: [auditEntryDto()], next_cursor: 'a-cur-2' });
      }),
      http.post(`${BASE}/v1/admin/audit/verify`, () =>
        HttpResponse.json({
          valid: true,
          checked_entries: 42,
          verified_at: NOW,
          message: 'All 42 audit entries verified. The chain is intact.',
        }),
      ),
      http.get(`${BASE}/v1/notifications`, ({ request }) => {
        const url = new URL(request.url);
        expect(url.searchParams.get('unread_only')).toBe('true');
        expect(url.searchParams.get('cursor')).toBe('n-cur');
        expect(url.searchParams.get('limit')).toBe('5');
        return HttpResponse.json({ items: [notificationDto()], next_cursor: null });
      }),
      http.put(`${BASE}/v1/notifications/ntf-1/read`, () =>
        HttpResponse.json(notificationDto({ read: true })),
      ),
      http.put(`${BASE}/v1/notifications/read-all`, () => new HttpResponse(null, { status: 204 })),
      http.get(`${BASE}/v1/notifications/preferences`, () =>
        HttpResponse.json({
          email_updates: true,
          in_app_updates: true,
          appointment_reminders: true,
        }),
      ),
      http.put(`${BASE}/v1/notifications/preferences`, async ({ request }) => {
        expect(await jsonBody(request)).toEqual({
          email_updates: false,
          in_app_updates: true,
          appointment_reminders: false,
        });
        return HttpResponse.json({
          email_updates: false,
          in_app_updates: true,
          appointment_reminders: false,
        });
      }),
    );
    await api.auth.login({ email: 'admin@demo.example', password: 'x' });

    const appointments = await api.appointments.list({ scope: 'upcoming' });
    expect(appointments[0]?.status).toBe('proposed');
    const proposed = await api.appointments.propose('tkt-1', {
      slots: [{ start: '2026-06-16T09:00:00.000Z', end: '2026-06-16T10:00:00.000Z' }],
      expectedVersion: 3,
    });
    expect(proposed.id).toBe('apt-1');
    const counter = await api.appointments.counter('tkt-1', {
      slots: [{ start: '2026-06-17T09:00:00.000Z', end: '2026-06-17T10:00:00.000Z' }],
      expectedVersion: 3,
    });
    expect(counter.rounds).toBe(2);
    const accepted = await api.appointments.accept('tkt-1', {
      slotId: 'slot-1',
      expectedVersion: 3,
    });
    expect(accepted.status).toBe('confirmed');
    const outcome = await api.appointments.recordOutcome('tkt-1', {
      outcome: 'completed',
      note: 'Done',
      expectedVersion: 3,
    });
    expect(outcome.status).toBe('completed');
    const outcomeWithoutNote = await api.appointments.recordOutcome('tkt-1', {
      outcome: 'no_show',
      expectedVersion: 3,
    });
    expect(outcomeWithoutNote.id).toBe('apt-1');
    const cancelled = await api.appointments.cancel('apt-1', { reason: 'Office closed' });
    expect(cancelled.status).toBe('cancelled');
    await api.appointments.cancel('apt-1');

    const tree = await api.categories.list();
    expect(tree.items[0]?.children).toHaveLength(2);
    const created = await api.categories.create({ name: 'Security', parentId: null });
    expect(created.id).toBe('cat-security');
    const updated = await api.categories.update('cat-security', {
      name: 'Access',
      parentId: 'cat-hardware' as never,
      active: false,
      order: 4,
      expectedVersion: 2,
    });
    expect(updated.active).toBe(false);

    const metrics = await api.metrics.getDashboard({ days: 90 });
    expect(metrics.totals.total).toBe(60);
    expect(metrics.growth[0]?.current30).toBe(12);
    expect(metrics.workload[0]?.resolved30).toBe(7);
    expect(metrics.resolution[0]?.averageHours).toBe(4.2);
    expect(metrics.spikes[0]?.categoryName).toBe('Printer');
    expect(metrics.upcomingVisits[0]?.id).toBe('tkt-1');
    await api.metrics.getDashboard();

    const users = await api.admin.listUsers({ q: 'grace', cursor: 'u-cur', limit: 10 });
    expect(users.nextCursor).toBeNull();
    expect(users.items[0]?.roles).toEqual(['requester', 'helper']);
    const updatedUser = await api.admin.updateUser('u-2', {
      roles: ['requester', 'helper'],
      active: false,
    });
    expect(updatedUser.active).toBe(false);
    const audit = await api.admin.listAudit({
      q: 'ticket',
      actorId: 'u-1',
      resourceType: 'ticket',
      from: '2026-06-01T00:00:00.000Z',
      to: '2026-06-15T00:00:00.000Z',
      cursor: 'a-cur',
      limit: 5,
    });
    expect(audit.nextCursor).toBe('a-cur-2');
    expect(audit.items[0]?.metadata).toEqual({ priority: 2 });
    const verification = await api.admin.verifyAudit();
    expect(verification.valid).toBe(true);
    expect(verification.checkedEntries).toBe(42);

    const notifications = await api.notifications.list({
      unreadOnly: true,
      cursor: 'n-cur',
      limit: 5,
    });
    expect(notifications.items[0]?.read).toBe(false);
    const read = await api.notifications.markRead('ntf-1');
    expect(read.read).toBe(true);
    await api.notifications.markAllRead();
    expect(await api.notifications.getPreferences()).toEqual({
      emailUpdates: true,
      inAppUpdates: true,
      appointmentReminders: true,
    });
    expect(
      await api.notifications.updatePreferences({
        emailUpdates: false,
        inAppUpdates: true,
        appointmentReminders: false,
      }),
    ).toEqual({ emailUpdates: false, inAppUpdates: true, appointmentReminders: false });
  });
});

describe('HTTP adapter refresh, step-up and session expiry', () => {
  it('single-flights concurrent 401s, refreshes once and retries original requests', async () => {
    const api = makeApi();
    const reasons: string[] = [];
    api.onSessionChange((reason) => reasons.push(reason));
    let refreshCount = 0;
    let ticketCalls = 0;
    const seenTokens: string[] = [];
    server.use(
      http.post(`${BASE}/v1/auth/login`, () =>
        HttpResponse.json({
          kind: 'authenticated',
          principal: principalDto(),
          access_token: 'expired-token',
          expires_at: new Date(Date.now() + 3_600_000).toISOString(),
        }),
      ),
      http.post(`${BASE}/v1/auth/refresh`, async () => {
        refreshCount += 1;
        await new Promise((resolve) => setTimeout(resolve, 20));
        return HttpResponse.json({
          access_token: 'fresh-token',
          expires_at: new Date(Date.now() + 3_600_000).toISOString(),
        });
      }),
      http.get(`${BASE}/v1/tickets`, ({ request }) => {
        ticketCalls += 1;
        const auth = request.headers.get('authorization') ?? '';
        seenTokens.push(auth);
        if (auth !== 'Bearer fresh-token') {
          return HttpResponse.json(
            { type: 'urn:helpdesk:problem:unauthenticated', title: 'Unauthorized', detail: 'Sign in again.' },
            { status: 401, headers: { 'content-type': 'application/problem+json' } },
          );
        }
        return HttpResponse.json({ items: [ticketSummaryDto()], next_cursor: null });
      }),
    );
    await api.auth.login({ email: 'a@demo.example', password: 'x' });
    const [first, second] = await Promise.all([
      api.tickets.list({ scope: 'mine' }),
      api.tickets.list({ scope: 'mine' }),
    ]);
    expect(first.items).toHaveLength(1);
    expect(second.items).toHaveLength(1);
    expect(refreshCount).toBe(1);
    expect(ticketCalls).toBeGreaterThanOrEqual(4);
    expect(seenTokens.filter((token) => token === 'Bearer fresh-token')).toHaveLength(2);
    expect(reasons).toEqual([]);
  });

  it('retries 409 refresh-in-progress with Retry-After capped at 2s and signs out after exhaustion', async () => {
    const sleeps: number[] = [];
    const api = makeApi({
      sleep: (ms) => {
        sleeps.push(ms);
        return Promise.resolve();
      },
    });
    const reasons: string[] = [];
    api.onSessionChange((reason) => reasons.push(reason));
    let refreshCount = 0;
    server.use(
      http.post(`${BASE}/v1/auth/login`, () =>
        HttpResponse.json({
          kind: 'authenticated',
          principal: principalDto(),
          access_token: 'old',
          expires_at: new Date(Date.now() + 3_600_000).toISOString(),
        }),
      ),
      http.get(`${BASE}/v1/tickets`, ({ request }) =>
        request.headers.get('authorization') === 'Bearer new'
          ? HttpResponse.json({ items: [], next_cursor: null })
          : HttpResponse.json(
              { type: 'urn:helpdesk:problem:unauthenticated', title: 'Unauthorized' },
              { status: 401, headers: { 'content-type': 'application/problem+json' } },
            ),
      ),
      http.post(`${BASE}/v1/auth/refresh`, () => {
        refreshCount += 1;
        if (refreshCount <= 2) {
          return HttpResponse.json(
            {
              type: 'urn:helpdesk:problem:refresh-in-progress',
              title: 'Refresh already in progress',
            },
            {
              status: 409,
              headers: { 'content-type': 'application/problem+json', 'retry-after': '9' },
            },
          );
        }
        return HttpResponse.json({
          access_token: 'new',
          expires_at: new Date(Date.now() + 3_600_000).toISOString(),
        });
      }),
    );
    await api.auth.login({ email: 'a@demo.example', password: 'x' });
    const page = await api.tickets.list({ scope: 'mine' });
    expect(page.items).toEqual([]);
    expect(refreshCount).toBe(3);
    expect(sleeps).toEqual([2000, 2000]);
    expect(reasons).toEqual([]);

    server.use(
      http.post(`${BASE}/v1/auth/refresh`, () =>
        HttpResponse.json(
          { type: 'urn:helpdesk:problem:refresh-in-progress', title: 'Refresh race' },
          { status: 409, headers: { 'content-type': 'application/problem+json' } },
        ),
      ),
      http.get(`${BASE}/v1/tickets`, () =>
        HttpResponse.json(
          { type: 'urn:helpdesk:problem:unauthenticated', title: 'Unauthorized' },
          { status: 401, headers: { 'content-type': 'application/problem+json' } },
        ),
      ),
    );
    await expectApiError(api.tickets.list({ scope: 'mine' }), { status: 401 });
    expect(refreshCount).toBe(3);
    expect(reasons).toEqual(['expired']);
  });

  it('emits signed_out(expired) when refresh returns 401 and does not retry more than once', async () => {
    const api = makeApi();
    const reasons: string[] = [];
    api.onSessionChange((reason) => reasons.push(reason));
    let refreshCount = 0;
    let ticketCount = 0;
    server.use(
      http.post(`${BASE}/v1/auth/login`, () =>
        HttpResponse.json({
          kind: 'authenticated',
          principal: principalDto(),
          access_token: 'old',
          expires_at: new Date(Date.now() + 3_600_000).toISOString(),
        }),
      ),
      http.get(`${BASE}/v1/tickets`, () => {
        ticketCount += 1;
        return HttpResponse.json(
          { type: 'urn:helpdesk:problem:unauthenticated', title: 'Unauthorized', detail: 'Expired' },
          { status: 401, headers: { 'content-type': 'application/problem+json' } },
        );
      }),
      http.post(`${BASE}/v1/auth/refresh`, () => {
        refreshCount += 1;
        return HttpResponse.json(
          { type: 'urn:helpdesk:problem:unauthenticated', title: 'Refresh failed' },
          { status: 401, headers: { 'content-type': 'application/problem+json' } },
        );
      }),
    );
    await api.auth.login({ email: 'a@demo.example', password: 'x' });
    await expectApiError(api.tickets.list({ scope: 'mine' }), { status: 401 });
    expect(refreshCount).toBe(1);
    expect(ticketCount).toBe(1);
    expect(reasons).toEqual(['expired']);

    // A subsequent request still attempts restore but does not duplicate signed_out.
    await expectApiError(api.tickets.list({ scope: 'mine' }), { status: 401 });
    expect(reasons).toEqual(['expired']);
  });

  it('treats step-up 401 as kind step_up without refresh or retry', async () => {
    const api = makeApi();
    let refreshCount = 0;
    let ticketCount = 0;
    server.use(
      http.post(`${BASE}/v1/auth/login`, () =>
        HttpResponse.json({
          kind: 'authenticated',
          principal: principalDto({ roles: ['admin'] }),
          access_token: 'admin-token',
          expires_at: new Date(Date.now() + 3_600_000).toISOString(),
        }),
      ),
      http.post(`${BASE}/v1/admin/audit/verify`, () => {
        ticketCount += 1;
        return HttpResponse.json(
          { type: 'urn:helpdesk:problem:step-up-required', title: 'Step up required', detail: 'Confirm MFA.' },
          {
            status: 401,
            headers: {
              'content-type': 'application/problem+json',
              'www-authenticate': 'Bearer error="insufficient_user_authentication"',
            },
          },
        );
      }),
      http.post(`${BASE}/v1/auth/refresh`, () => {
        refreshCount += 1;
        return HttpResponse.json({ access_token: 'new', expires_at: NOW });
      }),
    );
    await api.auth.login({ email: 'admin@demo.example', password: 'x' });
    const error = await expectApiError(api.admin.verifyAudit(), {
      kind: 'step_up',
      status: 401,
      title: 'Step up required',
      detail: 'Confirm MFA.',
    });
    expect(error.retryable).toBe(false);
    expect(refreshCount).toBe(0);
    expect(ticketCount).toBe(1);
  });

  it('uses Web Locks when available for refresh serialization', async () => {
    const request = vi.fn(async (_name: string, callback: () => Promise<boolean>) => callback());
    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      value: { request },
    });
    try {
      const api = makeApi();
      let refreshCount = 0;
      server.use(
        http.post(`${BASE}/v1/auth/login`, () =>
          HttpResponse.json({
            kind: 'authenticated',
            principal: principalDto(),
            access_token: 'old',
            expires_at: new Date(Date.now() + 3_600_000).toISOString(),
          }),
        ),
        http.get(`${BASE}/v1/tickets`, ({ request }) =>
          request.headers.get('authorization') === 'Bearer new'
            ? HttpResponse.json({ items: [], next_cursor: null })
            : HttpResponse.json(
                { type: 'urn:helpdesk:problem:unauthenticated', title: 'Unauthorized' },
                { status: 401, headers: { 'content-type': 'application/problem+json' } },
              ),
        ),
        http.post(`${BASE}/v1/auth/refresh`, () => {
          refreshCount += 1;
          return HttpResponse.json({
            access_token: 'new',
            expires_at: new Date(Date.now() + 3_600_000).toISOString(),
          });
        }),
      );
      await api.auth.login({ email: 'a@demo.example', password: 'x' });
      await api.tickets.list({ scope: 'mine' });
      expect(refreshCount).toBe(1);
      expect(request).toHaveBeenCalledWith('helpdesk-auth-refresh', expect.any(Function));
    } finally {
      Reflect.deleteProperty(navigator, 'locks');
    }
  });

  it('proactively refreshes shortly before expiry and on focus when close to expiry', async () => {
    const refreshTimes: number[] = [];
    const proactive = makeApi({
      proactiveLeadMs: 40,
      proactiveJitterMs: 0,
      focusWindowMs: 60_000,
    });
    server.use(
      http.post(`${BASE}/v1/auth/login`, () =>
        HttpResponse.json({
          kind: 'authenticated',
          principal: principalDto(),
          access_token: 'near-expiry',
          expires_at: new Date(Date.now() + 60).toISOString(),
        }),
      ),
      http.post(`${BASE}/v1/auth/refresh`, () => {
        refreshTimes.push(Date.now());
        return HttpResponse.json({
          access_token: 'extended',
          expires_at: new Date(Date.now() + 3_600_000).toISOString(),
        });
      }),
    );
    await proactive.auth.login({ email: 'a@demo.example', password: 'x' });
    await vi.waitFor(() => expect(refreshTimes).toHaveLength(1), { timeout: 500 });

    const focusApi = makeApi({
      proactiveLeadMs: 0,
      proactiveJitterMs: 0,
      focusWindowMs: 60_000,
    });
    let focusedRefresh = 0;
    server.use(
      http.post(`${BASE}/v1/auth/login`, () =>
        HttpResponse.json({
          kind: 'authenticated',
          principal: principalDto(),
          access_token: 'focus-token',
          expires_at: new Date(Date.now() + 500).toISOString(),
        }),
      ),
      http.post(`${BASE}/v1/auth/refresh`, () => {
        focusedRefresh += 1;
        return HttpResponse.json({
          access_token: 'focus-extended',
          expires_at: new Date(Date.now() + 3_600_000).toISOString(),
        });
      }),
    );
    await focusApi.auth.login({ email: 'a@demo.example', password: 'x' });
    window.dispatchEvent(new Event('focus'));
    await vi.waitFor(() => expect(focusedRefresh).toBe(1), { timeout: 500 });
  });
});
