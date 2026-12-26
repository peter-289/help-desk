import { z } from 'zod';
import {
  emailSchema,
  forgotPasswordSchema,
  loginSchema,
  mfaCodeSchema,
  passwordSchema,
  registerSchema,
} from '../../domain';

export {
  emailSchema,
  forgotPasswordSchema,
  loginSchema,
  mfaCodeSchema,
  passwordSchema,
  registerSchema,
};

export const resetPasswordFormSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string().min(1).max(128),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

export const mfaFormSchema = z.object({
  code: mfaCodeSchema,
});

export const resendVerificationSchema = z.object({
  email: emailSchema,
});

export type LoginFormValues = z.infer<typeof loginSchema>;
export type RegisterFormValues = z.infer<typeof registerSchema>;
export type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordFormValues = z.infer<typeof resetPasswordFormSchema>;
export type MfaFormValues = z.infer<typeof mfaFormSchema>;
export type ResendVerificationValues = z.infer<typeof resendVerificationSchema>;
