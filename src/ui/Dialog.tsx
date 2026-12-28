import * as DialogPrimitive from '@radix-ui/react-dialog';
import type { ReactNode, Ref } from 'react';
import { cn } from '../lib/cn';

export interface DialogProps {
  open: boolean;
  onOpenChange(open: boolean): void;
  title: string;
  description?: string;
  hideTitle?: boolean;
  className?: string;
  contentRef?: Ref<HTMLDivElement>;
  onOpenAutoFocus?: (event: Event) => void;
  onCloseAutoFocus?: (event: Event) => void;
  children: ReactNode;
}

/** Modal dialog with a scrim, focus trap, scroll lock and escape/outside dismissal. */
export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  hideTitle = false,
  className,
  contentRef,
  onOpenAutoFocus,
  onCloseAutoFocus,
  children,
}: DialogProps) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="shell-dialog-overlay" />
        <DialogPrimitive.Content
          ref={contentRef}
          aria-modal="true"
          aria-describedby={undefined}
          className={cn('shell-dialog-content', className)}
          onOpenAutoFocus={onOpenAutoFocus}
          onCloseAutoFocus={onCloseAutoFocus}
        >
          <DialogPrimitive.Title
            className={hideTitle ? 'sr-only' : 'text-base font-semibold text-primary'}
          >
            {title}
          </DialogPrimitive.Title>
          {description ? (
            <DialogPrimitive.Description className="mt-1 text-sm text-secondary">
              {description}
            </DialogPrimitive.Description>
          ) : null}
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
