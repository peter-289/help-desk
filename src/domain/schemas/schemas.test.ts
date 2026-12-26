import { describe, expect, it } from 'vitest';
import {
  attachmentLimits,
  attachmentNameSchema,
  cancelTicketSchema,
  classifySchema,
  commentSchema,
  createTicketSchema,
  displayNameSchema,
  emailSchema,
  loginSchema,
  mfaCodeSchema,
  passwordSchema,
  prioritySchema,
  registerSchema,
  resetPasswordSchema,
  solutionStepInstructionSchema,
  solutionStepsSchema,
  ticketDescriptionSchema,
  ticketFilterSchema,
  ticketTitleSchema,
  validateAttachment,
} from './index';

describe('domain validation schemas', () => {
  it('enforces ticket title length 3 to 200', () => {
    expect(ticketTitleSchema.safeParse('ab').success).toBe(false);
    expect(ticketTitleSchema.safeParse('abc').success).toBe(true);
    expect(ticketTitleSchema.safeParse('a'.repeat(200)).success).toBe(true);
    expect(ticketTitleSchema.safeParse('a'.repeat(201)).success).toBe(false);
  });

  it('enforces description 1 to 10000', () => {
    expect(ticketDescriptionSchema.safeParse('').success).toBe(false);
    expect(ticketDescriptionSchema.safeParse('a'.repeat(10000)).success).toBe(true);
    expect(ticketDescriptionSchema.safeParse('a'.repeat(10001)).success).toBe(false);
  });

  it('enforces comment 1 to 5000', () => {
    expect(commentSchema.safeParse('').success).toBe(false);
    expect(commentSchema.safeParse('a'.repeat(5000)).success).toBe(true);
    expect(commentSchema.safeParse('a'.repeat(5001)).success).toBe(false);
  });

  it('enforces display name 1 to 120', () => {
    expect(displayNameSchema.safeParse('').success).toBe(false);
    expect(displayNameSchema.safeParse('a'.repeat(121)).success).toBe(false);
    expect(displayNameSchema.safeParse('Ada Lovelace').success).toBe(true);
  });

  it('enforces password 12 to 128 with complexity', () => {
    expect(passwordSchema.safeParse('short').success).toBe(false);
    expect(passwordSchema.safeParse('alllowercase1').success).toBe(false);
    expect(passwordSchema.safeParse('ALLUPPERCASE1').success).toBe(false);
    expect(passwordSchema.safeParse('NoNumbersHere!').success).toBe(false);
    expect(passwordSchema.safeParse('GoodPassword1').success).toBe(true);
    expect(passwordSchema.safeParse(`Aa1${'x'.repeat(126)}`).success).toBe(false);
  });

  it('enforces email at most 254', () => {
    expect(emailSchema.safeParse('not-an-email').success).toBe(false);
    expect(emailSchema.safeParse(`${'a'.repeat(250)}@x.io`).success).toBe(false);
    expect(emailSchema.safeParse('user@demo.example').success).toBe(true);
  });

  it('enforces solution step instruction 1 to 4000 and 1 to 50 steps', () => {
    expect(solutionStepInstructionSchema.safeParse('').success).toBe(false);
    expect(solutionStepInstructionSchema.safeParse('a'.repeat(4000)).success).toBe(true);
    expect(solutionStepInstructionSchema.safeParse('a'.repeat(4001)).success).toBe(false);
    expect(solutionStepsSchema.safeParse([]).success).toBe(false);
    expect(solutionStepsSchema.safeParse(Array.from({ length: 50 }, () => 'Step')).success).toBe(true);
    expect(solutionStepsSchema.safeParse(Array.from({ length: 51 }, () => 'Step')).success).toBe(false);
  });

  it('rejects attachment names with path separators and names over 255', () => {
    expect(attachmentNameSchema.safeParse('report.pdf').success).toBe(true);
    expect(attachmentNameSchema.safeParse('../secret.txt').success).toBe(false);
    expect(attachmentNameSchema.safeParse('folder\\file.txt').success).toBe(false);
    expect(attachmentNameSchema.safeParse(`${'a'.repeat(252)}.txt`).success).toBe(false);
  });

  it('validates priorities and MFA codes', () => {
    expect(prioritySchema.safeParse(1).success).toBe(true);
    expect(prioritySchema.safeParse(5).success).toBe(false);
    expect(mfaCodeSchema.safeParse('123456').success).toBe(true);
    expect(mfaCodeSchema.safeParse('12345').success).toBe(false);
    expect(mfaCodeSchema.safeParse('abcdef').success).toBe(false);
  });

  it('validates login, register, reset and ticket creation form schemas', () => {
    expect(loginSchema.safeParse({ email: 'a@b.co', password: 'x' }).success).toBe(true);
    const registration = {
      displayName: 'Jane Doe',
      email: 'jane@demo.example',
      department: 'Finance',
      password: 'GoodPassword1',
      confirmPassword: 'GoodPassword1',
    };
    expect(registerSchema.safeParse(registration).success).toBe(true);
    if (registerSchema.safeParse({ ...registration, confirmPassword: 'OtherPassword1' }).success === false) {
      const failed = registerSchema.safeParse({ ...registration, confirmPassword: 'OtherPassword1' });
      expect(failed.error?.issues[0]?.path).toEqual(['confirmPassword']);
    } else {
      throw new Error('Expected mismatched passwords to fail');
    }
    expect(
      resetPasswordSchema.safeParse({
        token: 'reset-token-1234',
        password: 'GoodPassword1',
        confirmPassword: 'GoodPassword1',
      }).success,
    ).toBe(true);
    expect(
      createTicketSchema.safeParse({
        categoryId: 'cat-1',
        title: 'Printer jam',
        description: 'Paper stuck',
        priority: 3,
      }).success,
    ).toBe(true);
    expect(classifySchema.safeParse({ complexity: 'unassessed', categoryId: 'cat-1' }).success).toBe(false);
    expect(cancelTicketSchema.safeParse({ reason: '' }).success).toBe(false);
  });

  it('parses ticket filter defaults and rejects bad values', () => {
    const parsed = ticketFilterSchema.parse({});
    expect(parsed).toEqual({ status: 'all', q: '', priority: 'all', categoryId: 'all', sort: 'updated' });
    expect(ticketFilterSchema.safeParse({ status: 'bogus' }).success).toBe(false);
    expect(ticketFilterSchema.safeParse({ priority: '9' }).success).toBe(false);
  });

  it('validates attachment constraints before upload', () => {
    expect(attachmentLimits.maxBytes).toBe(100 * 1024 * 1024);
    expect(validateAttachment({ name: 'photo.png', size: 100, type: 'image/png' })).toBeNull();
    expect(validateAttachment({ name: '../bad.png', size: 100, type: 'image/png' })).toContain(
      'path separators',
    );
    expect(validateAttachment({ name: 'empty.png', size: 0, type: 'image/png' })).toContain('empty');
    expect(
      validateAttachment({ name: 'huge.zip', size: 100 * 1024 * 1024 + 1, type: 'application/zip' }),
    ).toContain('100 MB');
    expect(validateAttachment({ name: 'script.exe', size: 100, type: 'application/x-msdownload' })).toContain(
      'not allowed',
    );
  });
});
