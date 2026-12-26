import { authCopy } from './copy';

export type PasswordRuleId = 'length' | 'lowercase' | 'uppercase' | 'number';

export interface PasswordRule {
  id: PasswordRuleId;
  label: string;
  met: boolean;
}

export function evaluatePassword(password: string): PasswordRule[] {
  return [
    {
      id: 'length',
      label: authCopy.password.rules.length,
      met: password.length >= 12 && password.length <= 128,
    },
    {
      id: 'lowercase',
      label: authCopy.password.rules.lowercase,
      met: /[a-z]/.test(password),
    },
    {
      id: 'uppercase',
      label: authCopy.password.rules.uppercase,
      met: /[A-Z]/.test(password),
    },
    {
      id: 'number',
      label: authCopy.password.rules.number,
      met: /[0-9]/.test(password),
    },
  ];
}

export function passwordScore(password: string): 0 | 1 | 2 | 3 | 4 {
  const met = evaluatePassword(password).filter((rule) => rule.met).length;
  if (met <= 0) return 0;
  if (met === 1) return 1;
  if (met === 2) return 2;
  if (met === 3) return 3;
  return 4;
}

export function passwordStrengthLabel(score: 0 | 1 | 2 | 3 | 4): string {
  return authCopy.password.strengthLevels[score];
}

export function normalizeMfaCode(input: string): string {
  return input.replace(/\D/g, '').slice(0, 6);
}
