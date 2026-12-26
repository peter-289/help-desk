import type { TicketStatus } from '../ticket-status';

export type Brand<T, B extends string> = T & { readonly __brand: B };

export type UserId = Brand<string, 'UserId'>;
export type TicketId = Brand<string, 'TicketId'>;
export type CommentId = Brand<string, 'CommentId'>;
export type AttachmentId = Brand<string, 'AttachmentId'>;
export type AppointmentId = Brand<string, 'AppointmentId'>;
export type CategoryId = Brand<string, 'CategoryId'>;
export type AuditEntryId = Brand<string, 'AuditEntryId'>;
export type NotificationId = Brand<string, 'NotificationId'>;
export type SolutionVersionId = Brand<string, 'SolutionVersionId'>;
export type TicketEventId = Brand<string, 'TicketEventId'>;
export type SlotId = Brand<string, 'SlotId'>;

export type Role = 'requester' | 'helper' | 'admin';
export type Complexity = 'unassessed' | 'simple' | 'complex';
export type Priority = 1 | 2 | 3 | 4;
export type IsoDateString = string;
export type Permission = string;

export type { TicketStatus };

export type TicketActionId =
  | 'claim'
  | 'assign'
  | 'start'
  | 'classify'
  | 'publish_solution'
  | 'confirm_resolved'
  | 'report_still_broken'
  | 'propose_slots'
  | 'accept_slot'
  | 'counter_propose'
  | 'record_outcome'
  | 'resolve'
  | 'reopen'
  | 'create_follow_up'
  | 'cancel'
  | 'comment'
  | 'attach'
  | 'comment_internal'
  | 'link';

export type TicketEventType =
  | 'created'
  | 'claimed'
  | 'assigned'
  | 'started'
  | 'classified'
  | 'solution_published'
  | 'confirmed_resolved'
  | 'still_broken'
  | 'resolved'
  | 'reopened'
  | 'closed'
  | 'cancelled'
  | 'comment_added'
  | 'internal_note_added'
  | 'attachment_added'
  | 'appointment_proposed'
  | 'appointment_countered'
  | 'appointment_accepted'
  | 'appointment_escalated'
  | 'appointment_cancelled'
  | 'outcome_recorded'
  | 'linked'
  | 'follow_up_created';

export type ScanStatus = 'pending' | 'clean' | 'infected' | 'failed';
export type AppointmentStatus =
  | 'proposed'
  | 'confirmed'
  | 'completed'
  | 'no_show'
  | 'cancelled'
  | 'escalated';
export type SlotProposalStatus = 'proposed' | 'accepted' | 'countered' | 'declined';

export interface User {
  id: UserId;
  email: string;
  displayName: string;
  roles: Role[];
  department: string;
  active: boolean;
  emailVerified: boolean;
  mfaEnabled: boolean;
  mfaVerifiedAt: IsoDateString | null;
  timezone: string;
  createdAt: IsoDateString;
  updatedAt: IsoDateString;
}

export interface Principal {
  userId: UserId;
  email: string;
  displayName: string;
  roles: Role[];
  permissions: Permission[];
  mfaEnabled: boolean;
  mfaVerifiedAt: IsoDateString | null;
  emailVerified: boolean;
  timezone: string;
}

export interface Category {
  id: CategoryId;
  name: string;
  parentId: CategoryId | null;
  active: boolean;
  order: number;
}

export interface CategoryNode extends Category {
  children: CategoryNode[];
}

export interface Attachment {
  id: AttachmentId;
  ticketId: TicketId;
  name: string;
  size: number;
  mimeType: string;
  scanStatus: ScanStatus;
  uploadedBy: UserId;
  uploadedAt: IsoDateString;
}

export interface SolutionStep {
  id: string;
  order: number;
  instruction: string;
  completed: boolean;
}

export interface SolutionVersion {
  id: SolutionVersionId;
  ticketId: TicketId;
  version: number;
  steps: SolutionStep[];
  publishedBy: UserId;
  createdAt: IsoDateString;
}

export interface SlotProposal {
  id: SlotId;
  start: IsoDateString;
  end: IsoDateString;
  proposedBy: UserId;
  status: SlotProposalStatus;
}

export interface Appointment {
  id: AppointmentId;
  ticketId: TicketId;
  status: AppointmentStatus;
  rounds: number;
  slots: SlotProposal[];
  selectedSlotId: SlotId | null;
  scheduledStart: IsoDateString | null;
  scheduledEnd: IsoDateString | null;
  createdBy: UserId;
  createdAt: IsoDateString;
  updatedAt: IsoDateString;
  outcomeNote: string | null;
}

