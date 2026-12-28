export type DrawerCloseReason = 'dismiss' | 'navigation' | 'search';

export interface DrawerFocusTargets {
  menuButton: HTMLElement | null;
  main: HTMLElement | null;
}

/**
 * Chooses where focus goes after the drawer exits:
 * - dismissing without navigation returns to the menu button;
 * - navigating moves focus to the main region so the new page starts there;
 * - opening the search palette leaves focus management to the palette.
 */
export function drawerCloseFocusTarget(
  reason: DrawerCloseReason,
  targets: DrawerFocusTargets,
): HTMLElement | null {
  if (reason === 'navigation') {
    return targets.main;
  }
  if (reason === 'search') {
    return null;
  }
  return targets.menuButton;
}
