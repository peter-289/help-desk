import * as DialogPrimitive from '@radix-ui/react-dialog';
import type { ReactNode, Ref } from 'react';
import { cn } from '../lib/cn';

export interface DrawerProps {
  open: boolean;
  onOpenChange(open: boolean): void;
  title: string;
  contentId?: string;
  side?: 'left';
  className?: string;
  contentRef?: Ref<HTMLDivElement>;
  onOpenAutoFocus?: (event: Event) => void;
  onCloseAutoFocus?: (event: Event) => void;
  trigger?: ReactNode;
  children: ReactNode;
}

/**
 * Modal slide-in drawer built on Radix Dialog. It provides the dialog role,
 * modal semantics, focus trap, scroll lock and sibling inerting. Motion lives
 * on the CSS classes keyed on data-state.
 */
export function Drawer({
  open,
  onOpenChange,
  title,
  contentId,
  side = 'left',
  className,
  contentRef,
  onOpenAutoFocus,
  onCloseAutoFocus,
  trigger,
  children,
}: DrawerProps) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      {trigger ? <DialogPrimitive.Trigger asChild>{trigger}</DialogPrimitive.Trigger> : null}
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="shell-drawer-overlay" />
        <DialogPrimitive.Content
          ref={contentRef}
          id={contentId}
          data-side={side}
          aria-modal="true"
          aria-describedby={undefined}
          className={cn('shell-drawer-panel', className)}
          onOpenAutoFocus={onOpenAutoFocus}
          onCloseAutoFocus={onCloseAutoFocus}
        >
          <DialogPrimitive.Title className="sr-only">{title}</DialogPrimitive.Title>
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
