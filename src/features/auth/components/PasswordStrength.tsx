import { Check, X } from 'lucide-react';
import { cn } from '../../../lib/cn';
import { authCopy } from '../copy';
import { evaluatePassword, passwordScore, passwordStrengthLabel } from '../password';

const barTone: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'bg-subtle',
  1: 'bg-danger-solid',
  2: 'bg-warning-solid',
  3: 'bg-info-solid',
  4: 'bg-success-solid',
};

export function PasswordStrength({ password }: { password: string }) {
  const rules = evaluatePassword(password);
  const score = passwordScore(password);
  return (
    <div className="space-y-2 rounded-md border border-subtle bg-surface p-3" aria-live="polite">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-primary">{authCopy.password.strengthLabel}</span>
        <span className="text-secondary">{passwordStrengthLabel(score)}</span>
      </div>
      <div
        role="meter"
        aria-label={authCopy.password.strengthLabel}
        aria-valuemin={0}
        aria-valuemax={4}
        aria-valuenow={score}
        className="h-2 w-full overflow-hidden rounded-sm bg-subtle"
      >
        <div
          className={cn('h-full transition-all duration-150 ease-out', barTone[score])}
          style={{ width: `${(score / 4) * 100}%` }}
        />
      </div>
      <ul className="grid gap-1 text-xs" aria-label={authCopy.password.requirementsHeading}>
        {rules.map((rule) => (
          <li
            key={rule.id}
            className={cn(
              'flex items-center gap-2',
              rule.met ? 'text-success-fg' : 'text-secondary',
            )}
          >
            {rule.met ? (
              <Check aria-hidden="true" className="size-3.5 shrink-0" />
            ) : (
              <X aria-hidden="true" className="size-3.5 shrink-0" />
            )}
            <span>{rule.label}</span>
            <span className="sr-only">
              {' '}
              — {rule.met ? authCopy.password.met : authCopy.password.notMet}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
