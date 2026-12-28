import type { Dispatch, RefObject, SetStateAction } from 'react';
import { LifeBuoy } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Principal } from '../../domain';
import { AccountMenu, type DensityPreference } from '../../features/account';
import { NotificationsMenu } from '../../features/notifications';
import { brand } from '../config/brand';
import { MenuButton } from './MenuButton';
import { ThemeMenu } from './ThemeMenu';

export type HeaderMenu = 'theme' | 'notifications' | 'account' | null;

export interface AppHeaderProps {
  principal: Principal;
  homePath: string;
  menuButtonRef: RefObject<HTMLButtonElement | null>;
  drawerOpen: boolean;
  drawerId: string;
  onOpenMenu(): void;
  headerMenu: HeaderMenu;
  onHeaderMenuChange: Dispatch<SetStateAction<HeaderMenu>>;
  density: DensityPreference;
  onDensityChange(density: DensityPreference): void;
  onSignOut(): void;
  demoMode: boolean;
  designSystem: boolean;
}

export function AppHeader({
  principal,
  homePath,
  menuButtonRef,
  drawerOpen,
  drawerId,
  onOpenMenu,
  headerMenu,
  onHeaderMenuChange,
  density,
  onDensityChange,
  onSignOut,
  demoMode,
  designSystem,
}: AppHeaderProps) {
  const setMenuOpen = (name: Exclude<HeaderMenu, null>, open: boolean) => {
    onHeaderMenuChange((current) => (open ? name : current === name ? null : current));
  };

  // When one header menu replaces another, keep focus in the newly opened menu
  // instead of letting the closing menu restore focus to its own trigger.
  const guardCloseFocus = (name: Exclude<HeaderMenu, null>) => (event: Event) => {
    if (headerMenu !== null && headerMenu !== name) {
      event.preventDefault();
    }
  };

  return (
    <header className="app-header">
      <div className="flex min-w-0 items-center gap-2">
        <MenuButton
          buttonRef={menuButtonRef}
          expanded={drawerOpen}
          controlsId={drawerId}
          onClick={onOpenMenu}
        />
        <Link
          to={homePath}
          aria-label={brand.name}
          className="inline-flex min-w-0 items-center gap-2 rounded-md px-1 text-primary hover:text-link"
        >
          <span
            aria-hidden="true"
            className="flex size-7 shrink-0 items-center justify-center rounded-md bg-brand-solid text-inverse"
          >
            <LifeBuoy className="size-4" />
          </span>
          <span
            aria-hidden="true"
            className="hidden truncate text-base font-semibold min-[480px]:inline"
          >
            {brand.name}
          </span>
        </Link>
      </div>

      <div className="app-header-actions ml-auto flex shrink-0 items-center gap-1">
        <ThemeMenu
          open={headerMenu === 'theme'}
          onOpenChange={(open) => setMenuOpen('theme', open)}
          onCloseAutoFocus={guardCloseFocus('theme')}
        />
        <NotificationsMenu
          userId={principal.userId}
          open={headerMenu === 'notifications'}
          onOpenChange={(open) => setMenuOpen('notifications', open)}
          onCloseAutoFocus={guardCloseFocus('notifications')}
        />
        <AccountMenu
          principal={principal}
          open={headerMenu === 'account'}
          onOpenChange={(open) => setMenuOpen('account', open)}
          onCloseAutoFocus={guardCloseFocus('account')}
          density={density}
          onDensityChange={onDensityChange}
          onSignOut={onSignOut}
          demoMode={demoMode}
          designSystem={designSystem}
        />
      </div>
    </header>
  );
}
