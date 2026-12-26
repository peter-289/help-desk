import { z } from 'zod';

export const ticketTitleSchema = z.string().trim().min(3).max(200);
export const ticketDescriptionSchema = z.string().trim().min(1).max(10000);
export const commentSchema = z.string().trim().min(1).max(5000);
export const displayNameSchema = z.string().trim().min(1).max(120);
export const passwordSchema = z
  .string()
  .min(12)
  .max(128)
  .refine((value) => /[a-z]/.test(value), {
    message: 'Password must include a lowercase letter',
  })
  .refine((value) => /[A-Z]/.test(value), {
    message: 'Password must include an uppercase letter',
  })
  .refine((value) => /[0-9]/.test(value), { message: 'Password must include a number' });
export const emailSchema = z.string().trim().email().max(254);
export const solutionStepInstructionSchema = z.string().trim().min(1).max(4000);
export const solutionStepsSchema = z.array(solutionStepInstructionSchema).min(1).max(50);
export const attachmentNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(255)
  .refine((value) => !/[\\/]/.test(value), {
    message: 'Attachment name must not contain path separators',
  });

export const prioritySchema = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]);
export const complexitySchema = z.enum(['unassessed', 'simple', 'complex']);
export const roleSchema = z.enum(['requester', 'helper', 'admin']);
export const ticketStatusSchema = z.enum([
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

export const mfaCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'Enter the 6-digit code');

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
});

export const registerSchema = z
  .object({
    displayName: displayNameSchema,
    email: emailSchema,
    department: z.string().trim().min(1).max(120),
    password: passwordSchema,
    confirmPassword: z.string().min(1).max(128),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z
  .object({
    token: z.string().min(8).max(256),
    password: passwordSchema,
    confirmPassword: z.string().min(1).max(128),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: passwordSchema,
    confirmPassword: z.string().min(1).max(128),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

export const createTicketSchema = z.object({
  categoryId: z.string().min(1),
  title: ticketTitleSchema,
  description: ticketDescriptionSchema,
  priority: prioritySchema,
  attachmentNames: z.array(attachmentNameSchema).max(10).optional(),
});

export const ticketFilterSchema = z.object({
  status: z.union([ticketStatusSchema, z.literal('all')]).default('all'),
  q: z.string().trim().max(200).default(''),
  priority: z.union([prioritySchema, z.literal('all')]).default('all'),
  categoryId: z.string().default('all'),
  cursor: z.string().max(512).optional(),
  sort: z.enum(['updated', 'priority', 'created']).default('updated'),
});

export const classifySchema = z.object({
  complexity: z.enum(['simple', 'complex']),
  categoryId: z.string().min(1),
});

export const solutionSchema = z.object({
  steps: solutionStepsSchema,
});

export const slotSchema = z.object({
  start: z.string().min(1),
  end: z.string().min(1),
});

export const proposeSlotsSchema = z.object({
  slots: z.array(slotSchema).min(1).max(3),
});

export const outcomeSchema = z.object({
  outcome: z.enum(['completed', 'no_show']),
  note: z.string().trim().max(2000).optional(),
});

export const cancelTicketSchema = z.object({
  reason: z.string().trim().min(3).max(1000),
});

export const linkTicketSchema = z.object({
  parentTicketId: z.string().min(1),
});

export const profileSchema = z.object({
  displayName: displayNameSchema,
  department: z.string().trim().min(1).max(120),
  timezone: z.string().min(1).max(80),
});

export const notificationPreferencesSchema = z.object({
  emailUpdates: z.boolean(),
  inAppUpdates: z.boolean(),
  appointmentReminders: z.boolean(),
});

export const categoryFormSchema = z.object({
  name: z.string().trim().min(1).max(80),
  parentId: z.string().nullable(),
});

export const roleAssignmentSchema = z.object({
  roles: z.array(roleSchema).min(1),
});

export const attachmentLimits = {
  maxBytes: 100 * 1024 * 1024,
  maxPerTicket: 10,
  allowedMimeTypes: [
    'image/png',
    'image/jpeg',
    'image/gif',
    'image/webp',
    'application/pdf',
    'text/plain',
    'text/csv',
    'application/zip',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ],
} as const;

export function validateAttachment(file: { name: string; size: number; type: string }): string | null {
  const nameResult = attachmentNameSchema.safeParse(file.name);
  if (!nameResult.success) {
    return nameResult.error.issues[0]?.message ?? 'Invalid attachment name';
  }
  if (file.size <= 0) {
    return 'Attachment must not be empty';
  }
  if (file.size > attachmentLimits.maxBytes) {
    return 'Attachment exceeds the 100 MB limit';
  }
  if (
    !attachmentLimits.allowedMimeTypes.includes(
      file.type as (typeof attachmentLimits.allowedMimeTypes)[number],
    )
  ) {
    return 'This file type is not allowed';
  }
  return null;
}
