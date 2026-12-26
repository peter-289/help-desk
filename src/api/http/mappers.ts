import { z } from 'zod';
import type {
  Appointment,
  AppointmentStatus,
  Attachment,
  AuditEntry,
  AuthSessionResult,
  Category,
  CategoryNode,
  CategoryTree,
  Comment,
  Complexity,
  DashboardMetrics,
  GrowthRow,
  LoginResult,
  MfaEnrollment,
  Notification,
  Page,
  Principal,
  Priority,
  ResolutionTimeRow,
  Role,
  ScanStatus,
  Session,
  SlotProposal,
  SlotProposalStatus,
  SolutionStep,
  SolutionVersion,
  SpikeAlert,
  Ticket,
  TicketActionId,
  TicketDetail,
  TicketEvent,
  TicketEventType,
  TicketStatus,
  TicketSummary,
  User,
  UserId,
  VolumePoint,
  WorkloadRow,
} from '../../domain';
import type { AuditVerificationResult, NotificationPreferences } from '../ports';
import { ApiError } from '../errors';
import {
  appointmentSchema,
  attachmentInitSchema,
  attachmentSchema,
  auditEntrySchema,
  auditVerificationSchema,
  authSessionResultSchema,
  categoryNodeSchema,
  categorySchema,
  commentSchema,
  dashboardMetricsSchema,
  loginResultSchema,
  meSchema,
  mfaEnrollmentSchema,
  notificationPreferencesSchema,
  notificationSchema,
  pageSchema,
  principalSchema,
  refreshResultSchema,
  registerResultSchema,
  sessionSchema,
  solutionStepSchema,
  solutionVersionSchema,
  stepUpResultSchema,
  ticketDetailSchema,
  ticketEventSchema,
  ticketSchema,
  ticketSummarySchema,
  userSchema,
  type CategoryNodeDto,
} from './dto';

export interface AuthTokens {
  accessToken: string;
  expiresAt: string;
}

export interface LoginMapping {
  result: LoginResult;
  tokens: AuthTokens | null;
}

export interface AuthSessionMapping {
  result: AuthSessionResult;
  tokens: AuthTokens;
}

export interface AttachmentInit {
  attachment: Attachment;
  uploadUrl: string;
  uploadMethod: 'PUT' | 'POST';
}

function decode<T>(schema: z.ZodType<T>, value: unknown, requestId?: string): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new ApiError({
      kind: 'parse',
      title: 'Unexpected response',
      detail: 'The server returned a response that could not be read.',
      ...(requestId !== undefined ? { requestId } : {}),
    });
  }
  return parsed.data;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function listCandidate(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value;
  }
  if (isRecord(value)) {
    return value.items;
  }
  return undefined;
}

function decodeList<T>(
  schema: z.ZodType<T>,
  value: unknown,
  requestId: string | undefined,
): T[] {
  return decode(z.array(schema), listCandidate(value), requestId);
}

function mapPrincipalDto(dto: z.infer<typeof principalSchema>): Principal {
  return {
    userId: dto.id as UserId,
    email: dto.email,
    displayName: dto.display_name,
    roles: dto.roles as Role[],
    permissions: dto.permissions,
    mfaEnabled: dto.mfa_enabled,
    mfaVerifiedAt: dto.mfa_verified_at,
    emailVerified: dto.email_verified,
    timezone: dto.timezone,
  };
}

function mapUserDto(dto: z.infer<typeof userSchema>): User {
  return {
    id: dto.id as UserId,
    email: dto.email,
    displayName: dto.display_name,
    roles: dto.roles as Role[],
    department: dto.department,
    active: dto.active,
    emailVerified: dto.email_verified,
    mfaEnabled: dto.mfa_enabled,
    mfaVerifiedAt: dto.mfa_verified_at,
    timezone: dto.timezone,
    createdAt: dto.created_at,
    updatedAt: dto.updated_at,
  };
}

export function mapPrincipal(value: unknown, requestId?: string): Principal {
  return mapPrincipalDto(decode(principalSchema, value, requestId));
}

export function mapMeToPrincipal(value: unknown, requestId?: string): Principal {
  return mapPrincipalDto(decode(meSchema, value, requestId));
}

export function mapMeToUser(value: unknown, requestId?: string): User {
  return mapUserDto(decode(meSchema, value, requestId));
}

