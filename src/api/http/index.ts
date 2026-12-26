import { ApiError } from '../errors';
import type { HelpdeskApi } from '../ports';
import { createTransport, type TransportResponse } from './client';
import {
  mapAppointment,
  mapAppointmentList,
  mapAttachment,
  mapAttachmentInit,
  mapAttachmentList,
  mapAuditPage,
  mapAuditVerification,
  mapAuthSessionResult,
  mapCategory,
  mapCategoryTree,
  mapComment,
  mapCommentList,
  mapDashboard,
  mapLoginResult,
  mapMeToPrincipal,
  mapMeToUser,
  mapMfaEnrollment,
  mapNotification,
  mapNotificationPage,
  mapNotificationPreferences,
  mapNotificationPreferencesToWire,
  mapRegisterResult,
  mapSessionList,
  mapSolutionVersion,
  mapSolutionVersionList,
  mapStepUpPrincipal,
  mapTicket,
  mapTicketArray,
  mapTicketDetail,
  mapTicketEventList,
  mapTicketPage,
  mapUser,
  mapUserPage,
} from './mappers';
import { createSessionController } from './session';

export interface HttpApiOptions {
  baseUrl: string;
  timeoutMs: number;
  fetchImpl?: typeof fetch | undefined;
  now?: (() => number) | undefined;
  random?: (() => number) | undefined;
  sleep?: ((ms: number) => Promise<void>) | undefined;
  proactiveLeadMs?: number | undefined;
  proactiveJitterMs?: number | undefined;
  focusWindowMs?: number | undefined;
  uploadPollIntervalMs?: number | undefined;
  uploadPollAttempts?: number | undefined;
}

interface ApiRequestOptions {
  method?: string | undefined;
  body?: unknown;
  signal?: AbortSignal | undefined;
  headers?: Record<string, string> | undefined;
  auth?: boolean | undefined;
}

type QueryValue = string | number | boolean | null | undefined;

function withQuery(path: string, params: Record<string, QueryValue>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') {
      continue;
    }
    search.set(key, String(value));
  }
  const query = search.toString();
  return query.length > 0 ? `${path}?${query}` : path;
}

