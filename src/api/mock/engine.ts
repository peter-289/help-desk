import type { ZodType } from 'zod';
import {
  availableActions,
  cancelTicketSchema,
  categoryFormSchema,
  classifySchema,
  commentSchema,
  createTicketSchema,
  displayNameSchema,
  emailSchema,
  mfaCodeSchema,
  outcomeSchema,
  passwordSchema,
  roleAssignmentSchema,
  solutionSchema,
  TICKET_STATUSES,
  validateAttachment,
  type Appointment,
  type AppointmentId,
  type Attachment,
  type AttachmentId,
  type AuditEntry,
  type AuditEntryId,
  type AuthSessionResult,
  type Category,
  type CategoryId,
  type CategoryNode,
  type Comment,
  type CommentId,
  type IsoDateString,
  type LoginResult,
  type MfaEnrollment,
  type Notification,
  type NotificationId,
  type Page,
  type Principal,
  type Role,
  type Session,
  type SlotId,
  type SlotProposal,
  type SolutionVersion,
  type SolutionVersionId,
  type Ticket,
  type TicketActionId,
  type TicketActionInput,
  type TicketDetail,
  type TicketEvent,
  type TicketEventId,
  type TicketSummary,
  type UserId,
} from '../../domain';
import { hashString } from './store';
import type { FieldError } from '../errors';
import { ApiError } from '../errors';
import type {
  AuditVerificationResult,
  DemoApi,
  DemoPersonaId,
  FailNextOptions,
  HelpdeskApi,
  LatencyProfile,
  NotificationPreferences,
  SessionEndReason,
  SimulatedEmail,
} from '../ports';
import {
  forbidden,
  invalidCursor,
  notFound,
  problem,
  slotUnavailable,
  stepUpRequired,
  unauthenticated,
  validationError,
  type ProblemSlug,
} from './errors';
import { abortableDelay, createLatencyController } from './latency';
import { computeDashboardMetrics } from './metrics';
import {
  clearDb,
  clearStoredSession as removeStoredSession,
  createMockStorage,
  loadDb,
  loadStoredSession,
  saveDb,
  saveStoredSession,
  type MockStorage,
  type StoredSession,
} from './persistence';
import {
  createScenarioState,
  takeFailure,
  type PendingFailure,
  type ScenarioController,
} from './scenarios';
import { createSeedDb, createPrincipalFromUser } from './seed';
import {
  computeAuditHash,
  DEMO_MFA_CODE,
  findUser,
  MOCK_DB_VERSION,
  publicUser,
  STEP_UP_WINDOW_MS,
  toTicketSummary,
  type MockDb,
  type StoredUser,
} from './store';

const PROBLEM_SLUGS: readonly ProblemSlug[] = [
  'unauthenticated',
  'step-up-required',
  'forbidden',
  'not-found',
  'conflict',
  'validation',
  'slot-unavailable',
  'rate-limited',
  'service-unavailable',
  'network-error',
];

function isProblemSlug(value: string | undefined): value is ProblemSlug {
  return value !== undefined && PROBLEM_SLUGS.includes(value as ProblemSlug);
}

function slugForStatus(status: number): ProblemSlug {
  if (status === 401) return 'unauthenticated';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'not-found';
  if (status === 409) return 'conflict';
  if (status === 422) return 'validation';
  if (status === 429) return 'rate-limited';
  if (status === 503 || status === 504) return 'service-unavailable';
  return 'conflict';
}

function mapIssues(
  issues: ReadonlyArray<{ path: PropertyKey[]; code: string; message: string }>,
): FieldError[] {
  return issues.map((issue) => ({
    loc: issue.path.map((part) => (typeof part === 'number' ? part : String(part))),
    type: issue.code,
    msg: issue.message,
  }));
}

function parseInput<T>(schema: ZodType<T>, input: unknown, detail: string): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw validationError(detail, mapIssues(result.error.issues));
  }
  return result.data;
}

function asUserId(value: string): UserId {
  return value as UserId;
}
function asTicketId(value: string): TicketId {
  return value as TicketId;
}
function asAppointmentId(value: string): AppointmentId {
  return value as AppointmentId;
}
function asSlotId(value: string): SlotId {
  return value as SlotId;
}
function asCategoryId(value: string): CategoryId {
  return value as CategoryId;
}
function asCommentId(value: string): CommentId {
  return value as CommentId;
}
function asAttachmentId(value: string): AttachmentId {
  return value as AttachmentId;
}
function asSolutionVersionId(value: string): SolutionVersionId {
  return value as SolutionVersionId;
}
function asAuditId(value: string): AuditEntryId {
  return value as AuditEntryId;
}
function asNotificationId(value: string): NotificationId {
  return value as NotificationId;
}
function asEventId(value: string): TicketEventId {
  return value as TicketEventId;
}

type TicketId = Ticket['id'];

interface AuthChallenge {
  userId: UserId;
  kind: 'mfa_required' | 'mfa_enrollment_required';
  expiresAt: number;
  secret?: string;
  otpauthUrl?: string;
  recoveryCodes?: string[];
}

export interface MockApiOptions {
  latency: LatencyProfile;
  now?: () => Date;
  random?: () => number;
  storage?: Partial<MockStorage>;
  rngSeed?: number;
  persist?: boolean;
}

const VALID_SCOPES = new Set(['mine', 'queue', 'unassigned', 'assigned', 'all']);
const VALID_SORTS = new Set(['updated', 'priority', 'created']);
const TERMINAL_STATUSES = new Set(['resolved', 'closed', 'cancelled']);

