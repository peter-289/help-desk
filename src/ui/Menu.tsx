import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { Check } from 'lucide-react';
import type { ComponentProps, ComponentPropsWithoutRef, ReactNode } from 'react';
import { cn } from '../lib/cn';

/**
 * Non-modal by default so the other header controls stay clickable while a
 * menu is open; opening one menu closes its sibling through controlled state.
 */
export function Menu({ modal = false, ...props }: ComponentProps<typeof DropdownMenu.Root>) {
  return <DropdownMenu.Root modal={modal} {...props} />;
}
export const MenuTrigger = DropdownMenu.Trigger;
export const MenuGroup = DropdownMenu.Group;
export const MenuRadioGroup = DropdownMenu.RadioGroup;
export const MenuItemIndicator = DropdownMenu.ItemIndicator;

type MenuContentProps = ComponentPropsWithoutRef<typeof DropdownMenu.Content>;

export function MenuContent({
  className,
  align = 'end',
  sideOffset = 6,
  collisionPadding = 8,
  ...props
}: MenuContentProps) {
  return (
    <DropdownMenu.Portal>
      <DropdownMenu.Content
        align={align}
        sideOffset={sideOffset}
        collisionPadding={collisionPadding}
        className={cn(
          'z-[var(--z-popover)] min-w-48 rounded-md border border-default bg-overlay p-1 text-primary shadow-lg',
          className,
        )}
        {...props}
      />
    </DropdownMenu.Portal>
  );
}

type MenuItemProps = ComponentPropsWithoutRef<typeof DropdownMenu.Item>;

export function MenuItem({ className, ...props }: MenuItemProps) {
  return (
    <DropdownMenu.Item
      className={cn(
        'flex cursor-pointer select-none items-center gap-2 rounded-sm px-2 py-2 text-sm text-primary outline-none data-[disabled]:pointer-events-none data-[disabled]:text-disabled data-[highlighted]:bg-subtle',
        className,
      )}
      {...props}
    />
  );
}

type MenuRadioItemProps = ComponentPropsWithoutRef<typeof DropdownMenu.RadioItem>;

export function MenuRadioItem({ className, children, ...props }: MenuRadioItemProps) {
  return (
    <DropdownMenu.RadioItem
      className={cn(
        'flex cursor-pointer select-none items-center gap-2 rounded-sm px-2 py-2 text-sm text-primary outline-none data-[disabled]:pointer-events-none data-[disabled]:text-disabled data-[highlighted]:bg-subtle',
        className,
      )}
      {...props}
    >
      <span className="flex size-4 shrink-0 items-center justify-center">
        <DropdownMenu.ItemIndicator>
          <Check aria-hidden="true" className="size-4" />
        </DropdownMenu.ItemIndicator>
      </span>
      <span className="flex-1">{children}</span>
    </DropdownMenu.RadioItem>
  );
}

export function MenuLabel({
  className,
  children,
  ...props
}: ComponentPropsWithoutRef<typeof DropdownMenu.Label> & { children: ReactNode }) {
  return (
    <DropdownMenu.Label
      className={cn('px-2 py-1.5 text-xs font-medium text-secondary', className)}
      {...props}
    >
      {children}
    </DropdownMenu.Label>
  );
}

export function MenuSeparator({
  className,
  ...props
}: ComponentPropsWithoutRef<typeof DropdownMenu.Separator>) {
  return (
    <DropdownMenu.Separator className={cn('-mx-1 my-1 h-px bg-subtle', className)} {...props} />
  );
}
