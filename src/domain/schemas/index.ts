import { z } from 'zod';

export const ticketTitleSchema = z.string().min(3).max(200);
export const ticketDescriptionSchema = z.string().min(1).max(10000);
export const commentSchema = z.string().min(1).max(5000);
export const displayNameSchema = z.string().min(1).max(120);
export const passwordSchema = z.string().min(12).max(128);
export const emailSchema = z.string().email().max(254);
export const solutionStepInstructionSchema = z.string().min(1).max(4000);
export const solutionStepsSchema = z.array(solutionStepInstructionSchema).min(1).max(50);
export const attachmentNameSchema = z
  .string()
  .min(1)
  .max(255)
  .refine((value) => !/[\\/]/.test(value), {
    message: 'Attachment name must not contain path separators',
  });
