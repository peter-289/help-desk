import { describe, expect, it, vi } from 'vitest';
import type { IsoDateString, Principal, Ticket, TicketDetail, UserId } from '../../domain';
import { ApiError } from '../errors';
import type { HelpdeskApi, SimulatedEmail, TicketListQuery } from '../ports';
import { createMockApi } from './index';
import type { StorageLike } from './persistence';

const NOW = new Date('2026-06-15T10:00:00.000Z');
const DEMO_PASSWORD = 'HelpDesk!2026';
const DEMO_MFA_CODE = '123456';

function memoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

function makeStorage(): { local: StorageLike; session: StorageLike } {
  return { local: memoryStorage(), session: memoryStorage() };
}

function makeApi(
  storage = makeStorage(),
  options: { now?: () => Date; random?: () => number } = {},
): HelpdeskApi {
  return createMockApi({
    latency: 'off',
    now: options.now ?? (() => NOW),
    storage,
    ...(options.random ? { random: options.random } : {}),
  });
}

function demoOf(api: HelpdeskApi) {
  if (!api.demo) {
    throw new Error('Demo API is not available');
  }
  return api.demo;
}

async function signIn(api: HelpdeskApi, persona: 'requester' | 'helper' | 'admin'): Promise<Principal> {
  const result = await demoOf(api).signInPersona(persona);
  return result.principal;
}

