import { Link } from 'react-router-dom';
import { Bell, BookOpen, Lock, LogOut, Palette, ShieldCheck, User } from 'lucide-react';
import type { Principal } from '../../domain';
import { getInitials } from '../../lib/format';
import {
  IconButton,
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
} from '../../ui';
import { accountCopy } from './copy';

export type DensityPreference = 'comfortable' | 'compact';

export interface AccountMenuProps {
  principal: Principal;
  open: boolean;
  onOpenChange(open: boolean): void;
  onCloseAutoFocus?: (event: Event) => void;
  density: DensityPreference;
  onDensityChange(density: DensityPreference): void;
  onSignOut(): void;
  demoMode: boolean;
  designSystem: boolean;
}

export function AccountMenu({
  principal,
  open,
  onOpenChange,
  onCloseAutoFocus,
  density,
  onDensityChange,
  onSignOut,
  demoMode,
  designSystem,
}: AccountMenuProps) {
  return (
    <Menu open={open} onOpenChange={onOpenChange}>
      <MenuTrigger asChild>
        <IconButton aria-label={accountCopy.triggerLabel} aria-haspopup="menu">
          <span
            aria-hidden="true"
            data-initials={getInitials(principal.displayName)}
            className="account-avatar flex size-8 items-center justify-center rounded-full bg-brand-bg text-xs font-semibold text-brand-fg"
          />
        </IconButton>
      </MenuTrigger>
      <MenuContent
        align="end"
        onCloseAutoFocus={onCloseAutoFocus}
        className="max-h-[var(--radix-dropdown-menu-content-available-height)] w-64 overflow-y-auto"
      >
        <MenuLabel className="flex flex-col gap-1 px-2 py-2">
          <span className="truncate text-sm font-semibold text-primary">
            {principal.displayName || accountCopy.identityFallbackName}
          </span>
          <span className="truncate text-xs font-normal text-secondary">{principal.email}</span>
          <span className="flex flex-wrap items-center gap-1 pt-1">
            <span className="text-xs font-normal text-tertiary">{accountCopy.rolesLabel}:</span>
            {principal.roles.map((role) => (
              <span
                key={role}
                className="rounded-sm border border-subtle bg-subtle px-1.5 py-0.5 text-xs font-medium text-secondary"
              >
                {accountCopy.roles[role] ?? role}
              </span>
            ))}
          </span>
        </MenuLabel>
        <MenuSeparator />
        <MenuItem asChild>
          <Link to="/account/profile">
            <User aria-hidden="true" className="size-4 text-secondary" />
            {accountCopy.items.profile}
          </Link>
        </MenuItem>
        <MenuItem asChild>
          <Link to="/account/security">
            <Lock aria-hidden="true" className="size-4 text-secondary" />
            {accountCopy.items.security}
          </Link>
        </MenuItem>
        <MenuItem asChild>
          <Link to="/account/notifications">
            <Bell aria-hidden="true" className="size-4 text-secondary" />
            {accountCopy.items.notificationPreferences}
          </Link>
        </MenuItem>
        {demoMode ? (
          <>
            <MenuSeparator />
            <MenuItem asChild>
              <Link to="/demo/stories">
                <BookOpen aria-hidden="true" className="size-4 text-secondary" />
                {accountCopy.items.demoStories}
              </Link>
            </MenuItem>
            <MenuItem asChild>
              <Link to="/demo">
                <Palette aria-hidden="true" className="size-4 text-secondary" />
                {accountCopy.items.demoLanding}
              </Link>
            </MenuItem>
          </>
        ) : null}
        {designSystem ? (
          <MenuItem asChild>
            <Link to="/design-system">
              <ShieldCheck aria-hidden="true" className="size-4 text-secondary" />
              {accountCopy.items.designSystem}
            </Link>
          </MenuItem>
        ) : null}
        <MenuSeparator />
        <MenuLabel>{accountCopy.density.label}</MenuLabel>
        <MenuRadioGroup
          value={density}
          onValueChange={(value) => {
            if (value === 'comfortable' || value === 'compact') {
              onDensityChange(value);
            }
          }}
        >
          <MenuRadioItem value="comfortable">{accountCopy.density.comfortable}</MenuRadioItem>
          <MenuRadioItem value="compact">{accountCopy.density.compact}</MenuRadioItem>
        </MenuRadioGroup>
        <MenuSeparator />
        <MenuItem
          className="text-danger-fg data-[highlighted]:bg-danger-bg"
          onSelect={() => {
            onOpenChange(false);
            onSignOut();
          }}
        >
          <LogOut aria-hidden="true" className="size-4" />
          {accountCopy.items.signOut}
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
