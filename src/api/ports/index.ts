import type {
  Appointment,
  Attachment,
  AuditEntry,
  AuthSessionResult,
  Category,
  CategoryTree,
  Comment,
  DailyStat,
  DashboardMetrics,
  IsoDateString,
  LoginResult,
  MfaEnrollment,
  Notification,
  Page,
  Permission,
  Principal,
  Session,
  SolutionVersion,
  Ticket,
  TicketDetail,
  TicketEvent,
  TicketSummary,
  User,
  UserId,
} from '../../domain';

export type SessionEndReason = 'expired' | 'revoked' | 'reuse_detected' | 'user_action';

export interface RegisterInput {
  displayName: string;
  email: string;
  password: string;
  department: string;
}

export interface RegisterResult {
  userId: UserId;
  email: string;
  requiresVerification: boolean;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface VerifyEmailInput {
  token: string;
}

export interface ResetPasswordInput {
  token: string;
  password: string;
}

export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
}

export interface UpdateProfileInput {
  displayName: string;
  department: string;
  timezone: string;
}

export type TicketScope = 'mine' | 'queue' | 'unassigned' | 'assigned' | 'all';
export type TicketSort = 'updated' | 'priority' | 'created';

export interface TicketListQuery {
  scope?: TicketScope;
  status?: string;
  q?: string;
  priority?: string | number;
  categoryId?: string;
  cursor?: string;
  limit?: number;
  sort?: TicketSort;
}

export interface TicketCreateInput {
  title: string;
  description: string;
  priority: 1 | 2 | 3 | 4;
  categoryId: string;
}

export interface TicketCreateOptions {
  idempotencyKey: string;
  signal?: AbortSignal;
}

export interface TicketAssignInput {
  assigneeId: UserId;
  expectedVersion: number;
}

export interface TicketClassifyInput {
  complexity: 'simple' | 'complex';
  categoryId: string;
  expectedVersion: number;
}

export interface TicketCancelInput {
  reason: string;
  expectedVersion: number;
}

export interface TicketLinkInput {
  parentTicketId: string;
  expectedVersion: number;
}

export interface BulkReassignInput {
  ticketIds: string[];
  assigneeId: UserId;
}

export interface CommentCreateInput {
  body: string;
  internal: boolean;
}

export interface AttachmentUploadInput {
  name: string;
  size: number;
  type: string;
}

export interface AttachmentUploadOptions {
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}

export interface SolutionPublishInput {
  steps: string[];
  expectedVersion: number;
}

export interface SolutionProgressInput {
  version: number;
  stepId: string;
  completed: boolean;
}

export interface SlotWindow {
  start: IsoDateString;
  end: IsoDateString;
}

export interface SlotProposalInput {
  slots: SlotWindow[];
  expectedVersion: number;
}

export interface AppointmentAcceptInput {
  slotId: string;
  expectedVersion: number;
}

export interface AppointmentOutcomeInput {
  outcome: 'completed' | 'no_show';
  note?: string;
  expectedVersion: number;
}

export interface AppointmentCancelInput {
  reason?: string;
}

export interface AppointmentListQuery {
  scope?: 'upcoming' | 'past' | 'all';
}

export interface CategoryCreateInput {
  name: string;
  parentId: string | null;
}

export interface CategoryUpdateInput {
  name?: string;
  parentId?: string | null;
  active?: boolean;
  order?: number;
  expectedVersion?: number;
}

export interface DashboardQuery {
  days?: 30 | 90;
}

export interface AdminUserListQuery {
  q?: string;
  cursor?: string;
  limit?: number;
}

export interface AdminUserUpdateInput {
  roles?: ('requester' | 'helper' | 'admin')[];
  active?: boolean;
}

export interface AuditListQuery {
  q?: string;
  actorId?: string;
  resourceType?: string;
  from?: IsoDateString;
  to?: IsoDateString;
  cursor?: string;
  limit?: number;
}

export interface AuditVerificationResult {
  valid: boolean;
  checkedEntries: number;
  verifiedAt: IsoDateString;
  brokenAt?: string;
  message: string;
}

export interface NotificationListQuery {
  unreadOnly?: boolean;
  cursor?: string;
  limit?: number;
}