export function mapUser(value: unknown, requestId?: string): User {
  return mapUserDto(decode(userSchema, value, requestId));
}

export function mapRegisterResult(
  value: unknown,
  requestId?: string,
): { userId: UserId; email: string; requiresVerification: boolean } {
  const dto = decode(registerResultSchema, value, requestId);
  return {
    userId: dto.user_id as UserId,
    email: dto.email,
    requiresVerification: dto.requires_verification,
  };
}

export function mapLoginResult(value: unknown, requestId?: string): LoginMapping {
  const dto = decode(loginResultSchema, value, requestId);
  if (dto.kind === 'authenticated') {
    return {
      result: { kind: 'authenticated', principal: mapPrincipalDto(dto.principal) },
      tokens: { accessToken: dto.access_token, expiresAt: dto.expires_at },
    };
  }
  return {
    result: { kind: dto.kind, challengeToken: dto.challenge_token },
    tokens: null,
  };
}

export function mapAuthSessionResult(value: unknown, requestId?: string): AuthSessionMapping {
  const dto = decode(authSessionResultSchema, value, requestId);
  return {
    result: {
      principal: mapPrincipalDto(dto.principal),
      accessToken: null,
      expiresAt: null,
    },
    tokens: { accessToken: dto.access_token, expiresAt: dto.expires_at },
  };
}

export function mapRefreshTokens(value: unknown, requestId?: string): AuthTokens {
  const dto = decode(refreshResultSchema, value, requestId);
  return { accessToken: dto.access_token, expiresAt: dto.expires_at };
}

export function mapStepUpPrincipal(value: unknown, requestId?: string): Principal {
  return mapPrincipalDto(decode(stepUpResultSchema, value, requestId).principal);
}

export function mapMfaEnrollment(value: unknown, requestId?: string): MfaEnrollment {
  const dto = decode(mfaEnrollmentSchema, value, requestId);
  return {
    secret: dto.secret,
    otpauthUrl: dto.otpauth_url,
    recoveryCodes: dto.recovery_codes,
  };
}

export function mapSession(value: unknown, requestId?: string): Session {
  const dto = decode(sessionSchema, value, requestId);
  return {
    id: dto.id,
    userId: dto.user_id as UserId,
    createdAt: dto.created_at,
    lastSeenAt: dto.last_seen_at,
    userAgent: dto.user_agent,
    ipAddress: dto.ip_address,
    current: dto.current,
  };
}

export function mapSessionList(value: unknown, requestId?: string): Session[] {
  return decodeList(sessionSchema, value, requestId).map((dto) => ({
    id: dto.id,
    userId: dto.user_id as UserId,
    createdAt: dto.created_at,
    lastSeenAt: dto.last_seen_at,
    userAgent: dto.user_agent,
    ipAddress: dto.ip_address,
    current: dto.current,
  }));
}

function mapCategoryDto(dto: z.infer<typeof categorySchema>): Category {
  return {
    id: dto.id as Category['id'],
    name: dto.name,
    parentId: dto.parent_id as Category['parentId'],
    active: dto.active,
    order: dto.order,
  };
}

function mapCategoryNodeDto(dto: CategoryNodeDto): CategoryNode {
  return {
    ...mapCategoryDto(dto),
    children: dto.children.map(mapCategoryNodeDto),
  };
}

export function mapCategory(value: unknown, requestId?: string): Category {
  return mapCategoryDto(decode(categorySchema, value, requestId));
}

export function mapCategoryTree(value: unknown, requestId?: string): CategoryTree {
  const raw = listCandidate(value);
  const nodes = decode(z.array(categoryNodeSchema), raw, requestId);
  return { items: nodes.map(mapCategoryNodeDto) };
}

