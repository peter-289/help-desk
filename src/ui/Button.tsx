import type { ButtonHTMLAttributes } from 'react';
import { cn } from '../lib/cn';

export type ButtonTone = 'neutral' | 'brand' | 'info' | 'success' | 'warning' | 'danger';
export type ButtonVariant = 'solid' | 'outline' | 'ghost';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: ButtonTone;
  variant?: ButtonVariant;
}

const toneClasses: Record<ButtonTone, Record<ButtonVariant, string>> = {
  neutral: {
    solid: 'bg-neutral-solid text-neutral-fg border border-neutral-border',
    outline: 'bg-transparent text-neutral-fg border border-neutral-border',
    ghost: 'bg-transparent text-neutral-fg border border-transparent',
  },
  brand: {
    solid: 'bg-brand-solid text-brand-fg border border-brand-border',
    outline: 'bg-transparent text-brand-fg border border-brand-border',
    ghost: 'bg-transparent text-brand-fg border border-transparent',
  },
  info: {
    solid: 'bg-info-solid text-info-fg border border-info-border',
    outline: 'bg-transparent text-info-fg border border-info-border',
    ghost: 'bg-transparent text-info-fg border border-transparent',
  },
  success: {
    solid: 'bg-success-solid text-success-fg border border-success-border',
    outline: 'bg-transparent text-success-fg border border-success-border',
    ghost: 'bg-transparent text-success-fg border border-transparent',
  },
  warning: {
    solid: 'bg-warning-solid text-warning-fg border border-warning-border',
    outline: 'bg-transparent text-warning-fg border border-warning-border',
    ghost: 'bg-transparent text-warning-fg border border-transparent',
  },
  danger: {
    solid: 'bg-danger-solid text-danger-fg border border-danger-border',
    outline: 'bg-transparent text-danger-fg border border-danger-border',
    ghost: 'bg-transparent text-danger-fg border border-transparent',
  },
};

export function Button({
  tone = 'neutral',
  variant = 'solid',
  className,
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center rounded-md px-3 py-2 text-sm font-medium transition-colors',
        toneClasses[tone][variant],
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