export interface NotificationPreferences {
  emailUpdates: boolean;
  inAppUpdates: boolean;
  appointmentReminders: boolean;
}

export interface SimulatedEmail {
  id: string;
  to: string;
  subject: string;
  body: string;
  link: string | null;
  kind:
    | 'verification'
    | 'password-reset'
    | 'ticket-created'
    | 'assignment'
    | 'solution-published'
    | 'comment'
    | 'appointment-proposed'
    | 'appointment-confirmed'
    | 'appointment-reminder'
    | 'status-update';
  createdAt: IsoDateString;
}

export type DemoPersonaId = 'requester' | 'helper' | 'admin';
export type LatencyProfile = 'off' | 'fast' | 'realistic' | 'slow';

export interface FailNextOptions {
  status: number;
  problemType?: string;
  retryAfterS?: number;
  match?: string;
}

export interface DemoApi {
  signInPersona(persona: DemoPersonaId): Promise<AuthSessionResult>;
  inbox(): Promise<SimulatedEmail[]>;
  reset(): Promise<void>;
  setLatency(profile: LatencyProfile): Promise<void>;
  failNext(options: FailNextOptions): Promise<void>;
  goOffline(offline: boolean): Promise<void>;
  expireSession(): Promise<void>;
  advanceTime(days: number): Promise<IsoDateString>;
}