export function createMockApi(options: MockApiOptions): HelpdeskApi {
  const storage = createMockStorage(options.storage);
  const baseNow = options.now ?? (() => new Date());
  const random = options.random ?? Math.random;
  const persistEnabled = options.persist !== false;
  const latency = createLatencyController(options.latency, random);
  const scenarioState = createScenarioState();
  const listeners = new Set<(reason: SessionEndReason) => void>();
  const challenges = new Map<string, AuthChallenge>();
  const stepUpUntilBySession = new Map<string, number>();
  const mfaVerifiedAtBySession = new Map<string, string | null>();

  let db: MockDb;
  const loaded = persistEnabled ? loadDb(storage.local, MOCK_DB_VERSION) : null;
  if (loaded) {
    db = loaded;
  } else {
    db = createSeedDb(baseNow(), options.rngSeed);
    if (persistEnabled) {
      saveDb(storage.local, db);
    }
  }

  let storedSession: StoredSession | null = persistEnabled
    ? loadStoredSession(storage.session)
    : null;
  let tokenCounter = 0;

  function now(): Date {
    return new Date(baseNow().getTime() + db.clockOffsetMs);
  }

  function nowIso(): IsoDateString {
    return now().toISOString();
  }

  function persist(): void {
    if (persistEnabled) {
      saveDb(storage.local, db);
    }
  }

  function persistSessionState(): void {
    if (persistEnabled && storedSession) {
      saveStoredSession(storage.session, storedSession);
    }
  }

  function emitSessionEnd(reason: SessionEndReason): void {
    listeners.forEach((listener) => listener(reason));
  }

  function findSessionUser(): { session: Session; user: StoredUser } | null {
    if (!storedSession) {
      return null;
    }
    const session = db.sessions.find(
      (item) => item.id === storedSession?.sessionId && item.userId === storedSession.userId,
    );
    if (!session) {
      if (persistEnabled) removeStoredSession(storage.session);
      storedSession = null;
      return null;
    }
    const user = findUser(db, session.userId);
    if (!user || !user.active) {
      if (persistEnabled) removeStoredSession(storage.session);
      storedSession = null;
      return null;
    }
    return { session, user };
  }

  function requireAuth(): { session: Session; user: StoredUser } {
    const current = findSessionUser();
    if (!current) {
      throw unauthenticated();
    }
    return current;
  }

  function hasPermission(user: StoredUser, permission: string): boolean {
    return resolvePermissionsForUser(user).includes(permission);
  }

  function resolvePermissionsForUser(user: StoredUser): string[] {
    return createPrincipalFromUser(user).permissions;
  }

  function requirePermission(permission: string): { session: Session; user: StoredUser } {
    const current = requireAuth();
    if (!hasPermission(current.user, permission)) {
      throw forbidden('You do not have permission to do that.');
    }
    return current;
  }

  function requireStepUp(session: Session): void {
    const until = stepUpUntilBySession.get(session.id) ?? 0;
    if (until < now().getTime()) {
      throw stepUpRequired();
    }
  }

  function principalFor(user: StoredUser, session: Session): Principal {
    const base = createPrincipalFromUser(user);
    const verified =
      mfaVerifiedAtBySession.has(session.id)
        ? mfaVerifiedAtBySession.get(session.id) ?? null
        : user.mfaVerifiedAt;
    return {
      ...base,
      permissions: createPrincipalFromUser(user).permissions,
      mfaVerifiedAt: verified,
    };
  }

  function isStaff(user: StoredUser): boolean {
    return user.roles.includes('helper') || user.roles.includes('admin');
  }

  function canReadTicket(user: StoredUser, ticket: Ticket): boolean {
    if (user.roles.includes('admin')) {
      return true;
    }
    if (user.roles.includes('requester') && ticket.requesterId === user.id) {
      return true;
    }
    if (user.roles.includes('helper') && (ticket.assigneeId === user.id || ticket.assigneeId === null)) {
      return true;
    }
    return false;
  }

  function findVisibleTicket(ticketId: string, user: StoredUser): Ticket {
    const ticket = db.tickets.find((item) => item.id === ticketId);
    if (!ticket || !canReadTicket(user, ticket)) {
      throw notFound('Ticket not found.');
    }
    return ticket;
  }

  function appointmentForTicket(ticket: Ticket): Appointment | undefined {
    if (!ticket.appointmentId) {
      return undefined;
    }
    return db.appointments.find((appointment) => appointment.id === ticket.appointmentId);
  }

  function actionInputFor(ticket: Ticket): TicketActionInput {
    const appointment = appointmentForTicket(ticket);
    return {
      status: ticket.status,
      complexity: ticket.complexity,
      requesterId: ticket.requesterId,
      assigneeId: ticket.assigneeId,
      resolvedAt: ticket.resolvedAt,
      rounds: appointment?.rounds ?? 0,
      hasOpenProposal: appointment?.slots.some((slot) => slot.status === 'proposed') ?? false,
      scheduledStart: appointment?.scheduledStart ?? null,
    };
  }

  function decorateTicket(ticket: Ticket, principal: Principal): Ticket {
    const enabled = availableActions(actionInputFor(ticket), principal, now())
      .filter((action) => action.enabled)
      .map((action) => action.id);
    return { ...ticket, allowedActions: enabled };
  }

  function assertAction(ticket: Ticket, user: StoredUser, session: Session, actionId: TicketActionId): void {
    const principal = principalFor(user, session);
    const action = availableActions(actionInputFor(ticket), principal, now()).find(
      (item) => item.id === actionId,
    );
    if (!action || !action.enabled) {
      throw forbidden(action?.reason ?? 'That action is not available.');
    }
  }

  function checkVersion(ticket: Ticket, expectedVersion: number): void {
    if (typeof expectedVersion !== 'number' || !Number.isInteger(expectedVersion)) {
      throw validationError('A valid expected version is required.', [
        { loc: ['body', 'expectedVersion'], type: 'invalid_type', msg: 'Expected an integer version' },
      ]);
    }
    if (ticket.version !== expectedVersion) {
      throw problem(
        'conflict',
        409,
        'This ticket changed since it was loaded. Reload and try again.',
      );
    }
  }

  function bumpTicket(ticket: Ticket, changedAt: Date, patch: Partial<Ticket>): void {
    Object.assign(ticket, patch);
    ticket.version += 1;
    ticket.updatedAt = changedAt.toISOString();
  }

  function nextEvent(
    ticketId: TicketId,
    type: TicketEvent['type'],
    actorId: UserId,
    message: string,
    data?: Record<string, string | number | boolean | null>,
  ): TicketEvent {
    const event: TicketEvent = {
      id: asEventId(`evt-${String(++db.counters.event).padStart(4, '0')}`),
      ticketId,
      type,
      actorId,
      at: nowIso(),
      message,
      ...(data ? { data } : {}),
    };
    db.events.push(event);
    return event;
  }

  function addAudit(
    actor: StoredUser,
    action: string,
    resourceType: string,
    resourceId: string,
    summary: string,
    metadata?: Record<string, string | number | boolean | null>,
  ): void {
    const entry: AuditEntry = {
      id: asAuditId(`aud-${String(++db.counters.audit).padStart(4, '0')}`),
      at: nowIso(),
      actorId: actor.id,
      actorName: actor.displayName,
      action,
      resourceType,
      resourceId,
      summary,
      ...(metadata ? { metadata } : {}),
    };
    db.audit.push(entry);
    const previousHash = db.auditHashes[db.auditHashes.length - 1] ?? 'genesis';
    db.auditHashes.push(computeAuditHash(previousHash, entry));
  }

  function notify(
    userId: UserId,
    type: string,
    title: string,
    body: string,
    ticketId: TicketId | null,
  ): void {
    const target = findUser(db, userId);
    if (!target || !target.active) {
      return;
    }
    const prefs = db.notificationPrefs[userId] ?? {
      emailUpdates: true,
      inAppUpdates: true,
      appointmentReminders: true,
    };
    if (!prefs.inAppUpdates) {
      return;
    }
    const notification: Notification = {
      id: asNotificationId(`ntf-${String(++db.counters.notification).padStart(4, '0')}`),
      userId,
      type,
      title,
      body,
      ticketId,
      read: false,
      createdAt: nowIso(),
    };
    db.notifications.push(notification);
  }

  function sendEmail(
    to: string,
    subject: string,
    body: string,
    kind: SimulatedEmail['kind'],
    link: string | null,
  ): void {
    const email: SimulatedEmail = {
      id: `email-${String(++db.counters.email).padStart(4, '0')}`,
      to,
      subject,
      body,
      link,
      kind,
      createdAt: nowIso(),
    };
    db.emails.push(email);
  }

  function adminUsers(): StoredUser[] {
    return db.users.filter((user) => user.active && user.roles.includes('admin'));
  }

  function cloneAppointment(appointment: Appointment): Appointment {
    return { ...appointment, slots: appointment.slots.map((slot) => ({ ...slot })) };
  }

  function refreshAttachmentScan(attachment: Attachment): boolean {
    if (attachment.scanStatus !== 'pending') {
      return false;
    }
    const readyAt = db.attachmentScanReadyAt[attachment.id];
    if (readyAt && now().getTime() >= new Date(readyAt).getTime()) {
      attachment.scanStatus = 'clean';
      return true;
    }
    return false;
  }

  function buildDetail(ticket: Ticket, user: StoredUser, session: Session): TicketDetail {
    const requester = findUser(db, ticket.requesterId);
    if (!requester) {
      throw notFound('Requester not found.');
    }
    const assignee = ticket.assigneeId ? findUser(db, ticket.assigneeId) ?? null : null;
    const category = db.categories.find((item) => item.id === ticket.categoryId) ?? {
      id: ticket.categoryId,
      name: 'Uncategorised',
      parentId: null,
      active: false,
      order: 999,
    };
    const staff = isStaff(user);
    let changed = false;
    const attachments = db.attachments
      .filter((attachment) => attachment.ticketId === ticket.id)
      .map((attachment) => {
        if (refreshAttachmentScan(attachment)) {
          changed = true;
        }
        return { ...attachment };
      })
      .sort((a, b) => a.uploadedAt.localeCompare(b.uploadedAt));
    if (changed) {
      persist();
    }
    const comments = db.comments
      .filter((comment) => comment.ticketId === ticket.id && (staff || !comment.internal))
      .map((comment) => ({ ...comment }))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const events = db.events
      .filter(
        (event) =>
          event.ticketId === ticket.id && (staff || event.type !== 'internal_note_added'),
      )
      .map((event) => ({ ...event }))
      .sort((a, b) => a.at.localeCompare(b.at));
    const solutionVersions = db.solutionVersions
      .filter((version) => version.ticketId === ticket.id)
      .map((version) => ({ ...version, steps: version.steps.map((step) => ({ ...step })) }))
      .sort((a, b) => a.version - b.version);
    const appointment = appointmentForTicket(ticket);
    const linkedTickets = db.tickets
      .filter((item) => item.parentTicketId === ticket.id && canReadTicket(user, item))
      .map((item) => toTicketSummary(db, item));

    return {
      ticket: decorateTicket(ticket, principalFor(user, session)),
      requester: publicUser(requester),
      assignee: assignee ? publicUser(assignee) : null,
      category: { ...category },
      events,
      comments,
      attachments,
      solutionVersions,
      appointment: appointment ? cloneAppointment(appointment) : null,
      linkedTickets,
    };
  }

  function createSessionFor(user: StoredUser): { session: Session; principal: Principal } {
    if (storedSession) {
      const previous = storedSession;
      db.sessions = db.sessions.filter((session) => session.id !== previous.sessionId);
      stepUpUntilBySession.delete(previous.sessionId);
      mfaVerifiedAtBySession.delete(previous.sessionId);
    }
    for (const session of db.sessions) {
      if (session.userId === user.id) {
        session.current = false;
      }
    }
    const sequence = ++db.counters.session;
    const currentTime = now();
    const session: Session = {
      id: `sess-${String(sequence).padStart(4, '0')}`,
      userId: user.id,
      createdAt: currentTime.toISOString(),
      lastSeenAt: currentTime.toISOString(),
      userAgent:
        typeof navigator !== 'undefined' && navigator.userAgent
          ? navigator.userAgent
          : 'HelpDesk Demo Browser',
      ipAddress: '127.0.0.1',
      current: true,
    };
    db.sessions.push(session);
    storedSession = { sessionId: session.id, userId: user.id };
    persistSessionState();
    persist();
    return { session, principal: principalFor(user, session) };
  }

  function endCurrentSession(reason: SessionEndReason, deleteRecord: boolean): void {
    const current = findSessionUser();
    if (current && deleteRecord) {
      db.sessions = db.sessions.filter((session) => session.id !== current.session.id);
    }
    if (storedSession) {
      stepUpUntilBySession.delete(storedSession.sessionId);
      mfaVerifiedAtBySession.delete(storedSession.sessionId);
      if (persistEnabled) removeStoredSession(storage.session);
      storedSession = null;
    }
    if (current) {
      persist();
    }
    emitSessionEnd(reason);
  }

  function issueToken(prefix: string): string {
    tokenCounter += 1;
    return `${prefix}-${hashString(`${prefix}|${nowIso()}|${tokenCounter}|${random()}`)}`;
  }

  function createChallenge(user: StoredUser, kind: AuthChallenge['kind']): string {
    const token = issueToken('challenge');
    challenges.set(token, {
      userId: user.id,
      kind,
      expiresAt: now().getTime() + 10 * 60 * 1000,
    });
    return token;
  }

  function validChallenge(token: string, kind: AuthChallenge['kind']): AuthChallenge {
    const challenge = challenges.get(token);
    if (!challenge || challenge.kind !== kind || challenge.expiresAt < now().getTime()) {
      throw unauthenticated('Your verification session expired. Sign in again.');
    }
    return challenge;
  }

  function request<T>(
    label: string,
    signal: AbortSignal | undefined,
    fn: () => T | Promise<T>,
  ): Promise<T> {
    if (scenarioState.offline) {
      return Promise.reject(
        problem('network-error', 0, 'The network is offline. Reconnect and try again.', {
          kind: 'network',
        }),
      );
    }
    const execute = async (): Promise<T> => {
      try {
        await latency.wait(signal);
        const failure = takeFailure(scenarioState, label);
        if (failure) {
          const rawSlug = failure.problemType?.split(':').pop();
          const slug = isProblemSlug(rawSlug) ? rawSlug : slugForStatus(failure.status);
          throw problem(
            slug,
            failure.status,
            `Simulated failure (${failure.status}) for ${label}.`,
            failure.retryAfterS !== undefined ? { retryAfterS: failure.retryAfterS } : undefined,
          );
        }
        return await fn();
      } catch (error) {
        if (error instanceof ApiError) {
          throw error;
        }
        if (error instanceof DOMException && error.name === 'AbortError') {
          throw new ApiError({ kind: 'aborted', title: 'Request aborted', detail: 'The request was aborted.' });
        }
        throw error;
      }
    };
    return execute();
  }

  function paginate<T extends { id: string }>(
    items: T[],
    sortName: string,
    keyFn: (item: T) => Array<string | number>,
    cursor: string | undefined,
    limitInput: number | undefined,
  ): Page<T> {
    const limit = Math.min(50, Math.max(1, Number.isFinite(limitInput ?? 20) ? Math.trunc(limitInput ?? 20) : 20));
    const sorted = [...items].sort((a, b) => {
      const keyA = keyFn(a);
      const keyB = keyFn(b);
      for (let index = 0; index < Math.max(keyA.length, keyB.length); index += 1) {
        const left = keyA[index];
        const right = keyB[index];
        if (left === right) continue;
        if (left === undefined) return 1;
        if (right === undefined) return -1;
        if (left < right) return 1;
        if (left > right) return -1;
      }
      return 0;
    });
    let startIndex = 0;
    if (cursor) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(decodeURIComponent(cursor));
      } catch {
        throw invalidCursor();
      }
      if (
        typeof parsed !== 'object' ||
        parsed === null ||
        (parsed as { s?: unknown }).s !== sortName ||
        !Array.isArray((parsed as { k?: unknown }).k)
      ) {
        throw invalidCursor();
      }
      const cursorKey = (parsed as { k: unknown[] }).k.filter(
        (part): part is string | number => typeof part === 'string' || typeof part === 'number',
      );
      if (cursorKey.length !== (parsed as { k: unknown[] }).k.length) {
        throw invalidCursor();
      }
      const found = sorted.findIndex((item) => {
        const itemKey = keyFn(item);
        for (let index = 0; index < Math.max(cursorKey.length, itemKey.length); index += 1) {
          const left = cursorKey[index];
          const right = itemKey[index];
          if (left === right) continue;
          if (left === undefined || right === undefined) return false;
          // Descending order: the cursor key came before the item key when left > right.
          return left > right;
        }
        return false;
      });
      startIndex = found === -1 ? sorted.length : found;
    }
    const pageItems = sorted.slice(startIndex, startIndex + limit);
    const hasMore = startIndex + limit < sorted.length;
    const lastItem = pageItems[pageItems.length - 1];
    const nextCursor =
      hasMore && lastItem
        ? encodeURIComponent(JSON.stringify({ s: sortName, k: keyFn(lastItem) }))
        : null;
    return { items: pageItems, nextCursor };
  }

  function findCategoryOrThrow(categoryId: string): Category {
    const category = db.categories.find((item) => item.id === categoryId);
    if (!category) {
      throw validationError('Choose a valid category.', [
        { loc: ['body', 'categoryId'], type: 'invalid_value', msg: 'Choose a valid category' },
      ]);
    }
    return category;
  }

  function parseCategoryId(categoryId: string): Category {
    const category = findCategoryOrThrow(categoryId);
    if (!category.active) {
      throw validationError('That category is no longer available.', [
        { loc: ['body', 'categoryId'], type: 'inactive', msg: 'This category is inactive' },
      ]);
    }
    return category;
  }

  function parseProposalSlots(slots: Array<{ start: string; end: string }>): void {
    if (!Array.isArray(slots) || slots.length < 1 || slots.length > 3) {
      throw validationError('Propose between 1 and 3 slots.', [
        { loc: ['body', 'slots'], type: 'invalid_length', msg: 'Propose between 1 and 3 slots' },
      ]);
    }
    const issues: FieldError[] = [];
    slots.forEach((slot, index) => {
      if (typeof slot.start !== 'string' || typeof slot.end !== 'string') {
        issues.push({ loc: ['body', 'slots', index], type: 'invalid_type', msg: 'Slots need start and end times' });
        return;
      }
      const start = new Date(slot.start).getTime();
      const end = new Date(slot.end).getTime();
      if (Number.isNaN(start) || Number.isNaN(end) || end <= start) {
        issues.push({ loc: ['body', 'slots', index], type: 'invalid_time', msg: 'Each slot must end after it starts' });
        return;
      }
      if (start <= now().getTime()) {
        issues.push({ loc: ['body', 'slots', index], type: 'past_time', msg: 'Slots must be in the future' });
      }
    });
    if (issues.length > 0) {
      throw validationError('Check the proposed slots.', issues);
    }
  }

  function createTicketRecord(
    input: { title: string; description: string; priority: 1 | 2 | 3 | 4; categoryId: string },
    requester: StoredUser,
    parentTicketId: TicketId | null,
  ): Ticket {
    const category = parseCategoryId(input.categoryId);
    const currentTime = now();
    const ticket: Ticket = {
      id: asTicketId(`tkt-${String(++db.counters.ticket).padStart(3, '0')}`),
      number: db.counters.ticketNumber++,
      title: input.title,
      description: input.description,
      priority: input.priority,
      complexity: 'unassessed',
      status: 'open',
      version: 1,
      categoryId: category.id,
      requesterId: requester.id,
      assigneeId: null,
      createdAt: currentTime.toISOString(),
      updatedAt: currentTime.toISOString(),
      resolvedAt: null,
      closedAt: null,
      cancelledAt: null,
      cancellationReason: null,
      solutionVersion: null,
      appointmentId: null,
      parentTicketId,
    };
    db.tickets.push(ticket);
    nextEvent(ticket.id, 'created', requester.id, 'Ticket created');
    addAudit(requester, 'ticket.created', 'ticket', ticket.id, `Ticket created: ${ticket.title}`);
    sendEmail(
      requester.email,
      `We received your ticket (#${ticket.number})`,
      'Your ticket is in the queue and a helper will pick it up soon.',
      'ticket-created',
      `/tickets/${ticket.id}`,
    );
    return ticket;
  }

  function compareSlotOverlap(
    startA: number,
    endA: number,
    startB: number,
    endB: number,
  ): boolean {
    return startA < endB && endA > startB;
  }

  function proposeSlotsForTicket(
    ticketId: string,
    input: { slots: Array<{ start: string; end: string }>; expectedVersion: number },
    signal: AbortSignal | undefined,
    counter: boolean,
  ): Promise<Appointment> {
    return request(
      counter ? `POST /v1/appointments/counter` : `POST /v1/tickets/${ticketId}/appointments`,
      signal,
      () => {
        const { session, user } = requireAuth();
        const ticket = findVisibleTicket(ticketId, user);
        assertAction(ticket, user, session, counter ? 'counter_propose' : 'propose_slots');
        checkVersion(ticket, input.expectedVersion);
        parseProposalSlots(input.slots);
        const currentTime = now();
        const appointment = appointmentForTicket(ticket);
        const existingSlots = appointment ? appointment.slots : [];
        const rounds = Math.min(3, (appointment?.rounds ?? 0) + 1);
        const nextSlots: SlotProposal[] = existingSlots.map((slot) => ({
          ...slot,
          status: slot.status === 'proposed' ? (counter ? 'countered' : 'declined') : slot.status,
        }));
        for (const slot of input.slots) {
          nextSlots.push({
            id: asSlotId(`slot-${String(++db.counters.slot).padStart(4, '0')}`),
            start: new Date(slot.start).toISOString(),
            end: new Date(slot.end).toISOString(),
            proposedBy: user.id,
            status: 'proposed',
          });
        }
        const appointmentId = appointment?.id ?? asAppointmentId(`apt-${String(++db.counters.appointment).padStart(4, '0')}`);
        const nextAppointment: Appointment = {
          id: appointmentId,
          ticketId: ticket.id,
          status: rounds >= 3 ? 'escalated' : 'proposed',
          rounds,
          slots: nextSlots,
          selectedSlotId: null,
          scheduledStart: null,
          scheduledEnd: null,
          createdBy: appointment?.createdBy ?? user.id,
          createdAt: appointment?.createdAt ?? currentTime.toISOString(),
          updatedAt: currentTime.toISOString(),
          outcomeNote: null,
        };
        if (appointment) {
          const index = db.appointments.findIndex((item) => item.id === appointmentId);
          db.appointments[index] = nextAppointment;
        } else {
          db.appointments.push(nextAppointment);
        }
        bumpTicket(ticket, currentTime, { appointmentId, status: 'scheduling' });
        nextEvent(
          ticket.id,
          counter ? 'appointment_countered' : 'appointment_proposed',
          user.id,
          counter ? 'Alternative visit times proposed' : 'Visit times proposed',
          { rounds },
        );
        if (rounds >= 3) {
          nextEvent(
            ticket.id,
            'appointment_escalated',
            user.id,
            'Scheduling escalated to an admin after 3 rounds',
            { rounds },
          );
        }
        const requester = findUser(db, ticket.requesterId);
        const assignee = ticket.assigneeId ? findUser(db, ticket.assigneeId) : undefined;
        if (user.id === ticket.requesterId) {
          if (assignee) {
            notify(assignee.id, 'appointment_countered', 'Requester suggested visit times', 'Review the new times or suggest another slot.', ticket.id);
            sendEmail(assignee.email, 'Visit times changed', 'The requester suggested alternative visit times.', 'appointment-proposed', `/tickets/${ticket.id}`);
          }
        } else if (requester) {
          notify(requester.id, 'appointment_proposed', 'Visit times proposed', 'Choose a slot or suggest another time for your visit.', ticket.id);
          sendEmail(requester.email, 'Visit times proposed', 'Choose one of the proposed times or suggest alternatives.', 'appointment-proposed', `/tickets/${ticket.id}`);
        }
        if (rounds >= 3) {
          for (const admin of adminUsers()) {
            if (admin.id !== user.id) {
              notify(admin.id, 'appointment_escalated', 'Scheduling escalated', 'A ticket reached 3 scheduling rounds and needs an admin.', ticket.id);
            }
          }
        }
        addAudit(
          user,
          counter ? 'appointment.countered' : 'appointment.proposed',
          'appointment',
          appointmentId,
          counter ? 'Alternative visit times proposed' : 'Visit times proposed',
          { rounds },
        );
        persist();
        return cloneAppointment(nextAppointment);
      },
    );
  }

  const scenarioController: ScenarioController = {
    setLatency(profile) {
      latency.setProfile(profile);
    },
    failNext(failOptions) {
      const pending: PendingFailure = { ...failOptions, id: scenarioState.nextFailureId++ };
      scenarioState.pendingFailures.push(pending);
    },
    goOffline() {
      scenarioState.offline = true;
    },
    expireSession() {
      challenges.clear();
      endCurrentSession('expired', true);
    },
    advanceTime(days) {
      db.clockOffsetMs += days * 86_400_000;
      persist();
      return nowIso();
    },
  };

  const demo: DemoApi = {
    async signInPersona(persona: DemoPersonaId): Promise<AuthSessionResult> {
      return request(`POST /v1/auth/demo/${persona}`, undefined, () => {
        const personaIds: Record<DemoPersonaId, string> = {
          requester: 'u-wanjiru',
          helper: 'u-kevin',
          admin: 'u-faith',
        };
        const user = findUser(db, personaIds[persona]);
        if (!user || !user.active) {
          throw notFound('Demo persona not found.');
        }
        const { session } = createSessionFor(user);
        if (isStaff(user)) {
          mfaVerifiedAtBySession.set(session.id, nowIso());
        } else {
          mfaVerifiedAtBySession.set(session.id, null);
        }
        addAudit(user, 'auth.persona_sign_in', 'user', user.id, `Signed in as demo ${persona}`);
        persist();
        return {
          principal: principalFor(user, session),
          accessToken: null,
          expiresAt: null,
        };
      });
    },
    async inbox(): Promise<SimulatedEmail[]> {
      return request('GET /v1/demo/inbox', undefined, () =>
        [...db.emails].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      );
    },
    async reset(): Promise<void> {
      challenges.clear();
      stepUpUntilBySession.clear();
      mfaVerifiedAtBySession.clear();
      scenarioState.offline = false;
      scenarioState.pendingFailures = [];
      db = createSeedDb(baseNow(), options.rngSeed);
      if (persistEnabled) {
        clearDb(storage.local);
        saveDb(storage.local, db);
        removeStoredSession(storage.session);
      }
      storedSession = null;
      emitSessionEnd('user_action');
    },
    async setLatency(profile: LatencyProfile): Promise<void> {
      scenarioController.setLatency(profile);
    },
    async failNext(failOptions: FailNextOptions): Promise<void> {
      scenarioController.failNext(failOptions);
    },
    async goOffline(offline: boolean): Promise<void> {
      if (offline) {
        scenarioController.goOffline();
      } else {
        scenarioState.offline = false;
      }
    },
    async expireSession(): Promise<void> {
      scenarioController.expireSession();
    },
    async advanceTime(days: number): Promise<IsoDateString> {
      return scenarioController.advanceTime(days);
    },
  };

  return {
    auth: {
      register(input, signal) {
        return request('POST /v1/auth/register', signal, () => {
          const displayName = parseInput(displayNameSchema, input.displayName, 'Check your name.');
          const email = parseInput(emailSchema, input.email, 'Check your email address.');
          const password = parseInput(passwordSchema, input.password, 'Choose a stronger password.');
          if (!input.department || !input.department.trim() || input.department.trim().length > 120) {
            throw validationError('Check your department.', [
              { loc: ['body', 'department'], type: 'invalid_value', msg: 'Enter a department' },
            ]);
          }
          if (db.users.some((user) => user.email.toLowerCase() === email.toLowerCase())) {
            throw validationError('An account with this email already exists.', [
              { loc: ['body', 'email'], type: 'conflict', msg: 'An account with this email already exists' },
            ]);
          }
          const currentTime = now();
          const user: StoredUser = {
            id: asUserId(`u-${String(++db.counters.user).padStart(3, '0')}`),
            email,
            displayName,
            roles: ['requester'],
            department: input.department.trim(),
            active: true,
            emailVerified: false,
            mfaEnabled: false,
            mfaVerifiedAt: null,
            timezone: 'Africa/Nairobi',
            createdAt: currentTime.toISOString(),
            updatedAt: currentTime.toISOString(),
            password,
          };
          db.users.push(user);
          const token = issueToken('verify');
          db.verificationTokens[token] = {
            userId: user.id,
            email: user.email,
            expiresAt: new Date(currentTime.getTime() + 24 * 3_600_000).toISOString(),
          };
          sendEmail(
            user.email,
            'Verify your HelpDesk email',
            'Open the verification link to activate your account.',
            'verification',
            `/verify-email#token=${token}`,
          );
          addAudit(user, 'user.registered', 'user', user.id, 'New requester account registered');
          persist();
          return { userId: user.id, email: user.email, requiresVerification: true };
        });
      },
      verifyEmail(input, signal) {
        return request('POST /v1/auth/verify-email', signal, () => {
          const record = db.verificationTokens[input.token];
          if (!record || new Date(record.expiresAt).getTime() < now().getTime()) {
            throw validationError('This verification link is invalid or has expired.');
          }
          const user = findUser(db, record.userId);
          if (!user) {
            throw validationError('This verification link is invalid or has expired.');
          }
          user.emailVerified = true;
          user.updatedAt = nowIso();
          delete db.verificationTokens[input.token];
          addAudit(user, 'user.email_verified', 'user', user.id, 'Email address verified');
          persist();
        });
      },
      resendVerification(email, signal) {
        return request('POST /v1/auth/resend-verification', signal, () => {
          const user = db.users.find(
            (item) => item.email.toLowerCase() === email.trim().toLowerCase(),
          );
          if (user && user.active && !user.emailVerified) {
            const token = issueToken('verify');
            db.verificationTokens[token] = {
              userId: user.id,
              email: user.email,
              expiresAt: new Date(now().getTime() + 24 * 3_600_000).toISOString(),
            };
            sendEmail(
              user.email,
              'Verify your HelpDesk email',
              'Open the verification link to activate your account.',
              'verification',
              `/verify-email#token=${token}`,
            );
            persist();
          }
        });
      },
      login(input, signal): Promise<LoginResult> {
        return request('POST /v1/auth/login', signal, () => {
          const user = db.users.find(
            (item) => item.email.toLowerCase() === input.email.trim().toLowerCase(),
          );
          if (!user || user.password !== input.password || !user.active) {
            throw unauthenticated('Invalid email or password.');
          }
          if (!user.emailVerified) {
            throw forbidden('Verify your email address before signing in.');
          }
          if (isStaff(user)) {
            const token = createChallenge(
              user,
              user.mfaEnabled ? 'mfa_required' : 'mfa_enrollment_required',
            );
            return user.mfaEnabled
              ? ({ kind: 'mfa_required', challengeToken: token } as const)
              : ({ kind: 'mfa_enrollment_required', challengeToken: token } as const);
          }
          const { session } = createSessionFor(user);
          mfaVerifiedAtBySession.set(session.id, null);
          addAudit(user, 'auth.login', 'user', user.id, 'Signed in');
          persist();
          return { kind: 'authenticated', principal: principalFor(user, session) } as const;
        });
      },
      mfaVerify(input, signal) {
        return request('POST /v1/auth/mfa/verify', signal, () => {
          const challenge = validChallenge(input.challengeToken, 'mfa_required');
          const parsedCode = parseInput(mfaCodeSchema, input.code, 'Enter the 6-digit code.');
          if (parsedCode !== DEMO_MFA_CODE) {
            throw validationError('That verification code is not correct.', [
              { loc: ['body', 'code'], type: 'invalid_code', msg: 'That code is not correct' },
            ]);
          }
          const user = findUser(db, challenge.userId);
          if (!user || !user.active) {
            throw unauthenticated('Your account is no longer active.');
          }
          challenges.delete(input.challengeToken);
          user.mfaVerifiedAt = nowIso();
          user.updatedAt = nowIso();
          const { session } = createSessionFor(user);
          mfaVerifiedAtBySession.set(session.id, nowIso());
          addAudit(user, 'auth.mfa_verified', 'user', user.id, 'Signed in with MFA');
          persist();
          return {
            principal: principalFor(user, session),
            accessToken: null,
            expiresAt: null,
          };
        });
      },
      mfaEnrollStart(challengeToken, signal): Promise<MfaEnrollment> {
        return request('POST /v1/auth/mfa/enroll/start', signal, () => {
          const challenge = validChallenge(challengeToken, 'mfa_enrollment_required');
          const user = findUser(db, challenge.userId);
          if (!user) {
            throw unauthenticated('Your account is no longer active.');
          }
          const secret = `JBSWY3DPEHPK3PXP${hashString(user.id).slice(0, 4).toUpperCase()}`;
          const recoveryCodes = Array.from({ length: 8 }, () => {
            const left = Math.floor(random() * 0xffff)
              .toString(16)
              .toUpperCase()
              .padStart(4, '0');
            const right = Math.floor(random() * 0xffff)
              .toString(16)
              .toUpperCase()
              .padStart(4, '0');
            return `${left}-${right}`;
          });
          const otpauthUrl = `otpauth://totp/HelpDesk:${encodeURIComponent(user.email)}?secret=${secret}&issuer=HelpDesk`;
          challenge.secret = secret;
          challenge.otpauthUrl = otpauthUrl;
          challenge.recoveryCodes = recoveryCodes;
          return { secret, otpauthUrl, recoveryCodes };
        });
      },
      mfaEnrollConfirm(input, signal) {
        return request('POST /v1/auth/mfa/enroll/confirm', signal, () => {
          const challenge = validChallenge(input.challengeToken, 'mfa_enrollment_required');
          const parsedCode = parseInput(mfaCodeSchema, input.code, 'Enter the 6-digit code.');
          if (parsedCode !== DEMO_MFA_CODE) {
            throw validationError('That verification code is not correct.', [
              { loc: ['body', 'code'], type: 'invalid_code', msg: 'That code is not correct' },
            ]);
          }
          const user = findUser(db, challenge.userId);
          if (!user || !user.active) {
            throw unauthenticated('Your account is no longer active.');
          }
          user.mfaEnabled = true;
          user.mfaVerifiedAt = nowIso();
          user.updatedAt = nowIso();
          challenges.delete(input.challengeToken);
          const { session } = createSessionFor(user);
          mfaVerifiedAtBySession.set(session.id, nowIso());
          addAudit(user, 'auth.mfa_enrolled', 'user', user.id, 'Enrolled in TOTP MFA');
          persist();
          return {
            principal: principalFor(user, session),
            accessToken: null,
            expiresAt: null,
          };
        });
      },
      forgotPassword(email, signal) {
        return request('POST /v1/auth/password/forgot', signal, () => {
          const normalized = email.trim().toLowerCase();
          const user = db.users.find((item) => item.email.toLowerCase() === normalized && item.active);
          if (user) {
            const token = issueToken('reset');
            db.resetTokens[token] = {
              userId: user.id,
              expiresAt: new Date(now().getTime() + 3_600_000).toISOString(),
            };
            sendEmail(
              user.email,
              'Reset your HelpDesk password',
              'Use the link below to choose a new password. It expires in one hour.',
              'password-reset',
              `/reset-password#token=${token}`,
            );
            persist();
          }
        });
      },
      resetPassword(input, signal) {
        return request('POST /v1/auth/password/reset', signal, () => {
          const parsedPassword = parseInput(passwordSchema, input.password, 'Choose a stronger password.');
          const record = db.resetTokens[input.token];
          if (!record || new Date(record.expiresAt).getTime() < now().getTime()) {
            throw validationError('This reset link is invalid or has expired.');
          }
          const user = findUser(db, record.userId);
          if (!user) {
            throw validationError('This reset link is invalid or has expired.');
          }
          user.password = parsedPassword;
          user.updatedAt = nowIso();
          delete db.resetTokens[input.token];
          db.sessions = db.sessions.filter((session) => session.userId !== user.id);
          if (storedSession?.userId === user.id) {
            storedSession = null;
            if (persistEnabled) removeStoredSession(storage.session);
          }
          addAudit(user, 'auth.password_reset', 'user', user.id, 'Password reset completed');
          persist();
        });
      },
      changePassword(input, signal) {
        return request('POST /v1/auth/password/change', signal, () => {
          const { session, user } = requireAuth();
          const parsedPassword = parseInput(passwordSchema, input.newPassword, 'Choose a stronger password.');
          if (user.password !== input.currentPassword) {
            throw validationError('Your current password is not correct.', [
              { loc: ['body', 'currentPassword'], type: 'invalid_credentials', msg: 'Current password is not correct' },
            ]);
          }
          user.password = parsedPassword;
          user.updatedAt = nowIso();
          db.sessions = db.sessions.filter(
            (item) => item.userId !== user.id || item.id === session.id,
          );
          addAudit(user, 'auth.password_changed', 'user', user.id, 'Password changed');
          persist();
        });
      },
      logout(signal) {
        return request('POST /v1/auth/logout', signal, () => {
          const current = findSessionUser();
          if (current) {
            db.sessions = db.sessions.filter((session) => session.id !== current.session.id);
          }
          endCurrentSession('user_action', false);
          persist();
        });
      },
      logoutAll(signal) {
        return request('POST /v1/auth/logout-all', signal, () => {
          const current = findSessionUser();
          if (current) {
            db.sessions = db.sessions.filter((session) => session.userId !== current.user.id);
          }
          endCurrentSession('user_action', false);
          persist();
        });
      },
      stepUp(code, signal) {
        return request('POST /v1/auth/step-up', signal, () => {
          const { session, user } = requireAuth();
          const parsedCode = parseInput(mfaCodeSchema, code, 'Enter the 6-digit code.');
          if (parsedCode !== DEMO_MFA_CODE) {
            throw validationError('That verification code is not correct.', [
              { loc: ['body', 'code'], type: 'invalid_code', msg: 'That code is not correct' },
            ]);
          }
          stepUpUntilBySession.set(session.id, now().getTime() + STEP_UP_WINDOW_MS);
          addAudit(user, 'auth.step_up', 'user', user.id, 'Step-up verification completed');
          persist();
          return principalFor(user, session);
        });
      },
      getMe(signal) {
        return request('GET /v1/users/me', signal, () => {
          const { session, user } = requireAuth();
          session.lastSeenAt = nowIso();
          return principalFor(user, session);
        });
      },
      listSessions(signal) {
        return request('GET /v1/auth/sessions', signal, () => {
          const { session, user } = requireAuth();
          return db.sessions
            .filter((item) => item.userId === user.id)
            .map((item) => ({ ...item, current: item.id === session.id }))
            .sort((a, b) => Number(b.current) - Number(a.current) || b.lastSeenAt.localeCompare(a.lastSeenAt));
        });
      },
      revokeSession(sessionId, signal) {
        return request(`DELETE /v1/auth/sessions/${sessionId}`, signal, () => {
          const { session, user } = requireAuth();
          const target = db.sessions.find((item) => item.id === sessionId);
          if (!target) {
            throw notFound('Session not found.');
          }
          const own = target.userId === user.id;
          if (!own) {
            if (!hasPermission(user, 'session:revoke:any')) {
              throw notFound('Session not found.');
            }
            requireStepUp(session);
          }
          db.sessions = db.sessions.filter((item) => item.id !== sessionId);
          if (target.id === session.id) {
            endCurrentSession('revoked', false);
          } else {
            addAudit(user, 'session.revoked', 'session', sessionId, 'Session revoked');
          }
          persist();
        });
      },
    },
    account: {
      getProfile(signal) {
        return request('GET /v1/users/me', signal, () => {
          const { user } = requireAuth();
          return publicUser(user);
        });
      },
      updateProfile(input, signal) {
        return request('PATCH /v1/users/me', signal, () => {
          const { session, user } = requireAuth();
          const displayName = parseInput(displayNameSchema, input.displayName, 'Check your name.');
          if (!input.department.trim() || input.department.trim().length > 120) {
            throw validationError('Check your department.', [
              { loc: ['body', 'department'], type: 'invalid_value', msg: 'Enter a department' },
            ]);
          }
          try {
            new Intl.DateTimeFormat('en-US', { timeZone: input.timezone }).format(now());
          } catch {
            throw validationError('Choose a valid timezone.', [
              { loc: ['body', 'timezone'], type: 'invalid_value', msg: 'Choose a valid IANA timezone' },
            ]);
          }
          user.displayName = displayName;
          user.department = input.department.trim();
          user.timezone = input.timezone;
          user.updatedAt = nowIso();
          addAudit(user, 'profile.updated', 'user', user.id, 'Profile updated');
          persist();
          return principalFor(user, session);
        });
      },
    },
    tickets: {
      list(query = {}, signal) {
        return request('GET /v1/tickets', signal, () => {
          const { user } = requireAuth();
          if (query.scope !== undefined && !VALID_SCOPES.has(query.scope)) {
            throw validationError('Unknown ticket scope.');
          }
          if (query.sort !== undefined && !VALID_SORTS.has(query.sort)) {
            throw validationError('Unknown sort option.');
          }
          const statusFilter = query.status ?? 'all';
          if (statusFilter !== 'all' && !TICKET_STATUSES.includes(statusFilter as (typeof TICKET_STATUSES)[number])) {
            throw validationError('Unknown ticket status.');
          }
          let tickets = db.tickets.filter((ticket) => canReadTicket(user, ticket));
          const scope = query.scope;
          if (scope === 'all') {
            if (!hasPermission(user, 'ticket:read:any')) {
              throw forbidden('You do not have permission to view all tickets.');
            }
            tickets = [...db.tickets];
          } else if (scope === 'queue' || scope === 'unassigned' || scope === 'assigned') {
            if (!hasPermission(user, 'ticket:read:unassigned') && !hasPermission(user, 'ticket:read:assigned')) {
              throw forbidden('You do not have permission to view the queue.');
            }
            if (scope === 'queue') {
              tickets = db.tickets.filter((ticket) => ticket.assigneeId === null && ticket.status === 'open');
            } else if (scope === 'unassigned') {
              tickets = db.tickets.filter((ticket) => ticket.assigneeId === null);
            } else {
              tickets = db.tickets.filter((ticket) => ticket.assigneeId === user.id);
            }
          } else if (scope === 'mine') {
            tickets = db.tickets.filter(
              (ticket) =>
                ticket.requesterId === user.id ||
                (ticket.assigneeId === user.id && isStaff(user)),
            );
          }
          if (statusFilter !== 'all') {
            tickets = tickets.filter((ticket) => ticket.status === statusFilter);
          }
          if (query.priority !== undefined && String(query.priority) !== 'all') {
            const priority = Number(query.priority);
            if (![1, 2, 3, 4].includes(priority)) {
              throw validationError('Unknown priority filter.');
            }
            tickets = tickets.filter((ticket) => ticket.priority === priority);
          }
          if (query.categoryId !== undefined && query.categoryId !== 'all') {
            tickets = tickets.filter((ticket) => ticket.categoryId === query.categoryId);
          }
          const needle = (query.q ?? '').trim().toLowerCase();
          if (needle) {
            tickets = tickets.filter(
              (ticket) =>
                ticket.title.toLowerCase().includes(needle) ||
                ticket.description.toLowerCase().includes(needle),
            );
          }
          const sort = query.sort ?? 'updated';
          const keyFn = (ticket: Ticket): Array<string | number> => {
            if (sort === 'created') return [ticket.createdAt, ticket.id];
            if (sort === 'priority') return [ticket.priority, ticket.updatedAt, ticket.id];
            return [ticket.updatedAt, ticket.id];
          };
          const page = paginate(tickets, sort, keyFn, query.cursor, query.limit);
          const items: TicketSummary[] = page.items.map((ticket) => toTicketSummary(db, ticket));
          return { items, nextCursor: page.nextCursor };
        });
      },
      get(ticketId, signal) {
        return request(`GET /v1/tickets/${ticketId}`, signal, () => {
          const { session, user } = requireAuth();
          const ticket = findVisibleTicket(ticketId, user);
          return buildDetail(ticket, user, session);
        });
      },
      getEvents(ticketId, signal) {
        return request(`GET /v1/tickets/${ticketId}/events`, signal, () => {
          const { user } = requireAuth();
          const ticket = findVisibleTicket(ticketId, user);
          const staff = isStaff(user);
          return db.events
            .filter((event) => event.ticketId === ticket.id && (staff || event.type !== 'internal_note_added'))
            .map((event) => ({ ...event }))
            .sort((a, b) => a.at.localeCompare(b.at));
        });
      },
      create(input, options) {
        return request('POST /v1/tickets', options.signal, () => {
          const { user } = requireAuth();
          if (!hasPermission(user, 'ticket:create')) {
            throw forbidden('You do not have permission to create tickets.');
          }
          if (!options.idempotencyKey || options.idempotencyKey.length > 128) {
            throw validationError('An idempotency key is required.', [
              { loc: ['headers', 'Idempotency-Key'], type: 'invalid_value', msg: 'Provide an idempotency key' },
            ]);
          }
          const parsed = parseInput(createTicketSchema, input, 'Check the ticket details.');
          const fingerprint = hashString(
            JSON.stringify({
              title: parsed.title,
              description: parsed.description,
              priority: parsed.priority,
              categoryId: parsed.categoryId,
            }),
          );
          const existing = db.idempotency[options.idempotencyKey];
          if (existing) {
            const existingTicket = db.tickets.find((ticket) => ticket.id === existing.ticketId);
            if (existingTicket) {
              return decorateTicket(existingTicket, principalFor(user, requireAuth().session));
            }
          }
          parseCategoryId(parsed.categoryId);
          const ticket = createTicketRecord(
            {
              title: parsed.title,
              description: parsed.description,
              priority: parsed.priority,
              categoryId: parsed.categoryId,
            },
            user,
            null,
          );
          db.idempotency[options.idempotencyKey] = {
            ticketId: ticket.id,
            fingerprint,
            createdAt: nowIso(),
          };
          persist();
          return decorateTicket(ticket, principalFor(user, requireAuth().session));
        });
      },
      createFollowUp(ticketId, input, options) {
        return request(`POST /v1/tickets/${ticketId}/follow-up`, options.signal, () => {
          const { session, user } = requireAuth();
          if (!hasPermission(user, 'ticket:create')) {
            throw forbidden('You do not have permission to create tickets.');
          }
          const parent = findVisibleTicket(ticketId, user);
          assertAction(parent, user, session, 'create_follow_up');
          if (!options.idempotencyKey || options.idempotencyKey.length > 128) {
            throw validationError('An idempotency key is required.');
          }
          const parsed = parseInput(createTicketSchema, input, 'Check the ticket details.');
          const existing = db.idempotency[options.idempotencyKey];
          if (existing) {
            const existingTicket = db.tickets.find((ticket) => ticket.id === existing.ticketId);
            if (existingTicket) {
              return decorateTicket(existingTicket, principalFor(user, requireAuth().session));
            }
          }
          const ticket = createTicketRecord(
            {
              title: parsed.title,
              description: parsed.description,
              priority: parsed.priority,
              categoryId: parsed.categoryId,
            },
            user,
            parent.id,
          );
          nextEvent(
            parent.id,
            'follow_up_created',
            user.id,
            `Follow-up ticket created`,
            { followUpTicketId: ticket.id },
          );
          db.idempotency[options.idempotencyKey] = {
            ticketId: ticket.id,
            fingerprint: hashString(JSON.stringify({ parent: parent.id, ...parsed })),
            createdAt: nowIso(),
          };
          persist();
          return decorateTicket(ticket, principalFor(user, requireAuth().session));
        });
      },
      claim(ticketId, expectedVersion, signal) {
        return request(`POST /v1/tickets/${ticketId}/claim`, signal, () => {
          const { session, user } = requireAuth();
          const ticket = findVisibleTicket(ticketId, user);
          assertAction(ticket, user, session, 'claim');
          checkVersion(ticket, expectedVersion);
          const changedAt = now();
          bumpTicket(ticket, changedAt, { assigneeId: user.id, status: 'assigned' });
          nextEvent(ticket.id, 'claimed', user.id, `Claimed by ${user.displayName}`);
          const requester = findUser(db, ticket.requesterId);
          if (requester) {
            notify(requester.id, 'ticket_claimed', 'A helper claimed your ticket', `${user.displayName} is looking at your ticket.`, ticket.id);
            sendEmail(requester.email, 'Your ticket was claimed', `${user.displayName} claimed your ticket.`, 'assignment', `/tickets/${ticket.id}`);
          }
          addAudit(user, 'ticket.claimed', 'ticket', ticket.id, `${user.displayName} claimed the ticket`);
          persist();
          return decorateTicket(ticket, principalFor(user, session));
        });
      },
      assign(ticketId, input, signal) {
        return request(`POST /v1/tickets/${ticketId}/assign`, signal, () => {
          const { session, user } = requireAuth();
          const ticket = findVisibleTicket(ticketId, user);
          assertAction(ticket, user, session, 'assign');
          checkVersion(ticket, input.expectedVersion);
          const target = findUser(db, input.assigneeId);
          if (!target || !target.active || (!target.roles.includes('helper') && !target.roles.includes('admin'))) {
            throw validationError('Choose an active helper.', [
              { loc: ['body', 'assigneeId'], type: 'invalid_value', msg: 'Choose an active helper' },
            ]);
          }
          const changedAt = now();
          bumpTicket(ticket, changedAt, {
            assigneeId: target.id,
            status: ticket.status === 'open' ? 'assigned' : ticket.status,
          });
          nextEvent(ticket.id, 'assigned', user.id, `Assigned to ${target.displayName}`);
          notify(target.id, 'ticket_assigned', 'A ticket was assigned to you', `${user.displayName} assigned a ticket to you.`, ticket.id);
          const requester = findUser(db, ticket.requesterId);
          if (requester) {
            notify(requester.id, 'ticket_assigned', 'Your ticket was assigned', `${target.displayName} will work on your ticket.`, ticket.id);
            sendEmail(requester.email, 'Your ticket was assigned', `${target.displayName} will work on your ticket.`, 'assignment', `/tickets/${ticket.id}`);
          }
          addAudit(user, 'ticket.assigned', 'ticket', ticket.id, `Assigned to ${target.displayName}`);
          persist();
          return decorateTicket(ticket, principalFor(user, session));
        });
      },
      start(ticketId, expectedVersion, signal) {
        return request(`POST /v1/tickets/${ticketId}/start`, signal, () => {
          const { session, user } = requireAuth();
          const ticket = findVisibleTicket(ticketId, user);
          assertAction(ticket, user, session, 'start');
          checkVersion(ticket, expectedVersion);
          const changedAt = now();
          bumpTicket(ticket, changedAt, { status: 'in_progress' });
          nextEvent(ticket.id, 'started', user.id, 'Work started');
          addAudit(user, 'ticket.started', 'ticket', ticket.id, 'Work started');
          persist();
          return decorateTicket(ticket, principalFor(user, session));
        });
      },
      classify(ticketId, input, signal) {
        return request(`POST /v1/tickets/${ticketId}/classify`, signal, () => {
          const { session, user } = requireAuth();
          const ticket = findVisibleTicket(ticketId, user);
          assertAction(ticket, user, session, 'classify');
          checkVersion(ticket, input.expectedVersion);
          const parsed = parseInput(
            classifySchema,
            { complexity: input.complexity, categoryId: input.categoryId },
            'Check the classification.',
          );
          const category = parseCategoryId(parsed.categoryId);
          const changedAt = now();
          const patch: Partial<Ticket> = { complexity: parsed.complexity, categoryId: category.id };
          if (parsed.complexity === 'complex') {
            patch.status = 'scheduling';
            if (!ticket.appointmentId) {
              const appointment: Appointment = {
                id: asAppointmentId(`apt-${String(++db.counters.appointment).padStart(4, '0')}`),
                ticketId: ticket.id,
                status: 'proposed',
                rounds: 0,
                slots: [],
                selectedSlotId: null,
                scheduledStart: null,
                scheduledEnd: null,
                createdBy: user.id,
                createdAt: changedAt.toISOString(),
                updatedAt: changedAt.toISOString(),
                outcomeNote: null,
              };
              db.appointments.push(appointment);
              patch.appointmentId = appointment.id;
            }
          } else if (ticket.status === 'scheduling') {
            patch.status = 'in_progress';
          }
          bumpTicket(ticket, changedAt, patch);
          nextEvent(ticket.id, 'classified', user.id, `Classified as ${parsed.complexity}`, {
            complexity: parsed.complexity,
            categoryId: category.id,
          });
          if (requesterUserExists(ticket.requesterId)) {
            notify(ticket.requesterId, 'ticket_classified', 'Your ticket was classified', parsed.complexity === 'complex' ? 'An on-site visit is needed and times will be proposed.' : 'A step-by-step solution can now be published.', ticket.id);
          }
          addAudit(user, 'ticket.classified', 'ticket', ticket.id, `Classified as ${parsed.complexity}`, {
            complexity: parsed.complexity,
          });
          persist();
          return decorateTicket(ticket, principalFor(user, session));
        });
      },
      resolve(ticketId, expectedVersion, signal) {
        return request(`POST /v1/tickets/${ticketId}/resolve`, signal, () => {
          const { session, user } = requireAuth();
          const ticket = findVisibleTicket(ticketId, user);
          assertAction(ticket, user, session, 'resolve');
          checkVersion(ticket, expectedVersion);
          const changedAt = now();
          bumpTicket(ticket, changedAt, {
            status: 'resolved',
            resolvedAt: changedAt.toISOString(),
            closedAt: null,
          });
          nextEvent(ticket.id, 'resolved', user.id, 'Ticket resolved');
          const requester = findUser(db, ticket.requesterId);
          if (requester) {
            notify(requester.id, 'ticket_resolved', 'Your ticket was resolved', 'Reply within 7 days if the problem comes back.', ticket.id);
            sendEmail(requester.email, 'Your ticket was resolved', 'Reply within 7 days if the problem comes back, or open a follow-up later.', 'status-update', `/tickets/${ticket.id}`);
          }
          addAudit(user, 'ticket.resolved', 'ticket', ticket.id, 'Ticket resolved');
          persist();
          return decorateTicket(ticket, principalFor(user, session));
        });
      },
      confirmResolved(ticketId, expectedVersion, signal) {
        return request(`POST /v1/tickets/${ticketId}/confirm`, signal, () => {
          const { session, user } = requireAuth();
          const ticket = findVisibleTicket(ticketId, user);
          assertAction(ticket, user, session, 'confirm_resolved');
          checkVersion(ticket, expectedVersion);
          const changedAt = now();
          bumpTicket(ticket, changedAt, {
            status: 'resolved',
            resolvedAt: changedAt.toISOString(),
            closedAt: null,
          });
          nextEvent(ticket.id, 'confirmed_resolved', user.id, 'Requester confirmed the solution worked');
          nextEvent(ticket.id, 'resolved', user.id, 'Ticket resolved');
          const assignee = ticket.assigneeId ? findUser(db, ticket.assigneeId) : undefined;
          if (assignee) {
            notify(assignee.id, 'ticket_confirmed', 'Requester confirmed the fix', 'The ticket was resolved after confirmation.', ticket.id);
            sendEmail(assignee.email, 'Ticket confirmed resolved', 'The requester confirmed the solution worked.', 'status-update', `/tickets/${ticket.id}`);
          }
          addAudit(user, 'ticket.confirmed_resolved', 'ticket', ticket.id, 'Requester confirmed resolution');
          persist();
          return decorateTicket(ticket, principalFor(user, session));
        });
      },
      reportStillBroken(ticketId, expectedVersion, signal) {
        return request(`POST /v1/tickets/${ticketId}/still-broken`, signal, () => {
          const { session, user } = requireAuth();
          const ticket = findVisibleTicket(ticketId, user);
          assertAction(ticket, user, session, 'report_still_broken');
          checkVersion(ticket, expectedVersion);
          const changedAt = now();
          bumpTicket(ticket, changedAt, { status: 'in_progress', resolvedAt: null });
          nextEvent(ticket.id, 'still_broken', user.id, 'Requester reported the solution did not work');
          const assignee = ticket.assigneeId ? findUser(db, ticket.assigneeId) : undefined;
          if (assignee) {
            notify(assignee.id, 'ticket_still_broken', 'The solution did not work', 'The ticket went back to in progress.', ticket.id);
            sendEmail(assignee.email, 'Solution did not work', 'The requester reported the issue is still happening.', 'status-update', `/tickets/${ticket.id}`);
          }
          addAudit(user, 'ticket.still_broken', 'ticket', ticket.id, 'Requester reported the solution did not work');
          persist();
          return decorateTicket(ticket, principalFor(user, session));
        });
      },
      reopen(ticketId, expectedVersion, signal) {
        return request(`POST /v1/tickets/${ticketId}/reopen`, signal, () => {
          const { session, user } = requireAuth();
          const ticket = findVisibleTicket(ticketId, user);
          assertAction(ticket, user, session, 'reopen');
          checkVersion(ticket, expectedVersion);
          const changedAt = now();
          bumpTicket(ticket, changedAt, {
            status: 'in_progress',
            resolvedAt: null,
            closedAt: null,
          });
          nextEvent(ticket.id, 'reopened', user.id, 'Requester reopened the ticket');
          const assignee = ticket.assigneeId ? findUser(db, ticket.assigneeId) : undefined;
          if (assignee) {
            notify(assignee.id, 'ticket_reopened', 'Ticket reopened', 'The requester reported the problem came back.', ticket.id);
            sendEmail(assignee.email, 'Ticket reopened', 'The requester reopened the ticket.', 'status-update', `/tickets/${ticket.id}`);
          }
          addAudit(user, 'ticket.reopened', 'ticket', ticket.id, 'Requester reopened the ticket');
          persist();
          return decorateTicket(ticket, principalFor(user, session));
        });
      },
      cancel(ticketId, input, signal) {
        return request(`POST /v1/tickets/${ticketId}/cancel`, signal, () => {
          const { session, user } = requireAuth();
          const ticket = findVisibleTicket(ticketId, user);
          assertAction(ticket, user, session, 'cancel');
          checkVersion(ticket, input.expectedVersion);
          const parsed = parseInput(cancelTicketSchema, { reason: input.reason }, 'Add a cancellation reason.');
          const changedAt = now();
          bumpTicket(ticket, changedAt, {
            status: 'cancelled',
            cancelledAt: changedAt.toISOString(),
            cancellationReason: parsed.reason,
          });
          nextEvent(ticket.id, 'cancelled', user.id, `Ticket cancelled: ${parsed.reason}`);
          const assignee = ticket.assigneeId ? findUser(db, ticket.assigneeId) : undefined;
          if (assignee && assignee.id !== user.id) {
            notify(assignee.id, 'ticket_cancelled', 'Ticket cancelled', 'A ticket assigned to you was cancelled.', ticket.id);
            sendEmail(assignee.email, 'Ticket cancelled', 'A ticket assigned to you was cancelled.', 'status-update', `/tickets/${ticket.id}`);
          }
          addAudit(user, 'ticket.cancelled', 'ticket', ticket.id, 'Ticket cancelled', {
            reason: parsed.reason,
          });
          persist();
          return decorateTicket(ticket, principalFor(user, session));
        });
      },
      link(ticketId, input, signal) {
        return request(`POST /v1/tickets/${ticketId}/link`, signal, () => {
          const { session, user } = requireAuth();
          const ticket = findVisibleTicket(ticketId, user);
          assertAction(ticket, user, session, 'link');
          checkVersion(ticket, input.expectedVersion);
          const parent = findVisibleTicket(input.parentTicketId, user);
          if (parent.id === ticket.id) {
            throw validationError('A ticket cannot be linked to itself.', [
              { loc: ['body', 'parentTicketId'], type: 'invalid_value', msg: 'Choose another ticket' },
            ]);
          }
          const changedAt = now();
          bumpTicket(ticket, changedAt, { parentTicketId: parent.id });
          nextEvent(ticket.id, 'linked', user.id, `Linked under ticket #${parent.number}`);
          addAudit(user, 'ticket.linked', 'ticket', ticket.id, `Linked under ticket #${parent.number}`);
          persist();
          return decorateTicket(ticket, principalFor(user, session));
        });
      },
      bulkReassign(input, signal) {
        return request('POST /v1/tickets/bulk-reassign', signal, () => {
          const { session, user } = requireAuth();
          if (!hasPermission(user, 'ticket:assign')) {
            throw forbidden('You do not have permission to reassign tickets.');
          }
          if (!Array.isArray(input.ticketIds) || input.ticketIds.length === 0) {
            throw validationError('Choose at least one ticket.');
          }
          const target = findUser(db, input.assigneeId);
          if (!target || !target.active || (!target.roles.includes('helper') && !target.roles.includes('admin'))) {
            throw validationError('Choose an active helper.', [
              { loc: ['body', 'assigneeId'], type: 'invalid_value', msg: 'Choose an active helper' },
            ]);
          }
          const tickets: Ticket[] = input.ticketIds.map((id) => {
            const ticket = db.tickets.find((item) => item.id === id);
            if (!ticket) throw notFound(`Ticket ${id} not found.`);
            if (TERMINAL_STATUSES.has(ticket.status)) {
              throw problem('conflict', 409, `Ticket #${ticket.number} is read-only.`);
            }
            return ticket;
          });
          const changedAt = now();
          for (const ticket of tickets) {
            bumpTicket(ticket, changedAt, {
              assigneeId: target.id,
              status: ticket.status === 'open' ? 'assigned' : ticket.status,
            });
            nextEvent(ticket.id, 'assigned', user.id, `Assigned to ${target.displayName}`);
            notify(target.id, 'ticket_assigned', 'A ticket was assigned to you', `${user.displayName} assigned a ticket to you.`, ticket.id);
            addAudit(user, 'ticket.assigned', 'ticket', ticket.id, `Bulk reassigned to ${target.displayName}`);
          }
          persist();
          const principal = principalFor(user, session);
          return tickets.map((ticket) => decorateTicket(ticket, principal));
        });
      },
    },
    comments: {
      list(ticketId, signal) {
        return request(`GET /v1/tickets/${ticketId}/comments`, signal, () => {
          const { user } = requireAuth();
          const ticket = findVisibleTicket(ticketId, user);
          const staff = isStaff(user);
          return db.comments
            .filter((comment) => comment.ticketId === ticket.id && (staff || !comment.internal))
            .map((comment) => ({ ...comment }))
            .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        });
      },
      add(ticketId, input, signal) {
        return request(`POST /v1/tickets/${ticketId}/comments`, signal, () => {
          const { session, user } = requireAuth();
          const ticket = findVisibleTicket(ticketId, user);
          assertAction(ticket, user, session, input.internal ? 'comment_internal' : 'comment');
          const body = parseInput(commentSchema, input.body, 'Write a comment first.');
          const currentTime = now();
          const comment: Comment = {
            id: asCommentId(`cmt-${String(++db.counters.comment).padStart(4, '0')}`),
            ticketId: ticket.id,
            authorId: user.id,
            body,
            internal: input.internal,
            createdAt: currentTime.toISOString(),
            updatedAt: currentTime.toISOString(),
          };
          db.comments.push(comment);
          nextEvent(
            ticket.id,
            input.internal ? 'internal_note_added' : 'comment_added',
            user.id,
            input.internal ? 'Internal note added' : 'Comment added',
          );
          const requester = findUser(db, ticket.requesterId);
          const assignee = ticket.assigneeId ? findUser(db, ticket.assigneeId) : undefined;
          if (input.internal) {
            if (assignee && assignee.id !== user.id) {
              notify(assignee.id, 'internal_note', 'New internal note', `${user.displayName} added an internal note.`, ticket.id);
            }
          } else if (user.id === ticket.requesterId) {
            if (assignee) {
              notify(assignee.id, 'comment_added', 'New comment from requester', `${user.displayName} replied on a ticket.`, ticket.id);
              sendEmail(assignee.email, 'New comment on your ticket', 'The requester added a comment.', 'comment', `/tickets/${ticket.id}`);
            }
          } else if (requester) {
            notify(requester.id, 'comment_added', 'New comment on your ticket', `${user.displayName} replied.`, ticket.id);
            sendEmail(requester.email, 'New comment on your ticket', `${user.displayName} replied on your ticket.`, 'comment', `/tickets/${ticket.id}`);
          }
          addAudit(user, input.internal ? 'comment.internal_added' : 'comment.added', 'ticket', ticket.id, input.internal ? 'Internal note added' : 'Comment added');
          persist();
          return { ...comment };
        });
      },
    },
    attachments: {
      list(ticketId, signal) {
        return request(`GET /v1/tickets/${ticketId}/attachments`, signal, () => {
          const { user } = requireAuth();
          const ticket = findVisibleTicket(ticketId, user);
          let changed = false;
          const result = db.attachments
            .filter((attachment) => attachment.ticketId === ticket.id)
            .map((attachment) => {
              if (refreshAttachmentScan(attachment)) changed = true;
              return { ...attachment };
            })
            .sort((a, b) => a.uploadedAt.localeCompare(b.uploadedAt));
          if (changed) persist();
          return result;
        });
      },
      upload(ticketId, input, options) {
        return request(`POST /v1/tickets/${ticketId}/attachments`, options?.signal, async () => {
          const { session, user } = requireAuth();
          const ticket = findVisibleTicket(ticketId, user);
          assertAction(ticket, user, session, 'attach');
          const fileError = validateAttachment(input);
          if (fileError) {
            throw validationError(fileError, [
              { loc: ['body', 'file'], type: 'invalid_file', msg: fileError },
            ]);
          }
          options?.onProgress?.(20);
          await abortableDelay(20, options?.signal);
          options?.onProgress?.(70);
          await abortableDelay(20, options?.signal);
          options?.onProgress?.(100);
          const currentTime = now();
          const attachment: Attachment = {
            id: asAttachmentId(`att-${String(++db.counters.attachment).padStart(4, '0')}`),
            ticketId: ticket.id,
            name: input.name,
            size: input.size,
            mimeType: input.type,
            scanStatus: 'pending',
            uploadedBy: user.id,
            uploadedAt: currentTime.toISOString(),
          };
          db.attachments.push(attachment);
          db.attachmentScanReadyAt[attachment.id] = new Date(currentTime.getTime() + 1500).toISOString();
          nextEvent(ticket.id, 'attachment_added', user.id, `Attachment added: ${input.name}`);
          addAudit(user, 'attachment.uploaded', 'ticket', ticket.id, `Attachment uploaded: ${input.name}`);
          persist();
          return { ...attachment };
        });
      },
      getStatus(attachmentId, signal) {
        return request(`GET /v1/attachments/${attachmentId}`, signal, () => {
          const { user } = requireAuth();
          const attachment = db.attachments.find((item) => item.id === attachmentId);
          if (!attachment) {
            throw notFound('Attachment not found.');
          }
          try {
            findVisibleTicket(attachment.ticketId, user);
          } catch {
            throw notFound('Attachment not found.');
          }
          if (refreshAttachmentScan(attachment)) {
            persist();
          }
          return { ...attachment };
        });
      },
    },
    solutions: {
      list(ticketId, signal) {
        return request(`GET /v1/tickets/${ticketId}/solution`, signal, () => {
          const { user } = requireAuth();
          const ticket = findVisibleTicket(ticketId, user);
          return db.solutionVersions
            .filter((version) => version.ticketId === ticket.id)
            .map((version) => ({ ...version, steps: version.steps.map((step) => ({ ...step })) }))
            .sort((a, b) => a.version - b.version);
        });
      },
      publish(ticketId, input, signal) {
        return request(`PUT /v1/tickets/${ticketId}/solution`, signal, () => {
          const { session, user } = requireAuth();
          const ticket = findVisibleTicket(ticketId, user);
          assertAction(ticket, user, session, 'publish_solution');
          checkVersion(ticket, input.expectedVersion);
          const parsed = parseInput(solutionSchema, { steps: input.steps }, 'Check the solution steps.');
          const currentTime = now();
          const existing = db.solutionVersions.filter((version) => version.ticketId === ticket.id);
          const nextVersion = existing.reduce((max, version) => Math.max(max, version.version), 0) + 1;
          const solution: SolutionVersion = {
            id: asSolutionVersionId(`sol-${String(++db.counters.solution).padStart(4, '0')}`),
            ticketId: ticket.id,
            version: nextVersion,
            steps: parsed.steps.map((instruction, index) => ({
              id: `step-${nextVersion}-${index + 1}`,
              order: index + 1,
              instruction,
              completed: false,
            })),
            publishedBy: user.id,
            createdAt: currentTime.toISOString(),
          };
          db.solutionVersions.push(solution);
          bumpTicket(ticket, currentTime, {
            status: 'awaiting_user',
            solutionVersion: nextVersion,
          });
          nextEvent(ticket.id, 'solution_published', user.id, `Solution version ${nextVersion} published`, {
            version: nextVersion,
          });
          const requester = findUser(db, ticket.requesterId);
          if (requester) {
            notify(requester.id, 'solution_published', 'A solution is ready to try', 'Follow the steps and tell us whether it worked.', ticket.id);
            sendEmail(requester.email, 'A solution is ready to try', 'Follow the steps and tell us whether it worked.', 'solution-published', `/tickets/${ticket.id}`);
          }
          addAudit(user, 'solution.published', 'ticket', ticket.id, `Solution version ${nextVersion} published`, {
            version: nextVersion,
          });
          persist();
          return buildDetail(ticket, user, session);
        });
      },
      setStepProgress(ticketId, input, signal) {
        return request(`PUT /v1/tickets/${ticketId}/solution/progress`, signal, () => {
          const { user } = requireAuth();
          const ticket = findVisibleTicket(ticketId, user);
          if (user.id !== ticket.requesterId && ticket.assigneeId !== user.id && !user.roles.includes('admin')) {
            throw forbidden('Only the requester or assignee can update step progress.');
          }
          const version = db.solutionVersions.find(
            (item) => item.ticketId === ticket.id && item.version === input.version,
          );
          if (!version) {
            throw notFound('Solution version not found.');
          }
          const step = version.steps.find((item) => item.id === input.stepId);
          if (!step) {
            throw notFound('Solution step not found.');
          }
          step.completed = input.completed;
          persist();
          return { ...version, steps: version.steps.map((item) => ({ ...item })) };
        });
      },
    },
    appointments: {
      list(query = {}, signal) {
        return request('GET /v1/appointments', signal, () => {
          const { user } = requireAuth();
          const scope = query.scope ?? 'all';
          const visible = db.appointments.filter((appointment) => {
            const ticket = db.tickets.find((item) => item.id === appointment.ticketId);
            return ticket ? canReadTicket(user, ticket) : false;
          });
          const currentTime = now().getTime();
          const filtered = visible.filter((appointment) => {
            const start = appointment.scheduledStart
              ? new Date(appointment.scheduledStart).getTime()
              : null;
            if (scope === 'upcoming') {
              return (
                (appointment.status === 'proposed' || appointment.status === 'escalated' || appointment.status === 'confirmed') &&
                (start === null || start >= currentTime)
              );
            }
            if (scope === 'past') {
              return (
                appointment.status === 'completed' ||
                appointment.status === 'no_show' ||
                appointment.status === 'cancelled' ||
                (start !== null && start < currentTime)
              );
            }
            return true;
          });
          const timeOf = (appointment: Appointment): string =>
            appointment.scheduledStart ??
            appointment.slots.find((slot) => slot.status === 'proposed')?.start ??
            appointment.createdAt;
          return filtered
            .sort((a, b) => timeOf(a).localeCompare(timeOf(b)))
            .map((appointment) => cloneAppointment(appointment));
        });
      },
      propose(ticketId, input, signal) {
        return proposeSlotsForTicket(ticketId, input, signal, false);
      },
      counter(ticketId, input, signal) {
        return proposeSlotsForTicket(ticketId, input, signal, true);
      },
      accept(ticketId, input, signal) {
        return request(`POST /v1/tickets/${ticketId}/appointments/accept`, signal, () => {
          const { session, user } = requireAuth();
          const ticket = findVisibleTicket(ticketId, user);
          assertAction(ticket, user, session, 'accept_slot');
          checkVersion(ticket, input.expectedVersion);
          const appointment = appointmentForTicket(ticket);
          if (!appointment) {
            throw notFound('Appointment not found.');
          }
          const slot = appointment.slots.find(
            (item) => item.id === input.slotId && item.status === 'proposed',
          );
          if (!slot) {
            throw validationError('Choose one of the proposed slots.', [
              { loc: ['body', 'slotId'], type: 'invalid_value', msg: 'Choose a proposed slot' },
            ]);
          }
          if (new Date(slot.start).getTime() <= now().getTime()) {
            throw validationError('Choose a slot in the future.', [
              { loc: ['body', 'slotId'], type: 'past_time', msg: 'Choose a future slot' },
            ]);
          }
          const newStart = new Date(slot.start).getTime();
          const newEnd = new Date(slot.end).getTime();
          const conflict = db.appointments.find((other) => {
            if (
              other.id === appointment.id ||
              other.status !== 'confirmed' ||
              other.scheduledStart === null ||
              other.scheduledEnd === null
            ) {
              return false;
            }
            const otherTicket = db.tickets.find((item) => item.id === other.ticketId);
            if (!otherTicket || otherTicket.assigneeId !== ticket.assigneeId) {
              return false;
            }
            return compareSlotOverlap(
              newStart,
              newEnd,
              new Date(other.scheduledStart).getTime(),
              new Date(other.scheduledEnd).getTime(),
            );
          });
          if (conflict) {
            throw slotUnavailable();
          }
          const currentTime = now();
          appointment.slots = appointment.slots.map((item) => {
            if (item.id === slot.id) return { ...item, status: 'accepted' as const };
            if (item.status === 'proposed') return { ...item, status: 'declined' as const };
            return item;
          });
          appointment.selectedSlotId = slot.id;
          appointment.scheduledStart = slot.start;
          appointment.scheduledEnd = slot.end;
          appointment.status = 'confirmed';
          appointment.updatedAt = currentTime.toISOString();
          bumpTicket(ticket, currentTime, { status: 'scheduled' });
          nextEvent(ticket.id, 'appointment_accepted', user.id, 'Visit time accepted', {
            slotId: slot.id,
          });
          const assignee = ticket.assigneeId ? findUser(db, ticket.assigneeId) : undefined;
          if (assignee) {
            notify(assignee.id, 'appointment_confirmed', 'Visit confirmed', 'The requester accepted a visit slot.', ticket.id);
            sendEmail(assignee.email, 'Visit confirmed', 'The requester accepted a visit time.', 'appointment-confirmed', `/tickets/${ticket.id}`);
          }
          const requester = findUser(db, ticket.requesterId);
          if (requester) {
            sendEmail(requester.email, 'Visit confirmed', 'Your on-site visit is confirmed.', 'appointment-confirmed', '/appointments');
          }
          addAudit(user, 'appointment.accepted', 'appointment', appointment.id, 'Visit time accepted');
          persist();
          return cloneAppointment(appointment);
        });
      },
      recordOutcome(ticketId, input, signal) {
        return request(`POST /v1/tickets/${ticketId}/appointments/outcome`, signal, () => {
          const { session, user } = requireAuth();
          const ticket = findVisibleTicket(ticketId, user);
          assertAction(ticket, user, session, 'record_outcome');
          checkVersion(ticket, input.expectedVersion);
          const parsed = parseInput(
            outcomeSchema,
            { outcome: input.outcome, ...(input.note !== undefined ? { note: input.note } : {}) },
            'Check the visit outcome.',
          );
          const appointment = appointmentForTicket(ticket);
          if (!appointment) {
            throw notFound('Appointment not found.');
          }
          const currentTime = now();
          appointment.status = parsed.outcome === 'completed' ? 'completed' : 'no_show';
          appointment.outcomeNote =
            parsed.note && parsed.note.trim()
              ? parsed.note.trim()
              : parsed.outcome === 'completed'
                ? 'Visit completed.'
                : 'Requester was not available.';
          appointment.updatedAt = currentTime.toISOString();
          nextEvent(
            ticket.id,
            'outcome_recorded',
            user.id,
            parsed.outcome === 'completed' ? 'Visit completed' : 'Requester was not available; reschedule needed',
            { outcome: parsed.outcome },
          );
          if (parsed.outcome === 'completed') {
            bumpTicket(ticket, currentTime, {
              status: 'resolved',
              resolvedAt: currentTime.toISOString(),
              closedAt: null,
            });
            nextEvent(ticket.id, 'resolved', user.id, 'Ticket resolved after the visit');
            const requester = findUser(db, ticket.requesterId);
            if (requester) {
              notify(requester.id, 'ticket_resolved', 'Your visit is complete', 'The visit was completed and the ticket is resolved.', ticket.id);
              sendEmail(requester.email, 'Your visit is complete', 'The visit was marked complete and the ticket resolved.', 'status-update', `/tickets/${ticket.id}`);
            }
          } else {
            bumpTicket(ticket, currentTime, { status: 'scheduling' });
            const requester = findUser(db, ticket.requesterId);
            if (requester) {
              notify(requester.id, 'appointment_missed', 'We missed you', 'The visit was marked as a no-show. New times can be proposed.', ticket.id);
              sendEmail(requester.email, 'We missed you for your visit', 'New visit times will be proposed.', 'appointment-proposed', `/tickets/${ticket.id}`);
            }
            if (ticket.assigneeId) {
              notify(ticket.assigneeId, 'appointment_no_show', 'Visit marked no-show', 'Propose new slots for the requester.', ticket.id);
            }
          }
          addAudit(user, 'appointment.outcome_recorded', 'appointment', appointment.id, `Visit outcome: ${parsed.outcome}`, {
            outcome: parsed.outcome,
          });
          persist();
          return cloneAppointment(appointment);
        });
      },
      cancel(appointmentId, input, signal) {
        return request(`POST /v1/appointments/${appointmentId}/cancel`, signal, () => {
          const { user } = requireAuth();
          const appointment = db.appointments.find((item) => item.id === appointmentId);
          if (!appointment) {
            throw notFound('Appointment not found.');
          }
          const ticket = db.tickets.find((item) => item.id === appointment.ticketId);
          if (!ticket || !canReadTicket(user, ticket)) {
            throw notFound('Appointment not found.');
          }
          const isAdminCancel = user.roles.includes('admin') && hasPermission(user, 'appointment:cancel:any');
          const isAssigneeCancel =
            ticket.assigneeId === user.id && hasPermission(user, 'appointment:cancel:assigned');
          if (!isAdminCancel && !isAssigneeCancel) {
            throw forbidden('You do not have permission to cancel this appointment.');
          }
          if (
            appointment.status === 'completed' ||
            appointment.status === 'cancelled' ||
            appointment.status === 'no_show'
          ) {
            throw problem('conflict', 409, 'This appointment is already closed.');
          }
          const currentTime = now();
          appointment.status = 'cancelled';
          appointment.outcomeNote = input?.reason?.trim() ? input.reason.trim() : 'Appointment cancelled.';
          appointment.updatedAt = currentTime.toISOString();
          if (ticket.status === 'scheduled') {
            bumpTicket(ticket, currentTime, { status: 'scheduling' });
          }
          nextEvent(ticket.id, 'appointment_cancelled', user.id, 'Appointment cancelled');
          const requester = findUser(db, ticket.requesterId);
          if (requester) {
            notify(requester.id, 'appointment_cancelled', 'Visit cancelled', 'The visit was cancelled. New times can be proposed.', ticket.id);
            sendEmail(requester.email, 'Visit cancelled', 'The visit was cancelled.', 'status-update', `/tickets/${ticket.id}`);
          }
          addAudit(user, 'appointment.cancelled', 'appointment', appointment.id, 'Appointment cancelled');
          persist();
          return cloneAppointment(appointment);
        });
      },
    },
    categories: {
      list(signal) {
        return request('GET /v1/categories', signal, () => {
          requirePermission('category:read');
          const nodes: CategoryNode[] = db.categories.map((category) => ({
            ...category,
            children: [],
          }));
          const byId = new Map(nodes.map((node) => [node.id as string, node]));
          const roots: CategoryNode[] = [];
          for (const node of nodes) {
            const parent = node.parentId ? byId.get(node.parentId) : undefined;
            if (parent) {
              parent.children.push(node);
            } else {
              roots.push(node);
            }
          }
          const sortNodes = (items: CategoryNode[]): void => {
            items.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
            items.forEach((item) => sortNodes(item.children));
          };
          sortNodes(roots);
          return { items: roots };
        });
      },
      create(input, signal) {
        return request('POST /v1/categories', signal, () => {
          const { user } = requirePermission('category:manage');
          const parsed = parseInput(categoryFormSchema, input, 'Check the category details.');
          if (parsed.parentId !== null) {
            const parent = db.categories.find((item) => item.id === parsed.parentId);
            if (!parent) {
              throw validationError('Choose a valid parent category.', [
                { loc: ['body', 'parentId'], type: 'invalid_value', msg: 'Choose a valid parent' },
              ]);
            }
          }
          const siblings = db.categories.filter((item) => item.parentId === parsed.parentId);
          const order = siblings.reduce((max, item) => Math.max(max, item.order), -1) + 1;
          const category: Category = {
            id: asCategoryId(`cat-${++db.counters.category}`),
            name: parsed.name,
            parentId: parsed.parentId === null ? null : asCategoryId(parsed.parentId),
            active: true,
            order,
          };
          db.categories.push(category);
          addAudit(user, 'category.created', 'category', category.id, `Category created: ${category.name}`);
          persist();
          return { ...category };
        });
      },
      update(categoryId, input, signal) {
        return request(`PATCH /v1/categories/${categoryId}`, signal, () => {
          const { user } = requirePermission('category:manage');
          const category = db.categories.find((item) => item.id === categoryId);
          if (!category) {
            throw notFound('Category not found.');
          }
          if (input.name !== undefined) {
            const name = input.name.trim();
            if (!name || name.length > 80) {
              throw validationError('Category names must be 1 to 80 characters.', [
                { loc: ['body', 'name'], type: 'invalid_value', msg: 'Enter a name up to 80 characters' },
              ]);
            }
            category.name = name;
          }
          if (input.parentId !== undefined) {
            if (input.parentId !== null) {
              if (input.parentId === categoryId) {
                throw validationError('A category cannot be its own parent.');
              }
              const parent = db.categories.find((item) => item.id === input.parentId);
              if (!parent) {
                throw validationError('Choose a valid parent category.');
              }
              let cursor: Category | undefined = parent;
              while (cursor) {
                if (cursor.id === categoryId) {
                  throw validationError('A category cannot be moved under its own child.');
                }
                cursor = cursor.parentId ? db.categories.find((item) => item.id === cursor?.parentId) : undefined;
              }
            }
            category.parentId = input.parentId === null ? null : asCategoryId(input.parentId);
          }
          if (input.active !== undefined) {
            category.active = input.active;
          }
          if (input.order !== undefined && Number.isFinite(input.order)) {
            category.order = Math.trunc(input.order);
          }
          addAudit(user, 'category.updated', 'category', category.id, `Category updated: ${category.name}`);
          persist();
          return { ...category };
        });
      },
    },
    metrics: {
      getDashboard(query = {}, signal) {
        return request('GET /v1/admin/metrics/dashboard', signal, () => {
          requirePermission('metrics:read');
          const days = query.days ?? 30;
          if (days !== 30 && days !== 90) {
            throw validationError('Choose a 30 or 90 day range.');
          }
          return computeDashboardMetrics(db, now(), days);
        });
      },
    },
    admin: {
      listUsers(query = {}, signal) {
        return request('GET /v1/admin/users', signal, () => {
          requirePermission('user:read');
          const needle = (query.q ?? '').trim().toLowerCase();
          const filtered = db.users.filter(
            (user) =>
              !needle ||
              user.displayName.toLowerCase().includes(needle) ||
              user.email.toLowerCase().includes(needle),
          );
          const page = paginate(
            filtered,
            'users',
            (user) => [user.updatedAt, user.id],
            query.cursor,
            query.limit,
          );
          return { items: page.items.map(publicUser), nextCursor: page.nextCursor };
        });
      },
      updateUser(userId, input, signal) {
        return request(`PATCH /v1/admin/users/${userId}`, signal, () => {
          const { session, user } = requireAuth();
          if (input.roles === undefined && input.active === undefined) {
            throw validationError('Nothing to update.');
          }
          if (input.roles !== undefined) {
            if (!hasPermission(user, 'role:assign')) {
              throw forbidden('You do not have permission to assign roles.');
            }
          }
          if (input.active !== undefined && !hasPermission(user, 'user:manage')) {
            throw forbidden('You do not have permission to manage users.');
          }
          requireStepUp(session);
          const target = findUser(db, userId);
          if (!target) {
            throw notFound('User not found.');
          }
          if (input.active === false && target.id === user.id) {
            throw validationError('You cannot deactivate your own account.');
          }
          if (input.roles !== undefined) {
            const parsed = parseInput(roleAssignmentSchema, { roles: input.roles }, 'Choose at least one role.');
            const nextRoles: Role[] = Array.from(new Set(parsed.roles));
            const admins = db.users.filter(
              (item) => item.active && item.roles.includes('admin'),
            );
            const removesLastAdmin =
              target.roles.includes('admin') &&
              !nextRoles.includes('admin') &&
              admins.length <= 1;
            if (removesLastAdmin) {
              throw validationError('At least one active admin is required.');
            }
            target.roles = nextRoles;
          }
          if (input.active !== undefined) {
            target.active = input.active;
            if (!input.active) {
              db.sessions = db.sessions.filter((session) => session.userId !== target.id);
            }
          }
          target.updatedAt = nowIso();
          addAudit(
            user,
            'user.updated',
            'user',
            target.id,
            `User updated: ${target.displayName}`,
            {
              ...(input.roles !== undefined ? { roles: input.roles.join(',') } : {}),
              ...(input.active !== undefined ? { active: input.active } : {}),
            },
          );
          persist();
          return publicUser(target);
        });
      },
      listAudit(query = {}, signal) {
        return request('GET /v1/admin/audit', signal, () => {
          const { session } = requirePermission('audit:read');
          requireStepUp(session);
          const needle = (query.q ?? '').trim().toLowerCase();
          const filtered = db.audit.filter((entry) => {
            if (query.actorId && entry.actorId !== query.actorId) return false;
            if (query.resourceType && entry.resourceType !== query.resourceType) return false;
            if (query.from && entry.at < query.from) return false;
            if (query.to && entry.at > query.to) return false;
            if (
              needle &&
              !entry.summary.toLowerCase().includes(needle) &&
              !entry.action.toLowerCase().includes(needle) &&
              !entry.actorName.toLowerCase().includes(needle) &&
              !entry.resourceId.toLowerCase().includes(needle)
            ) {
              return false;
            }
            return true;
          });
          const page = paginate(
            filtered,
            'audit',
            (entry) => [entry.at, entry.id],
            query.cursor,
            query.limit,
          );
          return { items: page.items.map((entry) => ({ ...entry })), nextCursor: page.nextCursor };
        });
      },
      verifyAudit(signal): Promise<AuditVerificationResult> {
        return request('POST /v1/admin/audit/verify', signal, () => {
          const { session } = requirePermission('audit:read');
          requireStepUp(session);
          let previousHash = 'genesis';
          let brokenAt: string | undefined;
          let checked = 0;
          for (let index = 0; index < db.audit.length; index += 1) {
            const entry = db.audit[index];
            if (!entry) continue;
            const expected = computeAuditHash(previousHash, entry);
            const storedHash = db.auditHashes[index];
            checked += 1;
            if (storedHash !== expected) {
              brokenAt = entry.id;
              break;
            }
            previousHash = expected;
          }
          const valid = brokenAt === undefined;
          return {
            valid,
            checkedEntries: checked,
            verifiedAt: nowIso(),
            ...(brokenAt ? { brokenAt } : {}),
            message: valid
              ? `All ${checked} audit entries verified. The chain is intact.`
              : `Audit chain verification failed at entry ${brokenAt}.`,
          };
        });
      },
    },
    notifications: {
      list(query = {}, signal) {
        return request('GET /v1/notifications', signal, () => {
          const { user } = requireAuth();
          const filtered = db.notifications.filter(
            (notification) =>
              notification.userId === user.id && (!query.unreadOnly || !notification.read),
          );
          const page = paginate(
            filtered,
            'notifications',
            (notification) => [notification.createdAt, notification.id],
            query.cursor,
            query.limit,
          );
          return {
            items: page.items.map((notification) => ({ ...notification })),
            nextCursor: page.nextCursor,
          };
        });
      },
      markRead(notificationId, signal) {
        return request(`PUT /v1/notifications/${notificationId}/read`, signal, () => {
          const { user } = requireAuth();
          const notification = db.notifications.find(
            (item) => item.id === notificationId && item.userId === user.id,
          );
          if (!notification) {
            throw notFound('Notification not found.');
          }
          notification.read = true;
          persist();
          return { ...notification };
        });
      },
      markAllRead(signal) {
        return request('PUT /v1/notifications/read-all', signal, () => {
          const { user } = requireAuth();
          for (const notification of db.notifications) {
            if (notification.userId === user.id) {
              notification.read = true;
            }
          }
          persist();
        });
      },
      getPreferences(signal) {
        return request('GET /v1/notifications/preferences', signal, () => {
          const { user } = requireAuth();
          return (
            db.notificationPrefs[user.id] ?? {
              emailUpdates: true,
              inAppUpdates: true,
              appointmentReminders: true,
            }
          );
        });
      },
      updatePreferences(input, signal) {
        return request('PUT /v1/notifications/preferences', signal, () => {
          const { user } = requireAuth();
          const prefs: NotificationPreferences = {
            emailUpdates: Boolean(input.emailUpdates),
            inAppUpdates: Boolean(input.inAppUpdates),
            appointmentReminders: Boolean(input.appointmentReminders),
          };
          db.notificationPrefs[user.id] = prefs;
          persist();
          return prefs;
        });
      },
    },
    onSessionChange(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    demo,
  };
}

function requesterUserExists(userId: UserId): boolean {
  return typeof userId === 'string';
}
