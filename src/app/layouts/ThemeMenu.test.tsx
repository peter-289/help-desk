import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ThemeProvider } from '../providers/ThemeProvider';
import { ThemeMenu } from './ThemeMenu';

function ThemeHarness() {
  const [open, setOpen] = useState(false);
  return (
    <ThemeProvider>
      <ThemeMenu open={open} onOpenChange={setOpen} />
    </ThemeProvider>
  );
}

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
});

afterEach(() => {
  window.localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
});

describe('ThemeMenu', () => {
  it('offers Light, Dark and System as a menu radio group', async () => {
    const user = userEvent.setup();
    render(<ThemeHarness />);
    const trigger = screen.getByRole('button', { name: 'Theme' });
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
    await user.click(trigger);
    const options = await screen.findAllByRole('menuitemradio');
    expect(options.map((option) => option.textContent?.trim())).toEqual([
      'Light',
      'Dark',
      'System',
    ]);
    expect(screen.getByRole('menuitemradio', { name: 'System' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  it('applies the selected theme to the document and persists the preference', async () => {
    const user = userEvent.setup();
    render(<ThemeHarness />);
    await waitFor(() => expect(document.documentElement).toHaveAttribute('data-theme', 'light'));

    await user.click(screen.getByRole('button', { name: 'Theme' }));
    await user.click(await screen.findByRole('menuitemradio', { name: 'Dark' }));
    await waitFor(() => expect(document.documentElement).toHaveAttribute('data-theme', 'dark'));
    expect(window.localStorage.getItem('helpdesk-theme')).toBe('dark');

    await user.click(screen.getByRole('button', { name: 'Theme' }));
    expect(await screen.findByRole('menuitemradio', { name: 'Dark' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await user.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.queryByRole('menuitemradio', { name: 'Dark' })).not.toBeInTheDocument(),
    );
  });

  it('restores the persisted theme preference on mount', async () => {
    window.localStorage.setItem('helpdesk-theme', 'dark');
    render(<ThemeHarness />);
    await waitFor(() => expect(document.documentElement).toHaveAttribute('data-theme', 'dark'));
  });
});
