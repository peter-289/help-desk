import type { ReactNode } from 'react';
import { cn } from '../../../lib/cn';

export type AlertTone = 'error' | 'success' | 'warning' | 'info';

const toneClasses: Record<AlertTone, string> = {
  error: 'border-danger-border bg-danger-bg text-danger-fg',
  success: 'border-success-border bg-success-bg text-success-fg',
  warning: 'border-warning-border bg-warning-bg text-warning-fg',
  info: 'border-info-border bg-info-bg text-info-fg',
};

export function AuthAlert({
  tone = 'info',
  children,
  className,
}: {
  tone?: AlertTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn('rounded-md border px-3 py-2 text-sm', toneClasses[tone], className)}
    >
      {children}
    </div>
  );
}
