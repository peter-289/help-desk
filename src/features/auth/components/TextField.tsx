import type { InputHTMLAttributes, ReactNode, Ref } from 'react';
import { cn } from '../../../lib/cn';

export const inputClassName =
  'w-full rounded-md border border-default bg-canvas px-3 py-2 text-sm text-primary placeholder:text-tertiary read-only:bg-subtle disabled:cursor-not-allowed disabled:bg-subtle disabled:text-disabled';

interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: string;
  error?: string | undefined;
  hint?: string | undefined;
  labelAction?: ReactNode;
  ref?: Ref<HTMLInputElement> | undefined;
}

export function TextField({
  id,
  label,
  error,
  hint,
  labelAction,
  className,
  ref,
  ...props
}: TextFieldProps) {
  const describedBy = [error ? `${id}-error` : null, hint ? `${id}-hint` : null]
    .filter((value): value is string => value !== null)
    .join(' ');
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium text-primary">
          {label}
        </label>
        {labelAction}
      </div>
      <input
        id={id}
        ref={ref}
        className={cn(inputClassName, error ? 'border-danger-border' : '', className)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        {...props}
      />
      {hint ? (
        <p id={`${id}-hint`} className="text-xs text-secondary">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs font-medium text-danger-fg">
          {error}
        </p>
      ) : null}
    </div>
  );
}
