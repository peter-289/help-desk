import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { resolvePermissions, type Role } from '../../domain';
import { getNavItems } from '../navigation';
import { NavDrawer } from './NavDrawer';

const flags = { designSystem: true, demoMode: true };

function itemsFor(role: Role) {
  return getNavItems({ roles: [role], permissions: resolvePermissions([role]) }, flags);
}

function renderDrawer(
  role: Role,
  options: { open?: boolean; route?: string; onSearch?: () => void; onNavigate?: () => void } = {},
) {
  const onSearch = options.onSearch ?? vi.fn();
  const onNavigate = options.onNavigate ?? vi.fn();
  const onOpenChange = vi.fn();
  const onCloseAutoFocus = vi.fn();
  const result = render(
    <MemoryRouter initialEntries={[options.route ?? '/']}>
      <NavDrawer
        open={options.open ?? true}
        onOpenChange={onOpenChange}
        items={itemsFor(role)}
        onSearch={onSearch}
        onNavigate={onNavigate}
        onCloseAutoFocus={onCloseAutoFocus}
      />
    </MemoryRouter>,
  );
  return { ...result, onSearch, onNavigate, onOpenChange, onCloseAutoFocus };
}

describe('NavDrawer', () => {
  it('does not render the dialog or navigation landmark while closed', () => {
    renderDrawer('requester', { open: false });
    expect(screen.queryByRole('dialog', { name: 'Main menu' })).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument();
  });

  it.each([
    ['requester', ['New ticket', 'Home', 'My tickets', 'Appointments']],
    ['helper', ['My tickets', 'Queue', 'Schedule']],
    ['admin', ['Overview', 'All tickets', 'Users', 'Categories', 'Audit']],
  ] as const)('renders the permission-gated items for %s', (role, expected) => {
    renderDrawer(role);
    const dialog = screen.getByRole('dialog', { name: 'Main menu' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    const nav = within(dialog).getByRole('navigation', { name: 'Main' });
    const links = within(nav)
      .getAllByRole('link')
      .map((link) => link.textContent?.trim());
    expect(links).toEqual([...expected]);
    expect(within(nav).getByRole('button', { name: /Search/i })).toBeInTheDocument();
  });

  it('puts New ticket first for requesters and labels at most two sections', () => {
    renderDrawer('requester');
    const nav = screen.getByRole('navigation', { name: 'Main' });
    const links = within(nav).getAllByRole('link');
    expect(links[0]).toHaveTextContent('New ticket');
    expect(within(nav).getByText('Quick actions')).toBeInTheDocument();
    expect(within(nav).getByText('Navigation')).toBeInTheDocument();
  });

  it('marks the active item with aria-current and moves focus into the panel', async () => {
    renderDrawer('requester', { route: '/tickets' });
    const active = screen.getByRole('link', { name: 'My tickets' });
    expect(active).toHaveAttribute('aria-current', 'page');
    await waitFor(() => expect(active).toHaveFocus());
  });

  it('wires search, navigation and close actions', async () => {
    const user = userEvent.setup();
    const { onSearch, onNavigate, onOpenChange } = renderDrawer('requester');
    await user.click(screen.getByRole('button', { name: /Search/i }));
    expect(onSearch).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('link', { name: 'Appointments' }));
    expect(onNavigate).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Close menu' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('does not expose sign-out or profile items in the drawer', () => {
    renderDrawer('requester');
    expect(screen.queryByRole('link', { name: /profile/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /sign out/i })).not.toBeInTheDocument();
  });
});