function idPath(value: string): string {
  return encodeURIComponent(value);
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export function createHttpApi(options: HttpApiOptions): HelpdeskApi {
  const transport = createTransport({
    baseUrl: options.baseUrl,
    timeoutMs: options.timeoutMs,
    fetchImpl: options.fetchImpl,
  });
  const sleepFn = options.sleep ?? defaultSleep;
  const session = createSessionController({
    transport,
    now: options.now ?? (() => Date.now()),
    random: options.random ?? Math.random,
    sleep: sleepFn,
    ...(options.proactiveLeadMs !== undefined ? { proactiveLeadMs: options.proactiveLeadMs } : {}),
    ...(options.proactiveJitterMs !== undefined
      ? { proactiveJitterMs: options.proactiveJitterMs }
      : {}),
    ...(options.focusWindowMs !== undefined ? { focusWindowMs: options.focusWindowMs } : {}),
  });
  const pollIntervalMs = options.uploadPollIntervalMs ?? 250;
  const pollAttempts = options.uploadPollAttempts ?? 3;

  async function apiRequest(
    path: string,
    requestOptions: ApiRequestOptions = {},
  ): Promise<TransportResponse> {
    const { method = 'GET', body, signal, headers, auth = true } = requestOptions;
    const perform = (): Promise<TransportResponse> =>
      transport.requestEnvelope(path, {
        method,
        ...(body !== undefined ? { body } : {}),
        signal,
        headers,
        accessToken: auth ? session.getAccessToken() : null,
      });

    try {
      return await perform();
    } catch (error) {
      if (
        error instanceof ApiError &&
        error.kind === 'http' &&
        error.status === 401 &&
        auth &&
        !path.startsWith('/v1/auth/')
      ) {
        const refreshed = await session.refreshOnce();
        if (refreshed) {
          return perform();
        }
      }
      throw error;
    }
  }

  return {
    auth: {
      async register(input, signal) {
        const response = await apiRequest('/v1/auth/register', {
          method: 'POST',
          auth: false,
          signal,
          body: {
            display_name: input.displayName,
            email: input.email,
            password: input.password,
            department: input.department,
          },
        });
        return mapRegisterResult(response.value, response.requestId);
      },
      async verifyEmail(input, signal) {
        await apiRequest('/v1/auth/verify-email', {
          method: 'POST',
          auth: false,
          signal,
          body: { token: input.token },
        });
      },
      async resendVerification(email, signal) {
        await apiRequest('/v1/auth/resend-verification', {
          method: 'POST',
          auth: false,
          signal,
          body: { email },
        });
      },
      async login(input, signal) {
        const response = await apiRequest('/v1/auth/login', {
          method: 'POST',
          auth: false,
          signal,
          body: { email: input.email, password: input.password },
        });
        const mapped = mapLoginResult(response.value, response.requestId);
        if (mapped.tokens) {
          session.setSession(mapped.tokens);
        }
        return mapped.result;
      },
      async mfaVerify(input, signal) {
        const response = await apiRequest('/v1/auth/mfa/verify', {
          method: 'POST',
          auth: false,
          signal,
          body: { challenge_token: input.challengeToken, code: input.code },
        });
        const mapped = mapAuthSessionResult(response.value, response.requestId);
        session.setSession(mapped.tokens);
        return mapped.result;
      },
      async mfaEnrollStart(challengeToken, signal) {
        const response = await apiRequest('/v1/auth/mfa/enroll/start', {
          method: 'POST',
          auth: false,
          signal,
          body: { challenge_token: challengeToken },
        });
        return mapMfaEnrollment(response.value, response.requestId);
      },
      async mfaEnrollConfirm(input, signal) {
        const response = await apiRequest('/v1/auth/mfa/enroll/confirm', {
          method: 'POST',
          auth: false,
          signal,
          body: { challenge_token: input.challengeToken, code: input.code },
        });
        const mapped = mapAuthSessionResult(response.value, response.requestId);
        session.setSession(mapped.tokens);
        return mapped.result;
      },
      async forgotPassword(email, signal) {
        await apiRequest('/v1/auth/password/forgot', {
          method: 'POST',
          auth: false,
          signal,
          body: { email },
        });
      },
      async resetPassword(input, signal) {
        await apiRequest('/v1/auth/password/reset', {
          method: 'POST',
          auth: false,
          signal,
          body: { token: input.token, password: input.password },
        });
      },
      async changePassword(input, signal) {
        await apiRequest('/v1/auth/password/change', {
          method: 'POST',
          signal,
          body: { current_password: input.currentPassword, new_password: input.newPassword },
        });
      },
      async logout(signal) {
        try {
          await apiRequest('/v1/auth/logout', { method: 'POST', signal });
        } finally {
          session.endSession('user_action', true);
        }
      },
      async logoutAll(signal) {
        try {
          await apiRequest('/v1/auth/logout-all', { method: 'POST', signal });
        } finally {
          session.endSession('user_action', true);
        }
      },
      async stepUp(code, signal) {
        const response = await apiRequest('/v1/auth/step-up', {
          method: 'POST',
          signal,
          body: { code },
        });
        return mapStepUpPrincipal(response.value, response.requestId);
      },
      async getMe(signal) {
        const response = await apiRequest('/v1/users/me', { signal });
        return mapMeToPrincipal(response.value, response.requestId);
      },
      async listSessions(signal) {
        const response = await apiRequest('/v1/auth/sessions', { signal });
        return mapSessionList(response.value, response.requestId);
      },
      async revokeSession(sessionId, signal) {
        await apiRequest(`/v1/auth/sessions/${idPath(sessionId)}`, {
          method: 'DELETE',
          signal,
        });
      },
    },
    account: {
      async getProfile(signal) {
        const response = await apiRequest('/v1/users/me', { signal });
        return mapMeToUser(response.value, response.requestId);
      },
      async updateProfile(input, signal) {
        const response = await apiRequest('/v1/users/me', {
          method: 'PATCH',
          signal,
          body: {
            display_name: input.displayName,
            department: input.department,
            timezone: input.timezone,
          },
        });
        return mapMeToPrincipal(response.value, response.requestId);
      },
    },
    tickets: {
      async list(query = {}, signal) {
        const path = withQuery('/v1/tickets', {
          scope: query.scope,
          status: query.status,
          q: query.q,
          priority: query.priority,
          category_id: query.categoryId,
          cursor: query.cursor,
          limit: query.limit,
          sort: query.sort,
        });
        const response = await apiRequest(path, { signal });
        return mapTicketPage(response.value, response.requestId);
      },
      async get(ticketId, signal) {
        const response = await apiRequest(`/v1/tickets/${idPath(ticketId)}`, { signal });
        return mapTicketDetail(response.value, response.requestId);
      },
      async getEvents(ticketId, signal) {
        const response = await apiRequest(`/v1/tickets/${idPath(ticketId)}/events`, { signal });
        return mapTicketEventList(response.value, response.requestId);
      },
      async create(input, createOptions) {
        const response = await apiRequest('/v1/tickets', {
          method: 'POST',
          signal: createOptions.signal,
          headers: { 'Idempotency-Key': createOptions.idempotencyKey },
          body: {
            title: input.title,
            description: input.description,
            priority: input.priority,
            category_id: input.categoryId,
          },
        });
        return mapTicket(response.value, response.requestId);
      },
      async createFollowUp(ticketId, input, createOptions) {
        const response = await apiRequest(`/v1/tickets/${idPath(ticketId)}/follow-up`, {
          method: 'POST',
          signal: createOptions.signal,
          headers: { 'Idempotency-Key': createOptions.idempotencyKey },
          body: {
            title: input.title,
            description: input.description,
            priority: input.priority,
            category_id: input.categoryId,
          },
        });
        return mapTicket(response.value, response.requestId);
      },
      async claim(ticketId, expectedVersion, signal) {
        const response = await apiRequest(`/v1/tickets/${idPath(ticketId)}/claim`, {
          method: 'POST',
          signal,
          body: { expected_version: expectedVersion },
        });
        return mapTicket(response.value, response.requestId);
      },
      async assign(ticketId, input, signal) {
        const response = await apiRequest(`/v1/tickets/${idPath(ticketId)}/assign`, {
          method: 'POST',
          signal,
          body: { assignee_id: input.assigneeId, expected_version: input.expectedVersion },
        });
        return mapTicket(response.value, response.requestId);
      },
      async start(ticketId, expectedVersion, signal) {
        const response = await apiRequest(`/v1/tickets/${idPath(ticketId)}/start`, {
          method: 'POST',
          signal,
          body: { expected_version: expectedVersion },
        });
        return mapTicket(response.value, response.requestId);
      },
      async classify(ticketId, input, signal) {
        const response = await apiRequest(`/v1/tickets/${idPath(ticketId)}/classify`, {
          method: 'POST',
          signal,
          body: {
            complexity: input.complexity,
            category_id: input.categoryId,
            expected_version: input.expectedVersion,
          },
        });
        return mapTicket(response.value, response.requestId);
      },
      async resolve(ticketId, expectedVersion, signal) {
        const response = await apiRequest(`/v1/tickets/${idPath(ticketId)}/resolve`, {
          method: 'POST',
          signal,
          body: { expected_version: expectedVersion },
        });
        return mapTicket(response.value, response.requestId);
      },
      async confirmResolved(ticketId, expectedVersion, signal) {
        const response = await apiRequest(`/v1/tickets/${idPath(ticketId)}/confirm`, {
          method: 'POST',
          signal,
          body: { expected_version: expectedVersion },
        });
        return mapTicket(response.value, response.requestId);
      },
      async reportStillBroken(ticketId, expectedVersion, signal) {
        const response = await apiRequest(`/v1/tickets/${idPath(ticketId)}/still-broken`, {
          method: 'POST',
          signal,
          body: { expected_version: expectedVersion },
        });
        return mapTicket(response.value, response.requestId);
      },
      async reopen(ticketId, expectedVersion, signal) {
        const response = await apiRequest(`/v1/tickets/${idPath(ticketId)}/reopen`, {
          method: 'POST',
          signal,
          body: { expected_version: expectedVersion },
        });
        return mapTicket(response.value, response.requestId);
      },
      async cancel(ticketId, input, signal) {
        const response = await apiRequest(`/v1/tickets/${idPath(ticketId)}/cancel`, {
          method: 'POST',
          signal,
          body: { reason: input.reason, expected_version: input.expectedVersion },
        });
        return mapTicket(response.value, response.requestId);
      },
      async link(ticketId, input, signal) {
        const response = await apiRequest(`/v1/tickets/${idPath(ticketId)}/link`, {
          method: 'POST',
          signal,
          body: {
            parent_ticket_id: input.parentTicketId,
            expected_version: input.expectedVersion,
          },
        });
        return mapTicket(response.value, response.requestId);
      },
      async bulkReassign(input, signal) {
        const response = await apiRequest('/v1/tickets/bulk-reassign', {
          method: 'POST',
          signal,
          body: { ticket_ids: input.ticketIds, assignee_id: input.assigneeId },
        });
        return mapTicketArray(response.value, response.requestId);
      },
    },
    comments: {
      async list(ticketId, signal) {
        const response = await apiRequest(`/v1/tickets/${idPath(ticketId)}/comments`, { signal });
        return mapCommentList(response.value, response.requestId);
      },
      async add(ticketId, input, signal) {
        const response = await apiRequest(`/v1/tickets/${idPath(ticketId)}/comments`, {
          method: 'POST',
          signal,
          body: { body: input.body, internal: input.internal },
        });
        return mapComment(response.value, response.requestId);
      },
    },
    attachments: {
      async list(ticketId, signal) {
        const response = await apiRequest(`/v1/tickets/${idPath(ticketId)}/attachments`, {
          signal,
        });
        return mapAttachmentList(response.value, response.requestId);
      },
      async upload(ticketId, input, uploadOptions = {}) {
        const signal = uploadOptions.signal;
        uploadOptions.onProgress?.(20);
        const initResponse = await apiRequest(`/v1/tickets/${idPath(ticketId)}/attachments`, {
          method: 'POST',
          signal,
          body: { name: input.name, size: input.size, mime_type: input.type },
        });
        const init = mapAttachmentInit(initResponse.value, initResponse.requestId);
        await transport.requestEnvelope(init.uploadUrl, {
          method: init.uploadMethod,
          signal,
          headers: { 'Content-Type': input.type || 'application/octet-stream' },
          expectJson: false,
        });
        uploadOptions.onProgress?.(70);
        let attachment = init.attachment;
        let attempts = 0;
        while (attachment.scanStatus === 'pending' && attempts < pollAttempts) {
          if (attempts > 0) {
            await sleepFn(pollIntervalMs);
          }
          const statusResponse = await apiRequest(
            `/v1/attachments/${idPath(attachment.id)}`,
            { signal },
          );
          attachment = mapAttachment(statusResponse.value, statusResponse.requestId);
          attempts += 1;
        }
        uploadOptions.onProgress?.(100);
        return attachment;
      },
      async getStatus(attachmentId, signal) {
        const response = await apiRequest(`/v1/attachments/${idPath(attachmentId)}`, { signal });
        return mapAttachment(response.value, response.requestId);
      },
    },
    solutions: {
      async list(ticketId, signal) {
        const response = await apiRequest(`/v1/tickets/${idPath(ticketId)}/solution`, { signal });
        return mapSolutionVersionList(response.value, response.requestId);
      },
      async publish(ticketId, input, signal) {
        const response = await apiRequest(`/v1/tickets/${idPath(ticketId)}/solution`, {
          method: 'PUT',
          signal,
          body: { steps: input.steps, expected_version: input.expectedVersion },
        });
        return mapTicketDetail(response.value, response.requestId);
      },
      async setStepProgress(ticketId, input, signal) {
        const response = await apiRequest(
          `/v1/tickets/${idPath(ticketId)}/solution/progress`,
          {
            method: 'PUT',
            signal,
            body: {
              version: input.version,
              step_id: input.stepId,
              completed: input.completed,
            },
          },
        );
        return mapSolutionVersion(response.value, response.requestId);
      },
    },
    appointments: {
      async list(query = {}, signal) {
        const path = withQuery('/v1/appointments', { scope: query.scope });
        const response = await apiRequest(path, { signal });
        return mapAppointmentList(response.value, response.requestId);
      },
      async propose(ticketId, input, signal) {
        const response = await apiRequest(`/v1/tickets/${idPath(ticketId)}/appointments`, {
          method: 'POST',
          signal,
          body: {
            slots: input.slots.map((slot) => ({ start: slot.start, end: slot.end })),
            expected_version: input.expectedVersion,
          },
        });
        return mapAppointment(response.value, response.requestId);
      },
      async counter(ticketId, input, signal) {
        const response = await apiRequest('/v1/appointments/counter', {
          method: 'POST',
          signal,
          body: {
            ticket_id: ticketId,
            slots: input.slots.map((slot) => ({ start: slot.start, end: slot.end })),
            expected_version: input.expectedVersion,
          },
        });
        return mapAppointment(response.value, response.requestId);
      },
      async accept(ticketId, input, signal) {
        const response = await apiRequest(
          `/v1/tickets/${idPath(ticketId)}/appointments/accept`,
          {
            method: 'POST',
            signal,
            body: { slot_id: input.slotId, expected_version: input.expectedVersion },
          },
        );
        return mapAppointment(response.value, response.requestId);
      },
      async recordOutcome(ticketId, input, signal) {
        const response = await apiRequest(
          `/v1/tickets/${idPath(ticketId)}/appointments/outcome`,
          {
            method: 'POST',
            signal,
            body: {
              outcome: input.outcome,
              ...(input.note !== undefined ? { note: input.note } : {}),
              expected_version: input.expectedVersion,
            },
          },
        );
        return mapAppointment(response.value, response.requestId);
      },
      async cancel(appointmentId, input, signal) {
        const response = await apiRequest(
          `/v1/appointments/${idPath(appointmentId)}/cancel`,
          {
            method: 'POST',
            signal,
            body: input?.reason !== undefined ? { reason: input.reason } : {},
          },
        );
        return mapAppointment(response.value, response.requestId);
      },
    },
    categories: {
      async list(signal) {
        const response = await apiRequest('/v1/categories', { signal });
        return mapCategoryTree(response.value, response.requestId);
      },
      async create(input, signal) {
        const response = await apiRequest('/v1/categories', {
          method: 'POST',
          signal,
          body: { name: input.name, parent_id: input.parentId },
        });
        return mapCategory(response.value, response.requestId);
      },
      async update(categoryId, input, signal) {
        const body: Record<string, unknown> = {};
        if (input.name !== undefined) body.name = input.name;
        if (input.parentId !== undefined) body.parent_id = input.parentId;
        if (input.active !== undefined) body.active = input.active;
        if (input.order !== undefined) body.order = input.order;
        if (input.expectedVersion !== undefined) body.expected_version = input.expectedVersion;
        const response = await apiRequest(`/v1/categories/${idPath(categoryId)}`, {
          method: 'PATCH',
          signal,
          body,
        });
        return mapCategory(response.value, response.requestId);
      },
    },
    metrics: {
      async getDashboard(query = {}, signal) {
        const path = withQuery('/v1/admin/metrics/dashboard', { days: query.days });
        const response = await apiRequest(path, { signal });
        return mapDashboard(response.value, response.requestId);
      },
    },
    admin: {
      async listUsers(query = {}, signal) {
        const path = withQuery('/v1/admin/users', {
          q: query.q,
          cursor: query.cursor,
          limit: query.limit,
        });
        const response = await apiRequest(path, { signal });
        return mapUserPage(response.value, response.requestId);
      },
      async updateUser(userId, input, signal) {
        const body: Record<string, unknown> = {};
        if (input.roles !== undefined) body.roles = input.roles;
        if (input.active !== undefined) body.active = input.active;
        const response = await apiRequest(`/v1/admin/users/${idPath(userId)}`, {
          method: 'PATCH',
          signal,
          body,
        });
        return mapUser(response.value, response.requestId);
      },
      async listAudit(query = {}, signal) {
        const path = withQuery('/v1/admin/audit', {
          q: query.q,
          actor_id: query.actorId,
          resource_type: query.resourceType,
          from: query.from,
          to: query.to,
          cursor: query.cursor,
          limit: query.limit,
        });
        const response = await apiRequest(path, { signal });
        return mapAuditPage(response.value, response.requestId);
      },
      async verifyAudit(signal) {
        const response = await apiRequest('/v1/admin/audit/verify', {
          method: 'POST',
          signal,
        });
        return mapAuditVerification(response.value, response.requestId);
      },
    },
    notifications: {
      async list(query = {}, signal) {
        const path = withQuery('/v1/notifications', {
          unread_only: query.unreadOnly,
          cursor: query.cursor,
          limit: query.limit,
        });
        const response = await apiRequest(path, { signal });
        return mapNotificationPage(response.value, response.requestId);
      },
      async markRead(notificationId, signal) {
        const response = await apiRequest(
          `/v1/notifications/${idPath(notificationId)}/read`,
          { method: 'PUT', signal },
        );
        return mapNotification(response.value, response.requestId);
      },
      async markAllRead(signal) {
        await apiRequest('/v1/notifications/read-all', { method: 'PUT', signal });
      },
      async getPreferences(signal) {
        const response = await apiRequest('/v1/notifications/preferences', { signal });
        return mapNotificationPreferences(response.value, response.requestId);
      },
      async updatePreferences(input, signal) {
        const response = await apiRequest('/v1/notifications/preferences', {
          method: 'PUT',
          signal,
          body: mapNotificationPreferencesToWire(input),
        });
        return mapNotificationPreferences(response.value, response.requestId);
      },
    },
    onSessionChange(listener) {
      return session.subscribe(listener);
    },
  };
}