function mapTicketDto(dto: z.infer<typeof ticketSchema>): Ticket {
  const ticket: Ticket = {
    id: dto.id as Ticket['id'],
    number: dto.number,
    title: dto.title,
    description: dto.description,
    priority: dto.priority as Priority,
    complexity: dto.complexity as Complexity,
    status: dto.status as TicketStatus,
    version: dto.version,
    categoryId: dto.category_id as Ticket['categoryId'],
    requesterId: dto.requester_id as UserId,
    assigneeId: dto.assignee_id as UserId | null,
    createdAt: dto.created_at,
    updatedAt: dto.updated_at,
    resolvedAt: dto.resolved_at,
    closedAt: dto.closed_at,
    cancelledAt: dto.cancelled_at,
    cancellationReason: dto.cancellation_reason,
    solutionVersion: dto.solution_version,
    appointmentId: dto.appointment_id as Ticket['appointmentId'],
    parentTicketId: dto.parent_ticket_id as Ticket['parentTicketId'],
  };
  if (dto.allowed_actions !== undefined) {
    ticket.allowedActions = dto.allowed_actions as TicketActionId[];
  }
  return ticket;
}

function mapTicketSummaryDto(dto: z.infer<typeof ticketSummarySchema>): TicketSummary {
  return {
    id: dto.id as TicketSummary['id'],
    number: dto.number,
    title: dto.title,
    status: dto.status as TicketStatus,
    priority: dto.priority as Priority,
    complexity: dto.complexity as Complexity,
    categoryId: dto.category_id as TicketSummary['categoryId'],
    categoryName: dto.category_name,
    requesterId: dto.requester_id as UserId,
    requesterName: dto.requester_name,
    assigneeId: dto.assignee_id as UserId | null,
    assigneeName: dto.assignee_name,
    createdAt: dto.created_at,
    updatedAt: dto.updated_at,
    version: dto.version,
  };
}

function mapTicketEventDto(dto: z.infer<typeof ticketEventSchema>): TicketEvent {
  const event: TicketEvent = {
    id: dto.id as TicketEvent['id'],
    ticketId: dto.ticket_id as TicketEvent['ticketId'],
    type: dto.type as TicketEventType,
    actorId: dto.actor_id as UserId,
    at: dto.at,
    message: dto.message,
  };
  if (dto.data !== undefined) {
    event.data = dto.data;
  }
  return event;
}

function mapCommentDto(dto: z.infer<typeof commentSchema>): Comment {
  return {
    id: dto.id as Comment['id'],
    ticketId: dto.ticket_id as Comment['ticketId'],
    authorId: dto.author_id as UserId,
    body: dto.body,
    internal: dto.internal,
    createdAt: dto.created_at,
    updatedAt: dto.updated_at,
  };
}

function mapAttachmentDto(dto: z.infer<typeof attachmentSchema>): Attachment {
  return {
    id: dto.id as Attachment['id'],
    ticketId: dto.ticket_id as Attachment['ticketId'],
    name: dto.name,
    size: dto.size,
    mimeType: dto.mime_type,
    scanStatus: dto.scan_status as ScanStatus,
    uploadedBy: dto.uploaded_by as UserId,
    uploadedAt: dto.uploaded_at,
  };
}

function mapSolutionStepDto(dto: z.infer<typeof solutionStepSchema>): SolutionStep {
  return {
    id: dto.id,
    order: dto.order,
    instruction: dto.instruction,
    completed: dto.completed,
  };
}

function mapSolutionVersionDto(dto: z.infer<typeof solutionVersionSchema>): SolutionVersion {
  return {
    id: dto.id as SolutionVersion['id'],
    ticketId: dto.ticket_id as SolutionVersion['ticketId'],
    version: dto.version,
    steps: dto.steps.map(mapSolutionStepDto),
    publishedBy: dto.published_by as UserId,
    createdAt: dto.created_at,
  };
}

function mapSlotProposalDto(dto: z.infer<typeof appointmentSchema>['slots'][number]): SlotProposal {
  return {
    id: dto.id as SlotProposal['id'],
    start: dto.start,
    end: dto.end,
    proposedBy: dto.proposed_by as UserId,
    status: dto.status as SlotProposalStatus,
  };
}

function mapAppointmentDto(dto: z.infer<typeof appointmentSchema>): Appointment {
  return {
    id: dto.id as Appointment['id'],
    ticketId: dto.ticket_id as Appointment['ticketId'],
    status: dto.status as AppointmentStatus,
    rounds: dto.rounds,
    slots: dto.slots.map(mapSlotProposalDto),
    selectedSlotId: dto.selected_slot_id as Appointment['selectedSlotId'],
    scheduledStart: dto.scheduled_start,
    scheduledEnd: dto.scheduled_end,
    createdBy: dto.created_by as UserId,
    createdAt: dto.created_at,
    updatedAt: dto.updated_at,
    outcomeNote: dto.outcome_note,
  };
}

