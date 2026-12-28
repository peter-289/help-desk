import type { ButtonHTMLAttributes, Ref } from 'react';
import { cn } from '../lib/cn';

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Accessible name is required because icon-only controls have no visible label. */
  'aria-label': string;
  variant?: 'ghost' | 'outline' | 'subtle';
  ref?: Ref<HTMLButtonElement> | undefined;
}

const variantClasses: Record<NonNullable<IconButtonProps['variant']>, string> = {
  ghost: 'border-transparent bg-transparent text-primary hover:bg-subtle',
  outline: 'border border-default bg-canvas text-primary hover:bg-subtle',
  subtle: 'border-transparent bg-subtle text-primary hover:bg-canvas',
};

/** 40px icon-only button with a visible focus ring and required accessible name. */
export function IconButton({
  variant = 'ghost',
  className,
  type = 'button',
  ref,
  ...props
}: IconButtonProps) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        'inline-flex size-10 shrink-0 items-center justify-center rounded-md border',
        variantClasses[variant],
        className,
      )}
      {...props}
    />
  );
}