export interface Comment {
  id: CommentId;
  ticketId: TicketId;
  authorId: UserId;
  body: string;
  internal: boolean;
  createdAt: IsoDateString;
  updatedAt: IsoDateString;
}

export interface TicketEvent {
  id: TicketEventId;
  ticketId: TicketId;
  type: TicketEventType;
  actorId: UserId;
  at: IsoDateString;
  message: string;
  data?: Record<string, string | number | boolean | null>;
}

export interface Ticket {
  id: TicketId;
  number: number;
  title: string;
  description: string;
  priority: Priority;
  complexity: Complexity;
  status: TicketStatus;
  version: number;
  categoryId: CategoryId;
  requesterId: UserId;
  assigneeId: UserId | null;
  createdAt: IsoDateString;
  updatedAt: IsoDateString;
  resolvedAt: IsoDateString | null;
  closedAt: IsoDateString | null;
  cancelledAt: IsoDateString | null;
  cancellationReason: string | null;
  solutionVersion: number | null;
  appointmentId: AppointmentId | null;
  parentTicketId: TicketId | null;
  allowedActions?: TicketActionId[];
}

export interface TicketSummary {
  id: TicketId;
  number: number;
  title: string;
  status: TicketStatus;
  priority: Priority;
  complexity: Complexity;
  categoryId: CategoryId;
  categoryName: string;
  requesterId: UserId;
  requesterName: string;
  assigneeId: UserId | null;
  assigneeName: string | null;
  createdAt: IsoDateString;
  updatedAt: IsoDateString;
  version: number;
}

export interface TicketDetail {
  ticket: Ticket;
  requester: User;
  assignee: User | null;
  category: Category;
  events: TicketEvent[];
  comments: Comment[];
  attachments: Attachment[];
  solutionVersions: SolutionVersion[];
  appointment: Appointment | null;
  linkedTickets: TicketSummary[];
}

export interface Notification {
  id: NotificationId;
  userId: UserId;
  type: string;
  title: string;
  body: string;
  ticketId: TicketId | null;
  read: boolean;
  createdAt: IsoDateString;
}

export interface AuditEntry {
  id: AuditEntryId;
  at: IsoDateString;
  actorId: UserId;
  actorName: string;
  action: string;
  resourceType: string;
  resourceId: string;
  summary: string;
  metadata?: Record<string, string | number | boolean | null>;
}

export interface Session {
  id: string;
  userId: UserId;
  createdAt: IsoDateString;
  lastSeenAt: IsoDateString;
  userAgent: string;
  ipAddress: string;
  current: boolean;
}

export interface DailyStat {
  date: string;
  categoryId: CategoryId;
  created: number;
  resolved: number;
  simple: number;
  complex: number;
}

export interface VolumePoint {
  date: string;
  created: number;
  resolved: number;
}

export interface GrowthRow {
  categoryId: CategoryId;
  categoryName: string;
  current30: number;
  previous30: number;
  growthRate: number | null;
  lowVolume: boolean;
}

export interface WorkloadRow {
  userId: UserId;
  displayName: string;
  assigned: number;
  inProgress: number;
  awaiting: number;
  resolved30: number;
}

export interface ResolutionTimeRow {
  categoryId: CategoryId;
  categoryName: string;
  averageHours: number;
  count: number;
}

export interface CompositionMetric {
  unassessed: number;
  simple: number;
  complex: number;
}

export interface SpikeAlert {
  categoryId: CategoryId;
  categoryName: string;
  message: string;
  count: number;
  baseline: number;
  detectedAt: IsoDateString;
}

export interface DashboardMetrics {
  generatedAt: IsoDateString;
  totals: {
    total: number;
    open: number;
    resolved: number;
    averageResolutionHours: number;
  };
  volumeSeries: VolumePoint[];
  volumeByCategory: Record<string, number>;
  growth: GrowthRow[];
  workload: WorkloadRow[];
  resolution: ResolutionTimeRow[];
  composition: CompositionMetric;
  spikes: SpikeAlert[];
  upcomingVisits: TicketSummary[];
}

export interface CategoryTree {
  items: CategoryNode[];
}

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

export interface AuthSessionResult {
  principal: Principal;
  accessToken: string | null;
  expiresAt: IsoDateString | null;
}

export type LoginResult =
  | { kind: 'authenticated'; principal: Principal }
  | { kind: 'mfa_required'; challengeToken: string }
  | { kind: 'mfa_enrollment_required'; challengeToken: string };

export interface MfaEnrollment {
  secret: string;
  otpauthUrl: string;
  recoveryCodes: string[];
}