export interface HelpdeskApi {
  auth: {
    register(input: RegisterInput, signal?: AbortSignal): Promise<RegisterResult>;
    verifyEmail(input: VerifyEmailInput, signal?: AbortSignal): Promise<void>;
    resendVerification(email: string, signal?: AbortSignal): Promise<void>;
    login(input: LoginInput, signal?: AbortSignal): Promise<LoginResult>;
    mfaVerify(
      input: { challengeToken: string; code: string },
      signal?: AbortSignal,
    ): Promise<AuthSessionResult>;
    mfaEnrollStart(challengeToken: string, signal?: AbortSignal): Promise<MfaEnrollment>;
    mfaEnrollConfirm(
      input: { challengeToken: string; code: string },
      signal?: AbortSignal,
    ): Promise<AuthSessionResult>;
    forgotPassword(email: string, signal?: AbortSignal): Promise<void>;
    resetPassword(input: ResetPasswordInput, signal?: AbortSignal): Promise<void>;
    changePassword(input: ChangePasswordInput, signal?: AbortSignal): Promise<void>;
    logout(signal?: AbortSignal): Promise<void>;
    logoutAll(signal?: AbortSignal): Promise<void>;
    stepUp(code: string, signal?: AbortSignal): Promise<Principal>;
    getMe(signal?: AbortSignal): Promise<Principal>;
    listSessions(signal?: AbortSignal): Promise<Session[]>;
    revokeSession(sessionId: string, signal?: AbortSignal): Promise<void>;
  };
  account: {
    getProfile(signal?: AbortSignal): Promise<User>;
    updateProfile(input: UpdateProfileInput, signal?: AbortSignal): Promise<Principal>;
  };
  tickets: {
    list(query?: TicketListQuery, signal?: AbortSignal): Promise<Page<TicketSummary>>;
    get(ticketId: string, signal?: AbortSignal): Promise<TicketDetail>;
    getEvents(ticketId: string, signal?: AbortSignal): Promise<TicketEvent[]>;
    create(input: TicketCreateInput, options: TicketCreateOptions): Promise<Ticket>;
    createFollowUp(
      ticketId: string,
      input: TicketCreateInput,
      options: TicketCreateOptions,
    ): Promise<Ticket>;
    claim(ticketId: string, expectedVersion: number, signal?: AbortSignal): Promise<Ticket>;
    assign(ticketId: string, input: TicketAssignInput, signal?: AbortSignal): Promise<Ticket>;
    start(ticketId: string, expectedVersion: number, signal?: AbortSignal): Promise<Ticket>;
    classify(ticketId: string, input: TicketClassifyInput, signal?: AbortSignal): Promise<Ticket>;
    resolve(ticketId: string, expectedVersion: number, signal?: AbortSignal): Promise<Ticket>;
    confirmResolved(
      ticketId: string,
      expectedVersion: number,
      signal?: AbortSignal,
    ): Promise<Ticket>;
    reportStillBroken(
      ticketId: string,
      expectedVersion: number,
      signal?: AbortSignal,
    ): Promise<Ticket>;
    reopen(ticketId: string, expectedVersion: number, signal?: AbortSignal): Promise<Ticket>;
    cancel(ticketId: string, input: TicketCancelInput, signal?: AbortSignal): Promise<Ticket>;
    link(ticketId: string, input: TicketLinkInput, signal?: AbortSignal): Promise<Ticket>;
    bulkReassign(input: BulkReassignInput, signal?: AbortSignal): Promise<Ticket[]>;
  };
  comments: {
    list(ticketId: string, signal?: AbortSignal): Promise<Comment[]>;
    add(ticketId: string, input: CommentCreateInput, signal?: AbortSignal): Promise<Comment>;
  };
  attachments: {
    list(ticketId: string, signal?: AbortSignal): Promise<Attachment[]>;
    upload(
      ticketId: string,
      input: AttachmentUploadInput,
      options?: AttachmentUploadOptions,
    ): Promise<Attachment>;
    getStatus(attachmentId: string, signal?: AbortSignal): Promise<Attachment>;
  };
  solutions: {
    list(ticketId: string, signal?: AbortSignal): Promise<SolutionVersion[]>;
    publish(
      ticketId: string,
      input: SolutionPublishInput,
      signal?: AbortSignal,
    ): Promise<TicketDetail>;
    setStepProgress(
      ticketId: string,
      input: SolutionProgressInput,
      signal?: AbortSignal,
    ): Promise<SolutionVersion>;
  };
  appointments: {
    list(query?: AppointmentListQuery, signal?: AbortSignal): Promise<Appointment[]>;
    propose(
      ticketId: string,
      input: SlotProposalInput,
      signal?: AbortSignal,
    ): Promise<Appointment>;
    counter(
      ticketId: string,
      input: SlotProposalInput,
      signal?: AbortSignal,
    ): Promise<Appointment>;
    accept(
      ticketId: string,
      input: AppointmentAcceptInput,
      signal?: AbortSignal,
    ): Promise<Appointment>;
    recordOutcome(
      ticketId: string,
      input: AppointmentOutcomeInput,
      signal?: AbortSignal,
    ): Promise<Appointment>;
    cancel(
      appointmentId: string,
      input?: AppointmentCancelInput,
      signal?: AbortSignal,
    ): Promise<Appointment>;
  };
  categories: {
    list(signal?: AbortSignal): Promise<CategoryTree>;
    create(input: CategoryCreateInput, signal?: AbortSignal): Promise<Category>;
    update(
      categoryId: string,
      input: CategoryUpdateInput,
      signal?: AbortSignal,
    ): Promise<Category>;
  };
  metrics: {
    getDashboard(query?: DashboardQuery, signal?: AbortSignal): Promise<DashboardMetrics>;
  };
  admin: {
    listUsers(query?: AdminUserListQuery, signal?: AbortSignal): Promise<Page<User>>;
    updateUser(
      userId: string,
      input: AdminUserUpdateInput,
      signal?: AbortSignal,
    ): Promise<User>;
    listAudit(query?: AuditListQuery, signal?: AbortSignal): Promise<Page<AuditEntry>>;
    verifyAudit(signal?: AbortSignal): Promise<AuditVerificationResult>;
  };
  notifications: {
    list(query?: NotificationListQuery, signal?: AbortSignal): Promise<Page<Notification>>;
    markRead(notificationId: string, signal?: AbortSignal): Promise<Notification>;
    markAllRead(signal?: AbortSignal): Promise<void>;
    getPreferences(signal?: AbortSignal): Promise<NotificationPreferences>;
    updatePreferences(
      input: NotificationPreferences,
      signal?: AbortSignal,
    ): Promise<NotificationPreferences>;
  };
  onSessionChange(listener: (reason: SessionEndReason) => void): () => void;
  demo?: DemoApi;
}

export type { DailyStat, Permission };
