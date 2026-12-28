import { describe, expect, it } from 'vitest';
import { drawerCloseFocusTarget } from './focus';

describe('drawer close focus restoration', () => {
  const menuButton = document.createElement('button');
  const main = document.createElement('main');

  it('returns focus to the menu button when dismissed without navigation', () => {
    expect(drawerCloseFocusTarget('dismiss', { menuButton, main })).toBe(menuButton);
  });

  it('moves focus to the main region when closed by navigation', () => {
    expect(drawerCloseFocusTarget('navigation', { menuButton, main })).toBe(main);
  });

  it('leaves focus alone when the search palette takes over', () => {
    expect(drawerCloseFocusTarget('search', { menuButton, main })).toBeNull();
  });

  it('handles missing targets safely', () => {
    expect(drawerCloseFocusTarget('dismiss', { menuButton: null, main })).toBeNull();
    expect(drawerCloseFocusTarget('navigation', { menuButton, main: null })).toBeNull();
  });
});
