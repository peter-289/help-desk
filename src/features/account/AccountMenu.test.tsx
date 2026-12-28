import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { resolvePermissions, type Principal, type Role, type UserId } from '../../domain';
import { AccountMenu, type DensityPreference } from './AccountMenu';

function principalWith(roles: Role[]): Principal {
  return {
    userId: 'user-1' as UserId,
    email: 'wanjiru.mwangi@demo.example',
    displayName: 'Wanjiru Mwangi',
    roles,
    permissions: resolvePermissions(roles),
    mfaEnabled: false,
    mfaVerifiedAt: null,
    emailVerified: true,
    timezone: 'Africa/Nairobi',
  };
}

function AccountHarness({
  roles,
  onSignOut = vi.fn(),
  onDensityChange = vi.fn(),
}: {
  roles: Role[];
  onSignOut?: () => void;
  onDensityChange?: (density: DensityPreference) => void;
}) {
  const [open, setOpen] = useState(false);
  const [density, setDensity] = useState<DensityPreference>('comfortable');
  return (
    <MemoryRouter>
      <AccountMenu
        principal={principalWith(roles)}
        open={open}
        onOpenChange={setOpen}
        density={density}
        onDensityChange={(next) => {
          setDensity(next);
          onDensityChange(next);
        }}
        onSignOut={onSignOut}
        demoMode
        designSystem={false}
      />
    </MemoryRouter>
  );
}

describe('AccountMenu', () => {
  it('shows the identity block, read-only role badges and the preserved actions', async () => {
    const user = userEvent.setup();
    render(<AccountHarness roles={['requester']} />);
    await user.click(screen.getByRole('button', { name: 'Account menu' }));
    const menu = await screen.findByRole('menu');
    expect(within(menu).getByText('Wanjiru Mwangi')).toBeInTheDocument();
    expect(within(menu).getByText('wanjiru.mwangi@demo.example')).toBeInTheDocument();
    expect(within(menu).getByText('Requester')).toBeInTheDocument();
    expect(within(menu).getByRole('menuitem', { name: 'Profile' })).toHaveAttribute(
      'href',
      '/account/profile',
    );
    expect(within(menu).getByRole('menuitem', { name: 'Security' })).toHaveAttribute(
      'href',
      '/account/security',
    );
    expect(
      within(menu).getByRole('menuitem', { name: 'Notification preferences' }),
    ).toHaveAttribute('href', '/account/notifications');
    expect(within(menu).getByRole('menuitem', { name: 'Sign out' })).toBeInTheDocument();
  });

  it.each([[['requester']], [['helper']], [['admin']]] as const)(
    'has no theme, role or persona switching entries for %s',
    async (roles) => {
      const user = userEvent.setup();
      render(<AccountHarness roles={[...roles]} />);
      await user.click(screen.getByRole('button', { name: 'Account menu' }));
      const menu = await screen.findByRole('menu');
      expect(within(menu).queryByRole('combobox')).not.toBeInTheDocument();
      expect(within(menu).queryByRole('option')).not.toBeInTheDocument();
      expect(
        within(menu).queryByRole('menuitemradio', { name: /theme|light|dark|system/i }),
      ).not.toBeInTheDocument();
      expect(within(menu).queryByText(/persona/i)).not.toBeInTheDocument();
      expect(within(menu).queryByText(/view as/i)).not.toBeInTheDocument();
      expect(within(menu).queryByText(/switch/i)).not.toBeInTheDocument();
    },
  );

  it('still changes density and signs out', async () => {
    const user = userEvent.setup();
    const onDensityChange = vi.fn();
    const onSignOut = vi.fn();
    render(
      <AccountHarness
        roles={['requester']}
        onDensityChange={onDensityChange}
        onSignOut={onSignOut}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Account menu' }));
    await user.click(await screen.findByRole('menuitemradio', { name: 'Compact' }));
    expect(onDensityChange).toHaveBeenCalledWith('compact');

    await user.click(screen.getByRole('button', { name: 'Account menu' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Sign out' }));
    await waitFor(() => expect(onSignOut).toHaveBeenCalledTimes(1));
  });
});
