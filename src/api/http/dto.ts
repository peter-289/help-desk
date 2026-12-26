import { z } from 'zod';

const roleSchema = z.enum(['requester', 'helper', 'admin']);
const permissionSchema = z.string();
const ticketStatusSchema = z.enum([
  'open',
  'assigned',
  'in_progress',
  'awaiting_user',
  'scheduling',
  'scheduled',
  'resolved',
  'closed',
  'cancelled',
]);
const complexitySchema = z.enum(['unassessed', 'simple', 'complex']);
const prioritySchema = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]);
const ticketActionSchema = z.enum([
  'claim',
  'assign',
  'start',
  'classify',
  'publish_solution',
  'confirm_resolved',
  'report_still_broken',
  'propose_slots',
  'accept_slot',
  'counter_propose',
  'record_outcome',
  'resolve',
  'reopen',
  'create_follow_up',
  'cancel',
  'comment',
  'attach',
  'comment_internal',
  'link',
]);
const eventTypeSchema = z.enum([
  'created',
  'claimed',
  'assigned',
  'started',
  'classified',
  'solution_published',
  'confirmed_resolved',
  'still_broken',
  'resolved',
  'reopened',
  'closed',
  'cancelled',
  'comment_added',
  'internal_note_added',
  'attachment_added',
  'appointment_proposed',
  'appointment_countered',
  'appointment_accepted',
  'appointment_escalated',
  'appointment_cancelled',
  'outcome_recorded',
  'linked',
  'follow_up_created',
]);
const scanStatusSchema = z.enum(['pending', 'clean', 'infected', 'failed']);
const appointmentStatusSchema = z.enum([
  'proposed',
  'confirmed',
  'completed',
  'no_show',
  'cancelled',
  'escalated',
]);
const slotProposalStatusSchema = z.enum(['proposed', 'accepted', 'countered', 'declined']);
const metadataSchema = z.record(
  z.string(),
  z.union([z.string(), z.number(), z.boolean(), z.null()]),
);

export const principalSchema = z.object({
  id: z.string(),
  email: z.string(),
  display_name: z.string(),
  roles: z.array(roleSchema),
  permissions: z.array(permissionSchema),
  mfa_enabled: z.boolean(),
  mfa_verified_at: z.string().nullable(),
  email_verified: z.boolean(),
  timezone: z.string(),
});

export const userSchema = z.object({
  id: z.string(),
  email: z.string(),
  display_name: z.string(),
  roles: z.array(roleSchema),
  department: z.string(),
  active: z.boolean(),
  email_verified: z.boolean(),
  mfa_enabled: z.boolean(),
  mfa_verified_at: z.string().nullable(),
  timezone: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
});

export const meSchema = userSchema.extend({
  permissions: z.array(permissionSchema),
});

export const registerResultSchema = z.object({
  user_id: z.string(),
  email: z.string(),
  requires_verification: z.boolean(),
});

export const loginResultSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('authenticated'),
    principal: principalSchema,
    access_token: z.string(),
    expires_at: z.string(),
  }),
  z.object({
    kind: z.literal('mfa_required'),
    challenge_token: z.string(),
  }),
  z.object({
    kind: z.literal('mfa_enrollment_required'),
    challenge_token: z.string(),
  }),
]);

export const authSessionResultSchema = z.object({
  principal: principalSchema,
  access_token: z.string(),
  expires_at: z.string(),
});

export const stepUpResultSchema = z.object({
  principal: principalSchema,
});

export const refreshResultSchema = z.object({
  access_token: z.string(),
  expires_at: z.string(),
});

export const mfaEnrollmentSchema = z.object({
  secret: z.string(),
  otpauth_url: z.string(),
  recovery_codes: z.array(z.string()),
});

export const sessionSchema = z.object({
  id: z.string(),
  user_id: z.string(),
  created_at: z.string(),
  last_seen_at: z.string(),
  user_agent: z.string(),
  ip_address: z.string(),
  current: z.boolean(),
});

export const categorySchema = z.object({
  id: z.string(),
  name: z.string(),
  parent_id: z.string().nullable(),
  active: z.boolean(),
  order: z.number(),
});

export interface CategoryNodeDto {
  id: string;
  name: string;
  parent_id: string | null;
  active: boolean;
  order: number;
  children: CategoryNodeDto[];
}

export const categoryNodeSchema: z.ZodType<CategoryNodeDto> = z.lazy(() =>
  categorySchema.extend({
    children: z.array(categoryNodeSchema).default([]),
  }),
);

export const ticketSchema = z.object({
  id: z.string(),
  number: z.number(),
  title: z.string(),
  description: z.string(),
  priority: prioritySchema,
  complexity: complexitySchema,
  status: ticketStatusSchema,
  version: z.number(),
  category_id: z.string(),
  requester_id: z.string(),
  assignee_id: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
  resolved_at: z.string().nullable(),
  closed_at: z.string().nullable(),
  cancelled_at: z.string().nullable(),
  cancellation_reason: z.string().nullable(),
  solution_version: z.number().nullable(),
  appointment_id: z.string().nullable(),
  parent_ticket_id: z.string().nullable(),
  allowed_actions: z.array(ticketActionSchema).optional(),
});