function mapTicketDetailDto(dto: z.infer<typeof ticketDetailSchema>): TicketDetail {
  return {
    ticket: mapTicketDto(dto.ticket),
    requester: mapUserDto(dto.requester),
    assignee: dto.assignee ? mapUserDto(dto.assignee) : null,
    category: mapCategoryDto(dto.category),
    events: dto.events.map(mapTicketEventDto),
    comments: dto.comments.map(mapCommentDto),
    attachments: dto.attachments.map(mapAttachmentDto),
    solutionVersions: dto.solution_versions.map(mapSolutionVersionDto),
    appointment: dto.appointment ? mapAppointmentDto(dto.appointment) : null,
    linkedTickets: dto.linked_tickets.map(mapTicketSummaryDto),
  };
}

export function mapTicket(value: unknown, requestId?: string): Ticket {
  return mapTicketDto(decode(ticketSchema, value, requestId));
}

export function mapTicketArray(value: unknown, requestId?: string): Ticket[] {
  return decodeList(ticketSchema, value, requestId).map(mapTicketDto);
}

export function mapTicketDetail(value: unknown, requestId?: string): TicketDetail {
  return mapTicketDetailDto(decode(ticketDetailSchema, value, requestId));
}

export function mapTicketPage(value: unknown, requestId?: string): Page<TicketSummary> {
  const page = decode(pageSchema(ticketSummarySchema), value, requestId);
  return {
    items: page.items.map(mapTicketSummaryDto),
    nextCursor: page.next_cursor,
  };
}

export function mapTicketEventList(value: unknown, requestId?: string): TicketEvent[] {
  return decodeList(ticketEventSchema, value, requestId).map(mapTicketEventDto);
}

export function mapComment(value: unknown, requestId?: string): Comment {
  return mapCommentDto(decode(commentSchema, value, requestId));
}

export function mapCommentList(value: unknown, requestId?: string): Comment[] {
  return decodeList(commentSchema, value, requestId).map(mapCommentDto);
}

export function mapAttachment(value: unknown, requestId?: string): Attachment {
  return mapAttachmentDto(decode(attachmentSchema, value, requestId));
}

export function mapAttachmentList(value: unknown, requestId?: string): Attachment[] {
  return decodeList(attachmentSchema, value, requestId).map(mapAttachmentDto);
}

export function mapAttachmentInit(value: unknown, requestId?: string): AttachmentInit {
  const dto = decode(attachmentInitSchema, value, requestId);
  return {
    attachment: mapAttachmentDto(dto.attachment),
    uploadUrl: dto.upload_url,
    uploadMethod: dto.upload_method ?? 'PUT',
  };
}

export function mapSolutionVersion(value: unknown, requestId?: string): SolutionVersion {
  return mapSolutionVersionDto(decode(solutionVersionSchema, value, requestId));
}

export function mapSolutionVersionList(value: unknown, requestId?: string): SolutionVersion[] {
  const raw = Array.isArray(value)
    ? value
    : isRecord(value)
      ? (value.versions ?? value.items)
      : undefined;
  return decode(z.array(solutionVersionSchema), raw, requestId).map(mapSolutionVersionDto);
}

export function mapAppointment(value: unknown, requestId?: string): Appointment {
  return mapAppointmentDto(decode(appointmentSchema, value, requestId));
}

export function mapAppointmentList(value: unknown, requestId?: string): Appointment[] {
  return decodeList(appointmentSchema, value, requestId).map(mapAppointmentDto);
}

function mapNotificationDto(dto: z.infer<typeof notificationSchema>): Notification {
  return {
    id: dto.id as Notification['id'],
    userId: dto.user_id as UserId,
    type: dto.type,
    title: dto.title,
    body: dto.body,
    ticketId: dto.ticket_id as Notification['ticketId'],
    read: dto.read,
    createdAt: dto.created_at,
  };
}

export function mapNotification(value: unknown, requestId?: string): Notification {
  return mapNotificationDto(decode(notificationSchema, value, requestId));
}

export function mapNotificationPage(
  value: unknown,
  requestId?: string,
): Page<Notification> {
  const page = decode(pageSchema(notificationSchema), value, requestId);
  return {
    items: page.items.map(mapNotificationDto),
    nextCursor: page.next_cursor,
  };
}

