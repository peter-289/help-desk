import type {
  Appointment,
  Attachment,
  AuditEntry,
  Category,
  Comment,
  DailyStat,
  IsoDateString,
  Notification,
  Session,
  SolutionVersion,
  Ticket,
  TicketEvent,
  TicketSummary,
  User,
  UserId,
} from '../../domain';
import type { NotificationPreferences, SimulatedEmail } from '../ports';

export const MOCK_DB_VERSION = 1;
export const DEMO_PASSWORD = 'HelpDesk!2026';
export const DEMO_MFA_CODE = '123456';
export const STEP_UP_WINDOW_MS = 5 * 60 * 1000;

export interface StoredUser extends User {
  password: string;
}

export interface VerificationToken {
  userId: UserId;
  email: string;
  expiresAt: IsoDateString;
}

export interface ResetToken {
  userId: UserId;
  expiresAt: IsoDateString;
}

export interface IdempotencyRecord {
  ticketId: string;
  fingerprint: string;
  createdAt: IsoDateString;
}

export interface BaselineResolution {
  categoryId: string;
  averageHours: number;
  count: number;
}

export interface MockDb {
  version: number;
  anchor: IsoDateString;
  clockOffsetMs: number;
  users: StoredUser[];
  categories: Category[];
  tickets: Ticket[];
  events: TicketEvent[];
  comments: Comment[];
  attachments: Attachment[];
  attachmentScanReadyAt: Record<string, IsoDateString>;
  solutionVersions: SolutionVersion[];
  appointments: Appointment[];
  notifications: Notification[];
  notificationPrefs: Record<string, NotificationPreferences>;
  audit: AuditEntry[];
  auditHashes: string[];
  dailyStats: DailyStat[];
  baselineResolution: BaselineResolution[];
  emails: SimulatedEmail[];
  sessions: Session[];
  verificationTokens: Record<string, VerificationToken>;
  resetTokens: Record<string, ResetToken>;
  idempotency: Record<string, IdempotencyRecord>;
  counters: {
    user: number;
    ticket: number;
    ticketNumber: number;
    comment: number;
    event: number;
    attachment: number;
    appointment: number;
    slot: number;
    solution: number;
    notification: number;
    audit: number;
    email: number;
    session: number;
    category: number;
  };
}

export function hashString(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const first = (h2 >>> 0).toString(16).padStart(8, '0');
  const second = (h1 >>> 0).toString(16).padStart(8, '0');
  return `${first}${second}`;
}

export function computeAuditHash(
  previousHash: string,
  entry: Pick<
    AuditEntry,
    'id' | 'at' | 'actorId' | 'action' | 'resourceType' | 'resourceId' | 'summary'
  >,
): string {
  const payload = [
    previousHash,
    entry.id,
    entry.at,
    entry.actorId,
    entry.action,
    entry.resourceType,
    entry.resourceId,
    entry.summary,
  ].join('|');
  return hashString(payload);
}

export function findUser(db: MockDb, userId: string): StoredUser | undefined {
  return db.users.find((user) => user.id === userId);
}

export function publicUser(user: StoredUser): User {
  const { password: _password, ...rest } = user;
  void _password;
  return rest;
}

export function nowIso(date: Date): IsoDateString {
  return date.toISOString();
}

export function displayNameFor(db: MockDb, userId: UserId | string | null): string {
  if (userId === null) {
    return 'Unassigned';
  }
  return db.users.find((user) => user.id === userId)?.displayName ?? 'Unknown user';
}

export function categoryNameFor(db: MockDb, categoryId: string): string {
  return db.categories.find((category) => category.id === categoryId)?.name ?? 'Uncategorised';
}

export function toTicketSummary(db: MockDb, ticket: Ticket): TicketSummary {
  return {
    id: ticket.id,
    number: ticket.number,
    title: ticket.title,
    status: ticket.status,
    priority: ticket.priority,
    complexity: ticket.complexity,
    categoryId: ticket.categoryId,
    categoryName: categoryNameFor(db, ticket.categoryId),
    requesterId: ticket.requesterId,
    requesterName: displayNameFor(db, ticket.requesterId),
    assigneeId: ticket.assigneeId,
    assigneeName: ticket.assigneeId === null ? null : displayNameFor(db, ticket.assigneeId),
    createdAt: ticket.createdAt,
    updatedAt: ticket.updatedAt,
    version: ticket.version,
  };
}
