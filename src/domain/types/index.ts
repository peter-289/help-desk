import type { TicketStatus } from '../ticket-status';

export type Brand<T, B extends string> = T & { readonly __brand: B };

export type UserId = Brand<string, 'UserId'>;
export type TicketId = Brand<string, 'TicketId'>;
export type CommentId = Brand<string, 'CommentId'>;
export type AttachmentId = Brand<string, 'AttachmentId'>;
export type AppointmentId = Brand<string, 'AppointmentId'>;
export type CategoryId = Brand<string, 'CategoryId'>;
export type AuditEntryId = Brand<string, 'AuditEntryId'>;

export type Role = 'requester' | 'helper' | 'admin';
export type Complexity = 'unassessed' | 'simple' | 'complex';
export type Priority = 1 | 2 | 3 | 4;
export type IsoDateString = string;
export type Permission = string;

export type { TicketStatus };

export interface User {
  id: UserId;
  email: string;
  displayName: string;
  roles: Role[];
}

export interface Principal {
  userId: UserId;
  roles: Role[];
  permissions: Permission[];
  mfaVerifiedAt: IsoDateString | null;
}

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}