export function mapNotificationPreferences(
  value: unknown,
  requestId?: string,
): NotificationPreferences {
  const dto = decode(notificationPreferencesSchema, value, requestId);
  return {
    emailUpdates: dto.email_updates,
    inAppUpdates: dto.in_app_updates,
    appointmentReminders: dto.appointment_reminders,
  };
}

export function mapNotificationPreferencesToWire(
  input: NotificationPreferences,
): Record<string, boolean> {
  return {
    email_updates: input.emailUpdates,
    in_app_updates: input.inAppUpdates,
    appointment_reminders: input.appointmentReminders,
  };
}

function mapAuditEntryDto(dto: z.infer<typeof auditEntrySchema>): AuditEntry {
  const entry: AuditEntry = {
    id: dto.id as AuditEntry['id'],
    at: dto.at,
    actorId: dto.actor_id as UserId,
    actorName: dto.actor_name,
    action: dto.action,
    resourceType: dto.resource_type,
    resourceId: dto.resource_id,
    summary: dto.summary,
  };
  if (dto.metadata !== undefined) {
    entry.metadata = dto.metadata;
  }
  return entry;
}

export function mapAuditPage(value: unknown, requestId?: string): Page<AuditEntry> {
  const page = decode(pageSchema(auditEntrySchema), value, requestId);
  return {
    items: page.items.map(mapAuditEntryDto),
    nextCursor: page.next_cursor,
  };
}

export function mapAuditVerification(
  value: unknown,
  requestId?: string,
): AuditVerificationResult {
  const dto = decode(auditVerificationSchema, value, requestId);
  return {
    valid: dto.valid,
    checkedEntries: dto.checked_entries,
    verifiedAt: dto.verified_at,
    ...(dto.broken_at !== undefined ? { brokenAt: dto.broken_at } : {}),
    message: dto.message,
  };
}

export function mapUserPage(value: unknown, requestId?: string): Page<User> {
  const page = decode(pageSchema(userSchema), value, requestId);
  return {
    items: page.items.map(mapUserDto),
    nextCursor: page.next_cursor,
  };
}

export function mapDashboard(value: unknown, requestId?: string): DashboardMetrics {
  const dto = decode(dashboardMetricsSchema, value, requestId);
  const volumeSeries: VolumePoint[] = dto.volume_series.map((point) => ({
    date: point.date,
    created: point.created,
    resolved: point.resolved,
  }));
  const growth: GrowthRow[] = dto.growth.map((row) => ({
    categoryId: row.category_id as GrowthRow['categoryId'],
    categoryName: row.category_name,
    current30: row.current_30,
    previous30: row.previous_30,
    growthRate: row.growth_rate,
    lowVolume: row.low_volume,
  }));
  const workload: WorkloadRow[] = dto.workload.map((row) => ({
    userId: row.user_id as UserId,
    displayName: row.display_name,
    assigned: row.assigned,
    inProgress: row.in_progress,
    awaiting: row.awaiting,
    resolved30: row.resolved_30,
  }));
  const resolution: ResolutionTimeRow[] = dto.resolution.map((row) => ({
    categoryId: row.category_id as ResolutionTimeRow['categoryId'],
    categoryName: row.category_name,
    averageHours: row.average_hours,
    count: row.count,
  }));
  const spikes: SpikeAlert[] = dto.spikes.map((spike) => ({
    categoryId: spike.category_id as SpikeAlert['categoryId'],
    categoryName: spike.category_name,
    message: spike.message,
    count: spike.count,
    baseline: spike.baseline,
    detectedAt: spike.detected_at,
  }));
  return {
    generatedAt: dto.generated_at,
    totals: {
      total: dto.totals.total,
      open: dto.totals.open,
      resolved: dto.totals.resolved,
      averageResolutionHours: dto.totals.average_resolution_hours,
    },
    volumeSeries,
    volumeByCategory: dto.volume_by_category,
    growth,
    workload,
    resolution,
    composition: {
      unassessed: dto.composition.unassessed,
      simple: dto.composition.simple,
      complex: dto.composition.complex,
    },
    spikes,
    upcomingVisits: dto.upcoming_visits.map(mapTicketSummaryDto),
  };
}
