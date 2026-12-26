export const TICKET_STATUSES = [
  'open',
  'assigned',
  'in_progress',
  'awaiting_user',
  'scheduling',
  'scheduled',
  'resolved',
  'closed',
  'cancelled',
] as const;

export type TicketStatus = (typeof TICKET_STATUSES)[number];