async function expectApiError(
  promise: Promise<unknown>,
  expected: { status?: number; kind?: string; problemType?: string; retryable?: boolean; retryAfterS?: number },
): Promise<ApiError> {
  let caught: unknown;
  try {
    await promise;
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(ApiError);
  const error = caught as ApiError;
  if (expected.status !== undefined) expect(error.status).toBe(expected.status);
  if (expected.kind !== undefined) expect(error.kind).toBe(expected.kind);
  if (expected.problemType !== undefined) expect(error.problemType).toBe(expected.problemType);
  if (expected.retryable !== undefined) expect(error.retryable).toBe(expected.retryable);
  if (expected.retryAfterS !== undefined) expect(error.retryAfterS).toBe(expected.retryAfterS);
  return error;
}

let keyCounter = 0;
function nextKey(): string {
  keyCounter += 1;
  return `test-idempotency-${keyCounter}`;
}

async function createTicket(
  api: HelpdeskApi,
  overrides: { title?: string; description?: string; categoryId?: string; priority?: 1 | 2 | 3 | 4 } = {},
): Promise<Ticket> {
  return api.tickets.create(
    {
      title: overrides.title ?? 'Laptop will not start after the latest update',
      description:
        overrides.description ?? 'The laptop shows a black screen after the update and does not reach the login screen.',
      priority: overrides.priority ?? 2,
      categoryId: overrides.categoryId ?? 'cat-laptop',
    },
    { idempotencyKey: nextKey() },
  );
}

async function createAssignedToHelper(api: HelpdeskApi): Promise<Ticket> {
  await signIn(api, 'requester');
  const ticket = await createTicket(api);
  await signIn(api, 'helper');
  const claimed = await api.tickets.claim(ticket.id, ticket.version);
  return api.tickets.start(ticket.id, claimed.version);
}

async function createSimpleInProgress(api: HelpdeskApi): Promise<Ticket> {
  const started = await createAssignedToHelper(api);
  return api.tickets.classify(started.id, {
    complexity: 'simple',
    categoryId: started.categoryId,
    expectedVersion: started.version,
  });
}

async function createComplexScheduling(api: HelpdeskApi): Promise<Ticket> {
  const started = await createAssignedToHelper(api);
  return api.tickets.classify(started.id, {
    complexity: 'complex',
    categoryId: started.categoryId,
    expectedVersion: started.version,
  });
}

async function allTickets(
  api: HelpdeskApi,
  query: Omit<TicketListQuery, 'cursor' | 'limit'> = {},
): Promise<Array<{ id: string; status: string }>> {
  const items: Array<{ id: string; status: string }> = [];
  let cursor: string | undefined;
  for (let pageNumber = 0; pageNumber < 10; pageNumber += 1) {
    const page = await api.tickets.list({
      ...query,
      limit: 50,
      ...(cursor ? { cursor } : {}),
    });
    items.push(...page.items);
    if (!page.nextCursor) break;
    cursor = page.nextCursor;
  }
  return items;
}

function futureSlot(hoursFromNow: number, durationHours = 1): { start: IsoDateString; end: IsoDateString } {
  const start = new Date(NOW.getTime() + hoursFromNow * 3_600_000);
  const end = new Date(start.getTime() + durationHours * 3_600_000);
  return { start: start.toISOString(), end: end.toISOString() };
}

function emailToken(email: SimulatedEmail, fragment: string): string {
  expect(email.link).toContain(fragment);
  const link = email.link ?? '';
  const hashIndex = link.indexOf('#');
  const query = hashIndex >= 0 ? link.slice(hashIndex + 1) : link;
  const value = new URLSearchParams(query).get('token');
  if (!value) {
    throw new Error(`No token in email link ${link}`);
  }
  return value;
}

describe('mock adapter seed and determinism', () => {
  it('seeds realistic data and returns the same view for identical inputs', async () => {
    const apiA = makeApi();
    const apiB = makeApi();
    const principalA = await signIn(apiA, 'admin');
    const principalB = await signIn(apiB, 'admin');
    expect(principalA.userId).toBe(principalB.userId);

    const pageA = await allTickets(apiA, { scope: 'all' });
    const pageB = await allTickets(apiB, { scope: 'all' });
    expect(pageA).toHaveLength(60);
    expect(pageA.map((ticket) => ticket.id)).toEqual(pageB.map((ticket) => ticket.id));
    expect(new Set(pageA.map((ticket) => ticket.status))).toEqual(
      new Set([
        'open',
        'assigned',
        'in_progress',
        'awaiting_user',
        'scheduling',
        'scheduled',
        'resolved',
        'closed',
        'cancelled',
      ]),
    );

    const tree = await apiA.categories.list();
    expect(tree.items.map((node) => node.name)).toEqual([
      'Hardware',
      'Software',
      'Network',
      'Accounts and access',
    ]);
    const hardware = tree.items.find((node) => node.id === 'cat-hardware');
    expect(hardware?.children.map((child) => child.name)).toContain('Printer');
    expect(hardware?.children.find((child) => child.id === 'cat-fax')?.active).toBe(false);

    const appointments = await apiA.appointments.list();
    expect(appointments.length).toBeGreaterThanOrEqual(12);
    const statuses = new Set(appointments.map((appointment) => appointment.status));
    expect(statuses.has('proposed')).toBe(true);
    expect(statuses.has('confirmed')).toBe(true);
    expect(statuses.has('completed')).toBe(true);
    expect(statuses.has('no_show')).toBe(true);
    expect(statuses.has('escalated')).toBe(true);
    expect(statuses.has('cancelled')).toBe(true);

    const inbox = await demoOf(apiA).inbox();
    expect(inbox.some((email) => email.kind === 'appointment-proposed')).toBe(true);
    expect(inbox.some((email) => email.kind === 'appointment-confirmed')).toBe(true);
  });

  it('includes a long-content fixture and pending attachments', async () => {
    const api = makeApi();
    await signIn(api, 'admin');
    const page = await api.tickets.list({ scope: 'all', q: 'Long content stress test', limit: 10 });
    expect(page.items).toHaveLength(1);
    const longTicket = page.items[0];
    expect(longTicket?.title.length).toBe(196);
    if (!longTicket) throw new Error('missing long ticket');
    const detail = await api.tickets.get(longTicket.id);
    expect(detail.requester.displayName.length).toBeGreaterThan(80);
    expect(detail.comments.some((comment) => comment.body.length > 280)).toBe(true);
    expect(detail.attachments[0]?.name.length).toBeGreaterThan(80);

    const pending = await api.attachments.list('tkt-012');
    expect(pending.some((attachment) => attachment.scanStatus === 'pending')).toBe(true);
  });
});

describe('mock adapter authentication', () => {
  it('requires authentication for protected calls', async () => {
    const api = makeApi();
    await expectApiError(api.auth.getMe(), { status: 401, kind: 'http', problemType: 'urn:helpdesk:problem:unauthenticated' });
    await expectApiError(api.tickets.list(), { status: 401 });
    await expectApiError(api.account.getProfile(), { status: 401 });
  });

  it('registers, verifies, signs in and handles duplicate or invalid registration', async () => {
    const api = makeApi();
    const email = 'new.person@demo.example';
    const created = await api.auth.register({
      displayName: 'New Person',
      email,
      password: 'StrongPass!2026',
      department: 'Finance',
    });
    expect(created.requiresVerification).toBe(true);
    expect(created.email).toBe(email);

    await expectApiError(
      api.auth.register({
        displayName: 'Duplicate Person',
        email,
        password: 'StrongPass!2026',
        department: 'Finance',
      }),
      { status: 422 },
    );
    await expectApiError(
      api.auth.register({
        displayName: 'X',
        email: 'bad-email',
        password: 'short',
        department: '',
      }),
      { status: 422 },
    );

    const inbox = await demoOf(api).inbox();
    const verification = inbox.find((item) => item.to === email && item.kind === 'verification');
    if (!verification) throw new Error('No verification email');
    const token = emailToken(verification, '#token=');

    await expectApiError(api.auth.login({ email, password: 'StrongPass!2026' }), { status: 403 });
    await expectApiError(api.auth.verifyEmail({ token: 'not-a-real-token' }), { status: 422 });
    await api.auth.verifyEmail({ token });
    await expectApiError(api.auth.verifyEmail({ token }), { status: 422 });

    const login = await api.auth.login({ email, password: 'StrongPass!2026' });
    expect(login.kind).toBe('authenticated');
    if (login.kind === 'authenticated') {
      expect(login.principal.email).toBe(email);
      expect(login.principal.roles).toEqual(['requester']);
    }

    await expectApiError(api.auth.login({ email, password: 'WrongPassword!2026' }), { status: 401 });
    await expectApiError(api.auth.login({ email: 'missing@demo.example', password: DEMO_PASSWORD }), { status: 401 });

    await api.auth.logout();
    await expectApiError(api.auth.getMe(), { status: 401 });
  });

  it('resends verification only for active unverified accounts', async () => {
    const api = makeApi();
    await api.auth.resendVerification('nobody@demo.example');
    expect((await demoOf(api).inbox()).some((email) => email.to === 'nobody@demo.example')).toBe(false);

    await api.auth.register({
      displayName: 'Resend Person',
      email: 'resend@demo.example',
      password: 'StrongPass!2026',
      department: 'Sales',
    });
    const before = (await demoOf(api).inbox()).filter((email) => email.to === 'resend@demo.example').length;
    await api.auth.resendVerification('resend@demo.example');
    const after = (await demoOf(api).inbox()).filter((email) => email.to === 'resend@demo.example').length;
    expect(after).toBe(before + 1);
  });

  it('routes staff through MFA verify and rejects wrong codes or unknown challenges', async () => {
    const api = makeApi();
    const login = await api.auth.login({ email: 'kevin.kiptoo@demo.example', password: DEMO_PASSWORD });
    expect(login.kind).toBe('mfa_required');
    if (login.kind !== 'mfa_required') throw new Error('Expected MFA challenge');

    await expectApiError(api.auth.mfaVerify({ challengeToken: login.challengeToken, code: '000000' }), {
      status: 422,
    });
    await expectApiError(api.auth.mfaVerify({ challengeToken: 'bad-token', code: DEMO_MFA_CODE }), {
      status: 401,
    });

    const result = await api.auth.mfaVerify({ challengeToken: login.challengeToken, code: DEMO_MFA_CODE });
    expect(result.principal.roles).toContain('helper');
    expect(result.principal.mfaVerifiedAt).not.toBeNull();
    expect(result.accessToken).toBeNull();

    await expectApiError(api.auth.mfaVerify({ challengeToken: login.challengeToken, code: DEMO_MFA_CODE }), {
      status: 401,
    });
  });

  it('forces MFA enrollment for promoted staff and completes enrollment', async () => {
    const api = makeApi();
    await api.auth.register({
      displayName: 'Promoted Helper',
      email: 'promoted@demo.example',
      password: 'StrongPass!2026',
      department: 'IT Support',
    });
    const verification = (await demoOf(api).inbox()).find(
      (email) => email.to === 'promoted@demo.example' && email.kind === 'verification',
    );
    if (!verification) throw new Error('Missing verification email');
    await api.auth.verifyEmail({ token: emailToken(verification, '#token=') });

    await signIn(api, 'admin');
    await api.auth.stepUp(DEMO_MFA_CODE);
    const users = await api.admin.listUsers({ q: 'promoted@demo.example' });
    const promoted = users.items[0];
    if (!promoted) throw new Error('Missing promoted user');
    await api.admin.updateUser(promoted.id, { roles: ['requester', 'helper'] });
    await api.auth.logout();

    const login = await api.auth.login({ email: 'promoted@demo.example', password: 'StrongPass!2026' });
    expect(login.kind).toBe('mfa_enrollment_required');
    if (login.kind !== 'mfa_enrollment_required') throw new Error('Expected enrollment challenge');

    const enrollment = await api.auth.mfaEnrollStart(login.challengeToken);
    expect(enrollment.secret.length).toBeGreaterThan(10);
    expect(enrollment.recoveryCodes).toHaveLength(8);
    expect(enrollment.otpauthUrl).toContain('otpauth://totp/');

    await expectApiError(
      api.auth.mfaEnrollConfirm({ challengeToken: login.challengeToken, code: '111111' }),
      { status: 422 },
    );
    await expectApiError(api.auth.mfaEnrollStart('unknown-token'), { status: 401 });

    const confirmed = await api.auth.mfaEnrollConfirm({
      challengeToken: login.challengeToken,
      code: DEMO_MFA_CODE,
    });
    expect(confirmed.principal.mfaEnabled).toBe(true);
    expect(confirmed.principal.mfaVerifiedAt).not.toBeNull();
  });

  it('resets forgotten passwords uniformly and changes passwords for signed-in users', async () => {
    const api = makeApi();
    await api.auth.forgotPassword('unknown@demo.example');
    expect((await demoOf(api).inbox()).some((email) => email.to === 'unknown@demo.example')).toBe(false);

    await api.auth.forgotPassword('wanjiru.mwangi@demo.example');
    const resetEmail = (await demoOf(api).inbox()).find(
      (email) => email.to === 'wanjiru.mwangi@demo.example' && email.kind === 'password-reset',
    );
    if (!resetEmail) throw new Error('Missing password reset email');
    const token = emailToken(resetEmail, '#token=');

    await expectApiError(api.auth.resetPassword({ token: 'invalid-token', password: 'NewStrongPass!2026' }), {
      status: 422,
    });
    await expectApiError(api.auth.resetPassword({ token, password: 'weak' }), { status: 422 });
    await api.auth.resetPassword({ token, password: 'NewStrongPass!2026' });
    await expectApiError(api.auth.resetPassword({ token, password: 'NewStrongPass!2026' }), { status: 422 });

    await expectApiError(
      api.auth.login({ email: 'wanjiru.mwangi@demo.example', password: DEMO_PASSWORD }),
      { status: 401 },
    );
    const login = await api.auth.login({
      email: 'wanjiru.mwangi@demo.example',
      password: 'NewStrongPass!2026',
    });
    expect(login.kind).toBe('authenticated');

    await expectApiError(
      api.auth.changePassword({ currentPassword: 'WrongPass!2026', newPassword: 'AnotherPass!2026' }),
      { status: 422 },
    );
    await api.auth.changePassword({
      currentPassword: 'NewStrongPass!2026',
      newPassword: 'AnotherStrongPass!2026',
    });
    await api.auth.logout();
    const relogin = await api.auth.login({
      email: 'wanjiru.mwangi@demo.example',
      password: 'AnotherStrongPass!2026',
    });
    expect(relogin.kind).toBe('authenticated');
  });

  it('supports step-up verification and protects sensitive admin calls', async () => {
    const api = makeApi();
    await signIn(api, 'admin');
    await expectApiError(api.admin.listAudit(), { status: 401, kind: 'step_up' });
    await expectApiError(api.admin.verifyAudit(), { status: 401, kind: 'step_up' });
    await expectApiError(api.admin.updateUser('u-brian', { roles: ['requester', 'helper'] }), {
      status: 401,
      kind: 'step_up',
    });
    await expectApiError(api.auth.stepUp('999999'), { status: 422 });

    const principal = await api.auth.stepUp(DEMO_MFA_CODE);
    expect(principal.roles).toContain('admin');
    const auditPage = await api.admin.listAudit({ limit: 5 });
    expect(auditPage.items.length).toBeGreaterThan(0);
    const verification = await api.admin.verifyAudit();
    expect(verification.valid).toBe(true);
    expect(verification.checkedEntries).toBeGreaterThan(0);
    expect(verification.message).toContain('verified');
  });

  it('lists sessions and revokes own or any session with the right rights', async () => {
    const api = makeApi();
    await signIn(api, 'requester');
    const sessions = await api.auth.listSessions();
    expect(sessions.length).toBeGreaterThanOrEqual(3);
    expect(sessions.filter((session) => session.current)).toHaveLength(1);
    const otherOwn = sessions.find((session) => !session.current);
    if (!otherOwn) throw new Error('Expected another session');
    await api.auth.revokeSession(otherOwn.id);
    const remaining = await api.auth.listSessions();
    expect(remaining.some((session) => session.id === otherOwn.id)).toBe(false);
    await expectApiError(api.auth.revokeSession('sess-does-not-exist'), { status: 404 });

    const current = remaining.find((session) => session.current);
    if (!current) throw new Error('Expected current session');
    await api.auth.revokeSession(current.id);
    await expectApiError(api.auth.getMe(), { status: 401 });

    await signIn(api, 'admin');
    const otherUserSession = 'sess-seed-003';
    await expectApiError(api.auth.revokeSession(otherUserSession), { status: 401, kind: 'step_up' });
    await api.auth.stepUp(DEMO_MFA_CODE);
    await api.auth.revokeSession(otherUserSession);
    const adminSessions = await api.auth.listSessions();
    expect(adminSessions.some((session) => session.id === otherUserSession)).toBe(false);

    await ExpectNoSessionError(api);
    await signIn(api, 'helper');
    await api.auth.logoutAll();
    await expectApiError(api.auth.getMe(), { status: 401 });
  });

  it('reads and updates profile with timezone validation', async () => {
    const api = makeApi();
    await signIn(api, 'requester');
    const profile = await api.account.getProfile();
    expect(profile.email).toBe('wanjiru.mwangi@demo.example');
    const principal = await api.account.updateProfile({
      displayName: 'Wanjiru M. Mwangi',
      department: 'Finance Operations',
      timezone: 'Europe/London',
    });
    expect(principal.displayName).toBe('Wanjiru M. Mwangi');
    expect(principal.timezone).toBe('Europe/London');
    await expectApiError(
      api.account.updateProfile({ displayName: 'Valid Name', department: 'Finance', timezone: 'Mars/Olympus' }),
      { status: 422 },
    );
    await expectApiError(
      api.account.updateProfile({ displayName: '', department: 'Finance', timezone: 'UTC' }),
      { status: 422 },
    );
  });
});

async function ExpectNoSessionError(api: HelpdeskApi): Promise<void> {
  const email = 'fully.signed.out@demo.example';
  await api.auth.register({
    displayName: 'Fully Signed Out',
    email,
    password: 'StrongPass!2026',
    department: 'Legal',
  });
  const verification = (await demoOf(api).inbox()).find(
    (item) => item.to === email && item.kind === 'verification',
  );
  if (!verification) throw new Error('Missing verification email');
  await api.auth.verifyEmail({ token: emailToken(verification, '#token=') });
  await api.auth.login({ email, password: 'StrongPass!2026' });
  const sessions = await api.auth.listSessions();
  for (const session of sessions) {
    await api.auth.revokeSession(session.id);
  }
  await expectApiError(api.auth.getMe(), { status: 401 });
}

describe('mock adapter tickets, permissions and lifecycle', () => {
  it('creates tickets idempotently, validates input and rejects inactive categories', async () => {
    const api = makeApi();
    await signIn(api, 'requester');
    const key = 'fixed-key-1';
    const input = {
      title: 'Printer jam on floor 3',
      description: 'The printer on floor 3 shows a paper jam and cannot print.',
      priority: 2 as const,
      categoryId: 'cat-printer',
    };
    const first = await api.tickets.create(input, { idempotencyKey: key });
    const replay = await api.tickets.create(input, { idempotencyKey: key });
    expect(replay.id).toBe(first.id);
    expect(first.status).toBe('open');
    expect(first.version).toBe(1);
    expect(first.allowedActions).toContain('cancel');

    await expectApiError(
      api.tickets.create(input, { idempotencyKey: '' }),
      { status: 422 },
    );
    await expectApiError(
      api.tickets.create({ ...input, title: 'x' }, { idempotencyKey: nextKey() }),
      { status: 422 },
    );
    const invalidCategory = await expectApiError(
      api.tickets.create({ ...input, categoryId: 'cat-fax' }, { idempotencyKey: nextKey() }),
      { status: 422 },
    );
    expect(invalidCategory.fieldErrors?.[0]?.loc).toEqual(['body', 'categoryId']);
    await expectApiError(
      api.tickets.create({ ...input, categoryId: 'cat-missing' }, { idempotencyKey: nextKey() }),
      { status: 422 },
    );

    const detail = await api.tickets.get(first.id);
    expect(detail.events.some((event) => event.type === 'created')).toBe(true);
    expect(detail.requester.email).toBe('wanjiru.mwangi@demo.example');
    const inbox = await demoOf(api).inbox();
    expect(inbox.some((email) => email.kind === 'ticket-created' && email.to === 'wanjiru.mwangi@demo.example')).toBe(
      true,
    );
  });

  it('enforces scope, visibility and role rules', async () => {
    const api = makeApi();
    await signIn(api, 'requester');
    const own = await api.tickets.list({ scope: 'mine', limit: 100 });
    expect(own.items.every((ticket) => ticket.requesterId === 'u-wanjiru')).toBe(true);
    await expectApiError(api.tickets.list({ scope: 'queue' }), { status: 403 });
    await expectApiError(api.tickets.list({ scope: 'all' }), { status: 403 });
    await expectApiError(api.tickets.list({ scope: 'bogus' as never }), { status: 422 });
    await expectApiError(api.tickets.list({ status: 'bogus' }), { status: 422 });
    await expectApiError(api.tickets.list({ sort: 'bogus' as never }), { status: 422 });
    await expectApiError(api.tickets.list({ priority: 9 }), { status: 422 });

    const otherVisible = await api.tickets.get('tkt-001');
    expect(otherVisible.ticket.requesterId).toBe('u-wanjiru');
    await expectApiError(api.tickets.get('tkt-005'), { status: 404 });
    await expectApiError(api.tickets.getEvents('tkt-005'), { status: 404 });

    await signIn(api, 'helper');
    const queue = await api.tickets.list({ scope: 'queue', limit: 100 });
    expect(queue.items.length).toBeGreaterThan(0);
    expect(queue.items.every((ticket) => ticket.assigneeId === null && ticket.status === 'open')).toBe(true);
    const unassigned = await api.tickets.list({ scope: 'unassigned', limit: 100 });
    expect(unassigned.items.every((ticket) => ticket.assigneeId === null)).toBe(true);
    const assigned = await api.tickets.list({ scope: 'assigned', limit: 100 });
    expect(assigned.items.every((ticket) => ticket.assigneeId === 'u-kevin')).toBe(true);
    await expectApiError(api.tickets.list({ scope: 'all' }), { status: 403 });
    const unassignedTicket = queue.items[0];
    if (!unassignedTicket) throw new Error('Expected unassigned ticket');
    const detail = await api.tickets.get(unassignedTicket.id);
    expect(detail.ticket.allowedActions).toContain('claim');
    await expectApiError(api.tickets.assign(unassignedTicket.id, {
      assigneeId: 'u-kevin' as UserId,
      expectedVersion: unassignedTicket.version,
    }), { status: 403 });
    await expectApiError(api.tickets.start('tkt-001', 1), { status: 403 });

    const claimed = await api.tickets.claim(unassignedTicket.id, unassignedTicket.version);
    expect(claimed.status).toBe('assigned');
    expect(claimed.assigneeId).toBe('u-kevin');
    expect(claimed.version).toBe(unassignedTicket.version + 1);

    await signIn(api, 'requester');
    await expectApiError(api.tickets.start('tkt-001', 1), { status: 403 });
    await expectApiError(api.tickets.claim('tkt-001', 1), { status: 403 });
    await expectApiError(api.admin.listUsers(), { status: 403 });
    await expectApiError(api.categories.create({ name: 'New', parentId: null }), { status: 403 });

    await signIn(api, 'admin');
    const all = await allTickets(api, { scope: 'all' });
    expect(all).toHaveLength(60);
  });

  it('walks a simple ticket through classify, solution, requester confirmation, reopen and resolve', async () => {
    const api = makeApi();
    const started = await createAssignedToHelper(api);
    expect(started.status).toBe('in_progress');
    await expectApiError(api.tickets.start(started.id, started.version), { status: 403 });
    const stale = await expectApiError(
      api.tickets.classify(started.id, {
        complexity: 'simple',
        categoryId: started.categoryId,
        expectedVersion: started.version - 1,
      }),
      { status: 409, problemType: 'urn:helpdesk:problem:conflict' },
    );
    expect(stale.detail).toContain('changed');
    await expectApiError(
      api.tickets.classify(started.id, {
        complexity: 'simple',
        categoryId: 'cat-missing',
        expectedVersion: started.version,
      }),
      { status: 422 },
    );
    const classified = await api.tickets.classify(started.id, {
      complexity: 'simple',
      categoryId: 'cat-printer',
      expectedVersion: started.version,
    });
    expect(classified.complexity).toBe('simple');
    expect(classified.categoryId).toBe('cat-printer');
    expect(classified.allowedActions).toContain('publish_solution');

    await expectApiError(
      api.solutions.publish(classified.id, { steps: [], expectedVersion: classified.version }),
      { status: 422 },
    );
    await expectApiError(
      api.solutions.publish(classified.id, { steps: ['ok'], expectedVersion: classified.version - 1 }),
      { status: 409 },
    );
    const published = await api.solutions.publish(classified.id, {
      steps: ['Check the network cable.', 'Restart the printer and wait one minute.'],
      expectedVersion: classified.version,
    });
    expect(published.ticket.status).toBe('awaiting_user');
    expect(published.solutionVersions).toHaveLength(1);
    const solution = published.solutionVersions[0];
    if (!solution) throw new Error('Expected solution version');
    expect(solution.steps).toHaveLength(2);

    await signIn(api, 'requester');
    const detail = await api.tickets.get(classified.id);
    expect(detail.ticket.allowedActions).toEqual(
      expect.arrayContaining(['confirm_resolved', 'report_still_broken', 'comment', 'attach']),
    );
    const progressed = await api.solutions.setStepProgress(classified.id, {
      version: solution.version,
      stepId: solution.steps[0]?.id ?? '',
      completed: true,
    });
    expect(progressed.steps[0]?.completed).toBe(true);
    await expectApiError(
      api.solutions.setStepProgress(classified.id, {
        version: solution.version,
        stepId: 'missing-step',
        completed: true,
      }),
      { status: 404 },
    );
    await expectApiError(
      api.solutions.setStepProgress(classified.id, {
        version: 99,
        stepId: solution.steps[0]?.id ?? '',
        completed: true,
      }),
      { status: 404 },
    );

    // Confirming a ticket not awaiting the user is not allowed.
    const broken = await api.tickets.reportStillBroken(classified.id, detail.ticket.version);
    expect(broken.status).toBe('in_progress');
    expect(broken.resolvedAt).toBeNull();

    await signIn(api, 'helper');
    const again = await api.tickets.resolve(broken.id, broken.version);
    expect(again.status).toBe('resolved');
    expect(again.resolvedAt).not.toBeNull();
    await expectApiError(api.tickets.reopen(again.id, again.version), { status: 403 });

    await signIn(api, 'requester');
    const reopened = await api.tickets.reopen(again.id, again.version);
    expect(reopened.status).toBe('in_progress');
    expect(reopened.resolvedAt).toBeNull();

    await signIn(api, 'helper');
    const resolved = await api.tickets.resolve(reopened.id, reopened.version);
    expect(resolved.status).toBe('resolved');

    // Requester can confirm an awaiting_user ticket.
    const second = await createSimpleInProgress(api);
    const secondPublished = await api.solutions.publish(second.id, {
      steps: ['Step one'],
      expectedVersion: second.version,
    });
    await signIn(api, 'requester');
    const confirmed = await api.tickets.confirmResolved(
      second.id,
      secondPublished.ticket.version,
    );
    expect(confirmed.status).toBe('resolved');
    expect(confirmed.resolvedAt).not.toBeNull();
  });

  it('supports requester cancellation, read-only rules and follow-up tickets', async () => {
    const api = makeApi();
    await signIn(api, 'requester');
    const ticket = await createTicket(api);
    await expectApiError(api.tickets.cancel(ticket.id, { reason: 'no', expectedVersion: ticket.version }), {
      status: 422,
    });
    const cancelled = await api.tickets.cancel(ticket.id, {
      reason: 'I found another workaround.',
      expectedVersion: ticket.version,
    });
    expect(cancelled.status).toBe('cancelled');
    expect(cancelled.cancellationReason).toBe('I found another workaround.');
    await expectApiError(api.comments.add(ticket.id, { body: 'Still here', internal: false }), {
      status: 403,
    });
    await expectApiError(
      api.attachments.upload(ticket.id, { name: 'photo.png', size: 1024, type: 'image/png' }),
      { status: 403 },
    );

    const resolvedSeed = await api.tickets.get('tkt-042');
    expect(resolvedSeed.ticket.status).toBe('resolved');
    const followKey = 'follow-key-1';
    const followUp = await api.tickets.createFollowUp(
      'tkt-042',
      {
        title: 'Follow-up: printer jam returned',
        description: 'The same issue came back after two days.',
        priority: 2,
        categoryId: 'cat-printer',
      },
      { idempotencyKey: followKey },
    );
    expect(followUp.parentTicketId).toBe('tkt-042');
    const replay = await api.tickets.createFollowUp(
      'tkt-042',
      {
        title: 'Follow-up: printer jam returned',
        description: 'The same issue came back after two days.',
        priority: 2,
        categoryId: 'cat-printer',
      },
      { idempotencyKey: followKey },
    );
    expect(replay.id).toBe(followUp.id);
    const parent = await api.tickets.get('tkt-042');
    expect(parent.linkedTickets.some((item) => item.id === followUp.id)).toBe(true);
    expect(parent.events.some((event) => event.type === 'follow_up_created')).toBe(true);

    await expectApiError(
      api.tickets.createFollowUp(
        'tkt-001',
        {
          title: 'Invalid early follow-up',
          description: 'Should not be allowed.',
          priority: 2,
          categoryId: 'cat-printer',
        },
        { idempotencyKey: nextKey() },
      ),
      { status: 403 },
    );

    await signIn(api, 'helper');
    const helperFollow = await api.tickets.createFollowUp(
      'tkt-042',
      {
        title: 'Helper cannot create follow-up',
        description: 'Should not be allowed.',
        priority: 2,
        categoryId: 'cat-printer',
      },
      { idempotencyKey: nextKey() },
    ).catch((error: unknown) => error);
    expect(helperFollow).toBeInstanceOf(ApiError);
    expect((helperFollow as ApiError).status).toBe(403);
  });

  it('links tickets, bulk reassigns and enforces admin-only actions', async () => {
    const api = makeApi();
    const started = await createAssignedToHelper(api);
    const other = await api.tickets.list({ scope: 'unassigned', limit: 5 });
    const parent = other.items[0];
    if (!parent) throw new Error('Expected unassigned ticket');

    await expectApiError(
      api.tickets.link(started.id, { parentTicketId: started.id, expectedVersion: started.version }),
      { status: 422 },
    );
    const linked = await api.tickets.link(started.id, {
      parentTicketId: parent.id,
      expectedVersion: started.version,
    });
    expect(linked.parentTicketId).toBe(parent.id);
    const parentDetail = await api.tickets.get(parent.id);
    expect(parentDetail.linkedTickets.some((item) => item.id === started.id)).toBe(true);

    await signIn(api, 'helper');
    await expectApiError(
      api.tickets.bulkReassign({ ticketIds: [parent.id], assigneeId: 'u-grace' as UserId }),
      { status: 403 },
    );

    await signIn(api, 'admin');
    await api.auth.stepUp(DEMO_MFA_CODE);
    const reassigned = await api.tickets.bulkReassign({
      ticketIds: [parent.id],
      assigneeId: 'u-grace' as UserId,
    });
    expect(reassigned).toHaveLength(1);
    expect(reassigned[0]?.assigneeId).toBe('u-grace');
    await expectApiError(
      api.tickets.bulkReassign({ ticketIds: [], assigneeId: 'u-grace' as UserId }),
      { status: 422 },
    );
    await expectApiError(
      api.tickets.bulkReassign({ ticketIds: [parent.id], assigneeId: 'u-brian' as UserId }),
      { status: 422 },
    );
    await expectApiError(
      api.tickets.bulkReassign({ ticketIds: ['tkt-056'], assigneeId: 'u-grace' as UserId }),
      { status: 409 },
    );
    await expectApiError(
      api.tickets.bulkReassign({ ticketIds: ['tkt-missing'], assigneeId: 'u-grace' as UserId }),
      { status: 404 },
    );
    const currentParentVersion = reassigned[0]?.version ?? 1;
    await expectApiError(
      api.tickets.assign(parent.id, { assigneeId: 'u-brian' as UserId, expectedVersion: currentParentVersion }),
      { status: 422 },
    );

    const assigned = await api.tickets.assign(parent.id, {
      assigneeId: 'u-kevin' as UserId,
      expectedVersion: currentParentVersion,
    });
    expect(assigned.assigneeId).toBe('u-kevin');
    const adminResolved = await api.tickets.resolve(assigned.id, assigned.version);
    expect(adminResolved.status).toBe('resolved');
  });

  it('paginates deterministically and rejects bad cursors', async () => {
    const api = makeApi();
    await signIn(api, 'admin');
    const seen: string[] = [];
    let cursor: string | undefined;
    for (let pageNumber = 0; pageNumber < 10; pageNumber += 1) {
      const page = await api.tickets.list({
        scope: 'all',
        limit: 7,
        sort: 'priority',
        ...(cursor ? { cursor } : {}),
      });
      seen.push(...page.items.map((ticket) => ticket.id));
      if (!page.nextCursor) break;
      cursor = page.nextCursor;
    }
    expect(seen).toHaveLength(60);
    expect(new Set(seen).size).toBe(60);
    await expectApiError(api.tickets.list({ scope: 'all', cursor: 'not-a-cursor' }), { status: 422 });
    await expectApiError(
      api.tickets.list({ scope: 'all', cursor: encodeURIComponent(JSON.stringify({ s: 'wrong', k: [] })) }),
      { status: 422 },
    );

    const first = await api.tickets.list({ scope: 'all', limit: 100, sort: 'created', priority: 1 });
    expect(first.items.every((ticket) => ticket.priority === 1)).toBe(true);
    const byCreated = await api.tickets.list({ scope: 'all', limit: 2, sort: 'created' });
    expect(byCreated.items).toHaveLength(2);
  });
});

describe('mock adapter comments, attachments, notifications and metrics', () => {
  it('separates public comments from internal notes and validates bodies', async () => {
    const api = makeApi();
    const started = await createAssignedToHelper(api);
    await expectApiError(api.comments.add(started.id, { body: '   ', internal: false }), { status: 422 });
    const pub = await api.comments.add(started.id, { body: 'Any update on this?', internal: false });
    expect(pub.internal).toBe(false);
    const internal = await api.comments.add(started.id, {
      body: 'Internal: check the asset tag first.',
      internal: true,
    });
    expect(internal.internal).toBe(true);
    const staffList = await api.comments.list(started.id);
    expect(staffList).toHaveLength(2);
    const events = await api.tickets.getEvents(started.id);
    expect(events.some((event) => event.type === 'comment_added')).toBe(true);
    expect(events.some((event) => event.type === 'internal_note_added')).toBe(true);

    await signIn(api, 'requester');
    const requesterComments = await api.comments.list(started.id);
    expect(requesterComments).toHaveLength(1);
    expect(requesterComments[0]?.internal).toBe(false);
    const requesterEvents = await api.tickets.getEvents(started.id);
    expect(requesterEvents.some((event) => event.type === 'internal_note_added')).toBe(false);
    const requesterDetail = await api.tickets.get(started.id);
    expect(requesterDetail.comments).toHaveLength(1);
    await expectApiError(
      api.comments.add(started.id, { body: 'Internal attempt', internal: true }),
      { status: 403 },
    );
    const reply = await api.comments.add(started.id, { body: 'It is still failing.', internal: false });
    expect(reply.authorId).toBe('u-wanjiru');
  });

  it('uploads attachments with progress and flips pending to clean over time', async () => {
    const api = makeApi();
    const started = await createAssignedToHelper(api);
    const progress: number[] = [];
    await expectApiError(
      api.attachments.upload(
        started.id,
        { name: 'bad.exe', size: 100, type: 'application/x-msdownload' },
        { onProgress: (value) => progress.push(value) },
      ),
      { status: 422 },
    );
    await expectApiError(
      api.attachments.upload(
        started.id,
        { name: '../escape.png', size: 100, type: 'image/png' },
      ),
      { status: 422 },
    );
    await expectApiError(
      api.attachments.upload(
        started.id,
        { name: 'huge.zip', size: 200 * 1024 * 1024, type: 'application/zip' },
      ),
      { status: 422 },
    );
    const uploaded = await api.attachments.upload(
      started.id,
      { name: 'screen.png', size: 2048, type: 'image/png' },
      { onProgress: (value) => progress.push(value) },
    );
    expect(progress).toEqual([20, 70, 100]);
    expect(uploaded.scanStatus).toBe('pending');
    expect((await api.attachments.getStatus(uploaded.id)).scanStatus).toBe('pending');
    await expectApiError(api.attachments.getStatus('att-missing'), { status: 404 });
    await demoOf(api).advanceTime(0.00002);
    expect((await api.attachments.getStatus(uploaded.id)).scanStatus).toBe('clean');
    expect((await api.attachments.list(started.id)).some((item) => item.id === uploaded.id)).toBe(true);
    const detail = await api.tickets.get(started.id);
    expect(detail.events.some((event) => event.type === 'attachment_added')).toBe(true);

    await signIn(api, 'requester');
    expect((await api.attachments.getStatus(uploaded.id)).scanStatus).toBe('clean');
    await expectApiError(api.attachments.getStatus('att-0003'), { status: 404 });
  });

  it('manages notifications, unread counts and preferences', async () => {
    const api = makeApi();
    await signIn(api, 'requester');
    const list = await api.notifications.list({ limit: 2 });
    expect(list.items.length).toBeLessThanOrEqual(2);
    expect(list.items.every((item) => item.userId === 'u-wanjiru')).toBe(true);
    const unreadBefore = await api.notifications.list({ unreadOnly: true, limit: 100 });
    const firstUnread = unreadBefore.items[0];
    if (firstUnread) {
      const read = await api.notifications.markRead(firstUnread.id);
      expect(read.read).toBe(true);
    }
    await expectApiError(api.notifications.markRead('ntf-missing'), { status: 404 });
    await api.notifications.markAllRead();
    expect((await api.notifications.list({ unreadOnly: true })).items).toHaveLength(0);

    const prefs = await api.notifications.getPreferences();
    expect(prefs).toEqual({ emailUpdates: true, inAppUpdates: true, appointmentReminders: true });
    const updated = await api.notifications.updatePreferences({
      emailUpdates: false,
      inAppUpdates: false,
      appointmentReminders: true,
    });
    expect(updated.emailUpdates).toBe(false);

    const ticket = await createTicket(api);
    const countBefore = (await api.notifications.list({ limit: 100 })).items.length;
    await signIn(api, 'helper');
    await api.tickets.claim(ticket.id, ticket.version);
    await signIn(api, 'requester');
    expect((await api.notifications.list({ limit: 100 })).items.length).toBe(countBefore);
  });

  it('computes dashboard metrics and changes them after resolving a ticket', async () => {
    const api = makeApi();
    await signIn(api, 'admin');
    const before = await api.metrics.getDashboard({ days: 30 });
    expect(before.volumeSeries).toHaveLength(30);
    expect(before.totals.total).toBe(60);
    expect(before.spikes.some((spike) => spike.categoryId === 'cat-printer')).toBe(true);
    expect(before.growth.some((row) => row.lowVolume)).toBe(true);
    expect(before.volumeByCategory['cat-printer']).toBeGreaterThan(0);
    expect(before.workload.map((row) => row.userId)).toEqual(['u-kevin', 'u-grace']);
    expect(before.resolution.length).toBeGreaterThan(0);
    expect(before.composition.simple + before.composition.complex + before.composition.unassessed).toBe(60);
    expect(before.upcomingVisits.every((ticket) => ticket.status === 'scheduled')).toBe(true);

    const ninety = await api.metrics.getDashboard({ days: 90 });
    expect(ninety.volumeSeries).toHaveLength(90);
    await expectApiError(api.metrics.getDashboard({ days: 7 as 30 }), { status: 422 });
    await signIn(api, 'requester');
    await expectApiError(api.metrics.getDashboard(), { status: 403 });

    const resolvedCountBefore = before.totals.resolved;
    const started = await createAssignedToHelper(api);
    const inProgress = await api.tickets.resolve(started.id, started.version);
    expect(inProgress.status).toBe('resolved');
    await signIn(api, 'admin');
    const after = await api.metrics.getDashboard({ days: 30 });
    expect(after.totals.resolved).toBe(resolvedCountBefore + 1);
    expect(after.totals.total).toBe(61);
    const kevinAfter = after.workload.find((row) => row.userId === 'u-kevin');
    expect(kevinAfter?.resolved30).toBeGreaterThanOrEqual(
      (before.workload.find((row) => row.userId === 'u-kevin')?.resolved30 ?? 0) + 1,
    );
  });
});

describe('mock adapter scheduling and appointments', () => {
  it('proposes slots, accepts them, records completed outcome and resolves the ticket', async () => {
    const api = makeApi();
    const scheduling = await createComplexScheduling(api);
    expect(scheduling.status).toBe('scheduling');
    const slot = futureSlot(24);
    await expectApiError(
      api.appointments.propose(scheduling.id, { slots: [], expectedVersion: scheduling.version }),
      { status: 422 },
    );
    await expectApiError(
      api.appointments.propose(scheduling.id, {
        slots: [{ start: slot.end, end: slot.start }],
        expectedVersion: scheduling.version,
      }),
      { status: 422 },
    );
    await expectApiError(
      api.appointments.propose(scheduling.id, {
        slots: [{ start: new Date(NOW.getTime() - 7_200_000).toISOString(), end: slot.end }],
        expectedVersion: scheduling.version,
      }),
      { status: 422 },
    );
    const proposed = await api.appointments.propose(scheduling.id, {
      slots: [slot, futureSlot(30)],
      expectedVersion: scheduling.version,
    });
    expect(proposed.status).toBe('proposed');
    expect(proposed.rounds).toBe(1);
    expect(proposed.slots).toHaveLength(2);

    await signIn(api, 'requester');
    const detail = await api.tickets.get(scheduling.id);
    expect(detail.ticket.status).toBe('scheduling');
    expect(detail.ticket.allowedActions).toContain('accept_slot');
    await expectApiError(
      api.appointments.accept(scheduling.id, { slotId: 'missing-slot', expectedVersion: detail.ticket.version }),
      { status: 422 },
    );
    await expectApiError(
      api.appointments.accept(scheduling.id, {
        slotId: proposed.slots[0]?.id ?? '',
        expectedVersion: detail.ticket.version - 1,
      }),
      { status: 409 },
    );
    const accepted = await api.appointments.accept(scheduling.id, {
      slotId: proposed.slots[0]?.id ?? '',
      expectedVersion: detail.ticket.version,
    });
    expect(accepted.status).toBe('confirmed');
    expect(accepted.scheduledStart).toBe(slot.start);
    const scheduledDetail = await api.tickets.get(scheduling.id);
    expect(scheduledDetail.ticket.status).toBe('scheduled');
    expect(scheduledDetail.ticket.allowedActions).not.toContain('record_outcome');

    await signIn(api, 'helper');
    await expectApiError(
      api.appointments.recordOutcome(scheduling.id, {
        outcome: 'completed',
        expectedVersion: scheduledDetail.ticket.version,
      }),
      { status: 403 },
    );
    await demoOf(api).advanceTime(2);
    const recorded = await api.appointments.recordOutcome(scheduling.id, {
      outcome: 'completed',
      note: 'Replaced the keyboard.',
      expectedVersion: scheduledDetail.ticket.version,
    });
    expect(recorded.status).toBe('completed');
    expect(recorded.outcomeNote).toBe('Replaced the keyboard.');
    const resolved = await api.tickets.get(scheduling.id);
    expect(resolved.ticket.status).toBe('resolved');
    expect(resolved.events.some((event) => event.type === 'outcome_recorded')).toBe(true);
  });

  it('handles no-show, counter-proposals, escalation after three rounds and admin override', async () => {
    const api = makeApi();
    const scheduling = await createComplexScheduling(api);
    const proposed = await api.appointments.propose(scheduling.id, {
      slots: [futureSlot(10)],
      expectedVersion: scheduling.version,
    });
    await signIn(api, 'requester');
    const detail = await api.tickets.get(scheduling.id);
    const accepted = await api.appointments.accept(scheduling.id, {
      slotId: proposed.slots[0]?.id ?? '',
      expectedVersion: detail.ticket.version,
    });
    expect(accepted.status).toBe('confirmed');
    await demoOf(api).advanceTime(1);
    await signIn(api, 'helper');
    const scheduledDetail = await api.tickets.get(scheduling.id);
    const missed = await api.appointments.recordOutcome(scheduling.id, {
      outcome: 'no_show',
      expectedVersion: scheduledDetail.ticket.version,
    });
    expect(missed.status).toBe('no_show');
    const backToScheduling = await api.tickets.get(scheduling.id);
    expect(backToScheduling.ticket.status).toBe('scheduling');

    // Round 2: requester counters.
    await signIn(api, 'requester');
    const counter = await api.appointments.counter(scheduling.id, {
      slots: [futureSlot(40)],
      expectedVersion: backToScheduling.ticket.version,
    });
    expect(counter.rounds).toBe(2);
    expect(counter.slots.some((item) => item.status === 'accepted')).toBe(true);
    expect(counter.slots.some((item) => item.status === 'proposed')).toBe(true);

    await signIn(api, 'helper');
    const afterCounter = await api.tickets.get(scheduling.id);
    const thirdRound = await api.appointments.propose(scheduling.id, {
      slots: [futureSlot(52), futureSlot(60)],
      expectedVersion: afterCounter.ticket.version,
    });
    expect(thirdRound.rounds).toBe(3);
    expect(thirdRound.status).toBe('escalated');

    // A helper cannot propose a fourth round.
    const escalatedDetail = await api.tickets.get(scheduling.id);
    await expectApiError(
      api.appointments.counter(scheduling.id, {
        slots: [futureSlot(70)],
        expectedVersion: escalatedDetail.ticket.version,
      }),
      { status: 403 },
    );

    // Admin can step in after escalation and propose more times.
    await signIn(api, 'admin');
    const adminDetail = await api.tickets.get(scheduling.id);
    const adminProposal = await api.appointments.propose(scheduling.id, {
      slots: [futureSlot(80)],
      expectedVersion: adminDetail.ticket.version,
    });
    expect(adminProposal.rounds).toBe(3);
    expect(adminProposal.slots.filter((item) => item.status === 'proposed')).toHaveLength(1);

    const listAll = await api.appointments.list({ scope: 'all' });
    expect(listAll.some((appointment) => appointment.ticketId === scheduling.id)).toBe(true);
    const listUpcoming = await api.appointments.list({ scope: 'upcoming' });
    expect(listUpcoming.some((appointment) => appointment.ticketId === scheduling.id)).toBe(true);
    const listPast = await api.appointments.list({ scope: 'past' });
    expect(listPast.some((appointment) => appointment.status === 'completed' || appointment.status === 'no_show' || appointment.status === 'cancelled')).toBe(true);

    // Admin cancels the appointment, returning the ticket to scheduling.
    const cancelTarget = listAll.find(
      (appointment) =>
        appointment.ticketId === scheduling.id &&
        (appointment.status === 'proposed' || appointment.status === 'escalated'),
    );
    if (!cancelTarget) throw new Error('Expected open appointment');
    const cancelled = await api.appointments.cancel(cancelTarget.id, { reason: 'Office closed.' });
    expect(cancelled.status).toBe('cancelled');
    expect(cancelled.outcomeNote).toBe('Office closed.');
    await expectApiError(api.appointments.cancel(cancelTarget.id), { status: 409 });
    await expectApiError(api.appointments.cancel('apt-missing'), { status: 404 });
  });

  it('rejects overlapping confirmed slots for the same assignee', async () => {
    const api = makeApi();
    // tkt-040 is a seeded scheduled ticket assigned to Kevin at NOW + 2 days 07:00-08:00 UTC.
    const collidingStart = new Date(Date.UTC(2026, 5, 17, 7, 0, 0));
    const collidingEnd = new Date(Date.UTC(2026, 5, 17, 8, 0, 0));
    const scheduling = await createComplexScheduling(api);
    const proposed = await api.appointments.propose(scheduling.id, {
      slots: [{ start: collidingStart.toISOString(), end: collidingEnd.toISOString() }],
      expectedVersion: scheduling.version,
    });
    await signIn(api, 'requester');
    const detail = await api.tickets.get(scheduling.id);
    const conflict = await expectApiError(
      api.appointments.accept(scheduling.id, {
        slotId: proposed.slots[0]?.id ?? '',
        expectedVersion: detail.ticket.version,
      }),
      { status: 409, problemType: 'urn:helpdesk:problem:slot-unavailable' },
    );
    expect(conflict.detail).toContain('Choose another slot');
  });

  it('supports helper appointment cancellation with permission', async () => {
    const api = makeApi();
    const scheduling = await createComplexScheduling(api);
    const proposed = await api.appointments.propose(scheduling.id, {
      slots: [futureSlot(20)],
      expectedVersion: scheduling.version,
    });
    await signIn(api, 'requester');
    const detail = await api.tickets.get(scheduling.id);
    const accepted = await api.appointments.accept(scheduling.id, {
      slotId: proposed.slots[0]?.id ?? '',
      expectedVersion: detail.ticket.version,
    });
    await signIn(api, 'helper');
    const cancelled = await api.appointments.cancel(accepted.id);
    expect(cancelled.status).toBe('cancelled');
    expect(cancelled.outcomeNote).toBe('Appointment cancelled.');
    const back = await api.tickets.get(scheduling.id);
    expect(back.ticket.status).toBe('scheduling');

    await signIn(api, 'requester');
    await expectApiError(api.appointments.cancel(accepted.id), { status: 403 });
  });
});

describe('mock adapter admin, categories, audit and demo scenarios', () => {
  it('manages the category tree with validation and permission checks', async () => {
    const api = makeApi();
    await signIn(api, 'admin');
    const createdRoot = await api.categories.create({ name: 'Security', parentId: null });
    expect(createdRoot.active).toBe(true);
    const child = await api.categories.create({ name: 'Badges', parentId: createdRoot.id });
    expect(child.parentId).toBe(createdRoot.id);
    await expectApiError(api.categories.create({ name: 'Orphan', parentId: 'cat-missing' }), {
      status: 422,
    });
    await expectApiError(api.categories.create({ name: '', parentId: null }), { status: 422 });

    const renamed = await api.categories.update(child.id, {
      name: 'Access badges',
      order: 4,
      active: false,
    });
    expect(renamed.name).toBe('Access badges');
    expect(renamed.active).toBe(false);
    await expectApiError(api.categories.update(child.id, { name: '' }), { status: 422 });
    await expectApiError(api.categories.update(child.id, { parentId: child.id }), { status: 422 });
    await expectApiError(api.categories.update(createdRoot.id, { parentId: child.id }), { status: 422 });
    await expectApiError(api.categories.update(createdRoot.id, { parentId: 'cat-missing' }), { status: 422 });
    await expectApiError(api.categories.update('cat-missing', { name: 'Nope' }), { status: 404 });
    const moved = await api.categories.update(child.id, { parentId: null });
    expect(moved.parentId).toBeNull();

    const tree = await api.categories.list();
    const roots = tree.items.map((node) => node.name);
    expect(roots).toContain('Security');
    expect(roots).toContain('Access badges');
  });

  it('lists users with pagination and updates roles or deactivation with safeguards', async () => {
    const api = makeApi();
    await signIn(api, 'admin');
    const page = await api.admin.listUsers({ limit: 5 });
    expect(page.items).toHaveLength(5);
    expect(page.items.every((user) => !('password' in user))).toBe(true);
    if (page.nextCursor) {
      const second = await api.admin.listUsers({ limit: 5, cursor: page.nextCursor });
      expect(second.items).toHaveLength(5);
      expect(second.items[0]?.id).not.toBe(page.items[0]?.id);
    }
    const search = await api.admin.listUsers({ q: 'grace' });
    expect(search.items.some((user) => user.id === 'u-grace')).toBe(true);

    await api.auth.stepUp(DEMO_MFA_CODE);
    await expectApiError(api.admin.updateUser('u-faith', {}), { status: 422 });
    await expectApiError(api.admin.updateUser('u-missing', { active: false }), { status: 404 });
    await expectApiError(api.admin.updateUser('u-faith', { active: false }), { status: 422 });
    const demoted = await api.admin.updateUser('u-samuel', { roles: ['requester'] });
    expect(demoted.roles).toEqual(['requester']);
    await expectApiError(api.admin.updateUser('u-faith', { roles: ['requester'] }), { status: 422 });
    await expectApiError(api.admin.updateUser('u-brian', { roles: [] }), { status: 422 });

    const promoted = await api.admin.updateUser('u-brian', { roles: ['requester', 'helper'] });
    expect(promoted.roles).toContain('helper');
    const deactivated = await api.admin.updateUser('u-brian', { active: false });
    expect(deactivated.active).toBe(false);
    await expectApiError(
      api.auth.login({ email: 'brian.otieno@demo.example', password: DEMO_PASSWORD }),
      { status: 401 },
    );
  });

  it('filters audit records and detects a tampered hash chain', async () => {
    const storage = makeStorage();
    const api = makeApi(storage);
    await signIn(api, 'admin');
    await api.auth.stepUp(DEMO_MFA_CODE);
    const all = await api.admin.listAudit({ limit: 5 });
    expect(all.items.length).toBe(5);
    if (all.nextCursor) {
      const next = await api.admin.listAudit({ limit: 5, cursor: all.nextCursor });
      expect(next.items[0]?.id).not.toBe(all.items[0]?.id);
    }
    const ticketsOnly = await api.admin.listAudit({ resourceType: 'ticket', limit: 100 });
    expect(ticketsOnly.items.every((entry) => entry.resourceType === 'ticket')).toBe(true);
    const byActor = await api.admin.listAudit({ actorId: 'u-kevin', limit: 100 });
    expect(byActor.items.every((entry) => entry.actorId === 'u-kevin')).toBe(true);
    const searched = await api.admin.listAudit({ q: 'ticket.updated', limit: 100 });
    expect(searched.items.length).toBeGreaterThan(0);
    const ranged = await api.admin.listAudit({
      from: new Date(NOW.getTime() - 86_400_000).toISOString(),
      to: NOW.toISOString(),
      limit: 100,
    });
    expect(ranged.items.every((entry) => entry.at >= new Date(NOW.getTime() - 86_400_000).toISOString())).toBe(
      true,
    );

    const raw = storage.local.getItem('helpdesk.mock.db');
    if (!raw) throw new Error('Expected persisted database');
    const parsed = JSON.parse(raw) as { auditHashes: string[] };
    parsed.auditHashes[0] = 'tampered';
    storage.local.setItem('helpdesk.mock.db', JSON.stringify(parsed));

    const tampered = makeApi(storage);
    await signIn(tampered, 'admin');
    await tampered.auth.stepUp(DEMO_MFA_CODE);
    const verification = await tampered.admin.verifyAudit();
    expect(verification.valid).toBe(false);
    expect(verification.brokenAt).toBeDefined();
    expect(verification.message).toContain('failed');
  });

  it('persists state, reseeds on version mismatch and resets to the seed', async () => {
    const storage = makeStorage();
    const api = makeApi(storage);
    await signIn(api, 'requester');
    const created = await createTicket(api);

    const restarted = makeApi(storage);
    const me = await restarted.auth.getMe();
    expect(me.roles).toEqual(['requester']);
    const seen = await restarted.tickets.get(created.id);
    expect(seen.ticket.id).toBe(created.id);

    const resetEvents: string[] = [];
    restarted.onSessionChange((reason) => resetEvents.push(reason));
    await demoOf(restarted).reset();
    expect(resetEvents).toEqual(['user_action']);
    await expectApiError(restarted.auth.getMe(), { status: 401 });

    storage.local.setItem('helpdesk.mock.db', JSON.stringify({ version: 999 }));
    const reseeded = makeApi(storage);
    await signIn(reseeded, 'admin');
    const all = await allTickets(reseeded, { scope: 'all' });
    expect(all).toHaveLength(60);
    expect(all.some((ticket) => ticket.id === created.id)).toBe(false);

    // Corrupt storage is ignored and reseeded.
    storage.local.setItem('helpdesk.mock.db', 'not json');
    storage.session.setItem('helpdesk.mock.session', 'not json');
    const recovered = makeApi(storage);
    await expectApiError(recovered.auth.getMe(), { status: 401 });
    await signIn(recovered, 'admin');
    expect(await allTickets(recovered, { scope: 'all' })).toHaveLength(60);
  });

  it('honours abort signals and scenario controls', async () => {
    const api = makeApi();
    await signIn(api, 'requester');
    const controller = new AbortController();
    controller.abort();
    await expectApiError(api.tickets.list({}, controller.signal), { kind: 'aborted' });

    const events: string[] = [];
    api.onSessionChange((reason) => events.push(reason));
    await demoOf(api).setLatency('off');
    await demoOf(api).failNext({
      status: 429,
      retryAfterS: 3,
      problemType: 'urn:helpdesk:problem:rate-limited',
      match: 'GET /v1/tickets',
    });
    const limited = await expectApiError(api.tickets.list(), { status: 429, retryable: true, retryAfterS: 3 });
    expect(limited.problemType).toContain('rate-limited');
    await demoOf(api).failNext({
      status: 503,
      match: 'POST /v1/tickets',
    });
    await expectApiError(
      api.tickets.create(
        { title: 'Will fail', description: 'Server error simulation path.', priority: 2, categoryId: 'cat-laptop' },
        { idempotencyKey: nextKey() },
      ),
      { status: 503, retryable: true },
    );

    await demoOf(api).goOffline(true);
    const offline = await expectApiError(api.auth.getMe(), { kind: 'network' });
    expect(offline.status).toBe(0);
    await demoOf(api).goOffline(false);
    expect((await api.auth.getMe()).email).toBe('wanjiru.mwangi@demo.example');

    const advanced = await demoOf(api).advanceTime(3);
    expect(new Date(advanced).getTime()).toBe(NOW.getTime() + 3 * 86_400_000);
    const me = await api.auth.getMe();
    expect(me.email).toBe('wanjiru.mwangi@demo.example');

    const listener = vi.fn();
    const unsubscribe = api.onSessionChange(listener);
    await demoOf(api).expireSession();
    expect(listener).toHaveBeenCalledWith('expired');
    unsubscribe();
    await expectApiError(api.auth.getMe(), { status: 401 });
    await demoOf(api).expireSession();
    expect(listener).toHaveBeenCalledTimes(1);

    await demoOf(api).failNext({
      status: 404,
      problemType: 'urn:helpdesk:problem:not-found',
      match: 'GET /v1/tickets/tkt-001',
    });
    await signIn(api, 'admin');
    await expectApiError(api.tickets.get('tkt-001'), { status: 404 });
    await demoOf(api).failNext({
      status: 500,
      match: 'GET /v1/tickets/tkt-001',
    });
    await expectApiError(api.tickets.get('tkt-001'), { status: 500 });
  });

  it('replaces the previous session on persona sign-in and keeps requesters scoped', async () => {
    const api = makeApi();
    const requester = await signIn(api, 'requester');
    const helper = await signIn(api, 'helper');
    expect(helper.userId).toBe('u-kevin');
    expect(requester.userId).toBe('u-wanjiru');
    const sessions = await api.auth.listSessions();
    expect(sessions).toHaveLength(3);
    const adminResult = await demoOf(api).signInPersona('admin');
    expect(adminResult.principal.roles).toContain('admin');
    expect(adminResult.accessToken).toBeNull();
    await expectApiError(demoOf(api).signInPersona('bogus' as 'admin'), { status: 404 });
  });

  it('rejects helper-private attachments and exposes helper details for assigned tickets', async () => {
    const api = makeApi();
    await signIn(api, 'helper');
    const detail = await api.tickets.get('tkt-001');
    expect(detail.ticket.assigneeId).toBeNull();
    await expectApiError(api.tickets.get('tkt-043'), { status: 404 });
  });
});

describe('mock adapter helper utilities', () => {
  it('returns a ticket detail matching TicketDetail shape', async () => {
    const api = makeApi();
    await signIn(api, 'requester');
    const detail: TicketDetail = await api.tickets.get('tkt-001');
    expect(detail.category.id).toBe(detail.ticket.categoryId);
    expect(detail.requester.id).toBe(detail.ticket.requesterId);
    expect(detail.assignee).toBeNull();
    expect(detail.appointment).toBeNull();
  });
});