export const ticketSummarySchema = z.object({
  id: z.string(),
  number: z.number(),
  title: z.string(),
  status: ticketStatusSchema,
  priority: prioritySchema,
  complexity: complexitySchema,
  category_id: z.string(),
  category_name: z.string(),
  requester_id: z.string(),
  requester_name: z.string(),
  assignee_id: z.string().nullable(),
  assignee_name: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
  version: z.number(),
});

export const ticketEventSchema = z.object({
  id: z.string(),
  ticket_id: z.string(),
  type: eventTypeSchema,
  actor_id: z.string(),
  at: z.string(),
  message: z.string(),
  data: metadataSchema.optional(),
});

export const commentSchema = z.object({
  id: z.string(),
  ticket_id: z.string(),
  author_id: z.string(),
  body: z.string(),
  internal: z.boolean(),
  created_at: z.string(),
  updated_at: z.string(),
});

export const attachmentSchema = z.object({
  id: z.string(),
  ticket_id: z.string(),
  name: z.string(),
  size: z.number(),
  mime_type: z.string(),
  scan_status: scanStatusSchema,
  uploaded_by: z.string(),
  uploaded_at: z.string(),
});

export const attachmentInitSchema = z.object({
  attachment: attachmentSchema,
  upload_url: z.string(),
  upload_method: z.enum(['PUT', 'POST']).optional(),
});

export const solutionStepSchema = z.object({
  id: z.string(),
  order: z.number(),
  instruction: z.string(),
  completed: z.boolean(),
});

export const solutionVersionSchema = z.object({
  id: z.string(),
  ticket_id: z.string(),
  version: z.number(),
  steps: z.array(solutionStepSchema),
  published_by: z.string(),
  created_at: z.string(),
});

export const slotProposalSchema = z.object({
  id: z.string(),
  start: z.string(),
  end: z.string(),
  proposed_by: z.string(),
  status: slotProposalStatusSchema,
});

export const appointmentSchema = z.object({
  id: z.string(),
  ticket_id: z.string(),
  status: appointmentStatusSchema,
  rounds: z.number(),
  slots: z.array(slotProposalSchema),
  selected_slot_id: z.string().nullable(),
  scheduled_start: z.string().nullable(),
  scheduled_end: z.string().nullable(),
  created_by: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
  outcome_note: z.string().nullable(),
});

export const ticketDetailSchema = z.object({
  ticket: ticketSchema,
  requester: userSchema,
  assignee: userSchema.nullable(),
  category: categorySchema,
  events: z.array(ticketEventSchema),
  comments: z.array(commentSchema),
  attachments: z.array(attachmentSchema),
  solution_versions: z.array(solutionVersionSchema),
  appointment: appointmentSchema.nullable(),
  linked_tickets: z.array(ticketSummarySchema),
});

export const notificationSchema = z.object({
  id: z.string(),
  user_id: z.string(),
  type: z.string(),
  title: z.string(),
  body: z.string(),
  ticket_id: z.string().nullable(),
  read: z.boolean(),
  created_at: z.string(),
});

export const notificationPreferencesSchema = z.object({
  email_updates: z.boolean(),
  in_app_updates: z.boolean(),
  appointment_reminders: z.boolean(),
});

export const auditEntrySchema = z.object({
  id: z.string(),
  at: z.string(),
  actor_id: z.string(),
  actor_name: z.string(),
  action: z.string(),
  resource_type: z.string(),
  resource_id: z.string(),
  summary: z.string(),
  metadata: metadataSchema.optional(),
});

export const auditVerificationSchema = z.object({
  valid: z.boolean(),
  checked_entries: z.number(),
  verified_at: z.string(),
  broken_at: z.string().optional(),
  message: z.string(),
});

export const dashboardMetricsSchema = z.object({
  generated_at: z.string(),
  totals: z.object({
    total: z.number(),
    open: z.number(),
    resolved: z.number(),
    average_resolution_hours: z.number(),
  }),
  volume_series: z.array(
    z.object({
      date: z.string(),
      created: z.number(),
      resolved: z.number(),
    }),
  ),
  volume_by_category: z.record(z.string(), z.number()),
  growth: z.array(
    z.object({
      category_id: z.string(),
      category_name: z.string(),
      current_30: z.number(),
      previous_30: z.number(),
      growth_rate: z.number().nullable(),
      low_volume: z.boolean(),
    }),
  ),
  workload: z.array(
    z.object({
      user_id: z.string(),
      display_name: z.string(),
      assigned: z.number(),
      in_progress: z.number(),
      awaiting: z.number(),
      resolved_30: z.number(),
    }),
  ),
  resolution: z.array(
    z.object({
      category_id: z.string(),
      category_name: z.string(),
      average_hours: z.number(),
      count: z.number(),
    }),
  ),
  composition: z.object({
    unassessed: z.number(),
    simple: z.number(),
    complex: z.number(),
  }),
  spikes: z.array(
    z.object({
      category_id: z.string(),
      category_name: z.string(),
      message: z.string(),
      count: z.number(),
      baseline: z.number(),
      detected_at: z.string(),
    }),
  ),
  upcoming_visits: z.array(ticketSummarySchema),
});

export const pageSchema = <T extends z.ZodType>(item: T) =>
  z.object({
    items: z.array(item),
    next_cursor: z.string().nullable(),
  });
