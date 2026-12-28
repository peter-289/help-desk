import { useEffect, useMemo, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { landingPathFor, useAuth } from '../../features/auth';
import { useFeatureFlags } from '../../features/common';
import { getNavItems } from '../navigation';
import { useTheme } from '../providers/ThemeProvider';
import { AppHeader, type HeaderMenu } from './AppHeader';
import { DemoBanner } from './DemoBanner';
import { NavDrawer } from './NavDrawer';
import { SearchPalette, type SearchRoute } from './SearchPalette';
import { drawerCloseFocusTarget, type DrawerCloseReason } from './focus';
import { shellCopy } from './copy';

export default function AppShell() {
  const { principal, signOut } = useAuth();
  const { density, setDensity } = useTheme();
  const flags = useFeatureFlags();
  const location = useLocation();
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [headerMenu, setHeaderMenu] = useState<HeaderMenu>(null);
  const [drawerCloseReason, setDrawerCloseReason] = useState<DrawerCloseReason>('dismiss');

  const navList = useMemo(() => {
    if (!principal) {
      return [];
    }
    return getNavItems(principal, flags);
  }, [principal, flags]);

  const searchRoutes = useMemo<SearchRoute[]>(() => {
    const accountRoutes = [
      { label: 'Profile', route: '/account/profile' },
      { label: 'Security', route: '/account/security' },
      { label: 'Notifications', route: '/notifications' },
      { label: 'Notification settings', route: '/account/notifications' },
    ];
    return [...navList.map((item) => ({ label: item.label, route: item.route })), ...accountRoutes];
  }, [navList]);

  const openDrawer = () => {
    setDrawerCloseReason('dismiss');
    setHeaderMenu(null);
    setDrawerOpen(true);
  };

  const closeDrawer = (reason: DrawerCloseReason) => {
    setDrawerCloseReason(reason);
    setDrawerOpen(false);
  };

  const handleDrawerOpenChange = (open: boolean) => {
    if (open) {
      openDrawer();
      return;
    }
    setDrawerOpen(false);
  };

  const handleDrawerCloseAutoFocus = (event: Event) => {
    event.preventDefault();
    const target = drawerCloseFocusTarget(drawerCloseReason, {
      menuButton: menuButtonRef.current,
      main: document.getElementById('main-content'),
    });
    target?.focus();
  };

  const openSearchFromDrawer = () => {
    closeDrawer('search');
    setSearchOpen(true);
  };

  // Close the drawer whenever the route changes, including browser navigation.
  const [lastPathname, setLastPathname] = useState(location.pathname);
  if (lastPathname !== location.pathname) {
    setLastPathname(location.pathname);
    if (drawerOpen) {
      setDrawerCloseReason('navigation');
      setDrawerOpen(false);
    }
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        closeDrawer('search');
        setSearchOpen((current) => !current);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  if (!principal) {
    return null;
  }

  const homePath = landingPathFor(principal);

  return (
    <div className="app-shell">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-4 focus:z-[var(--z-popover)] focus:rounded-md focus:border focus:border-brand-border focus:bg-brand-bg focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-brand-fg"
      >
        {shellCopy.skipToContent}
      </a>

      {flags.demoMode ? <DemoBanner /> : null}

      <AppHeader
        principal={principal}
        homePath={homePath}
        menuButtonRef={menuButtonRef}
        drawerOpen={drawerOpen}
        drawerId="main-navigation-drawer"
        onOpenMenu={openDrawer}
        headerMenu={headerMenu}
        onHeaderMenuChange={setHeaderMenu}
        density={density}
        onDensityChange={setDensity}
        onSignOut={() => {
          void signOut();
        }}
        demoMode={flags.demoMode}
        designSystem={flags.designSystem}
      />

      <NavDrawer
        open={drawerOpen}
        onOpenChange={handleDrawerOpenChange}
        items={navList}
        onSearch={openSearchFromDrawer}
        onNavigate={() => closeDrawer('navigation')}
        onCloseAutoFocus={handleDrawerCloseAutoFocus}
      />

      <main id="main-content" tabIndex={-1} className="app-main">
        <Outlet />
      </main>

      <SearchPalette
        key={searchOpen ? 'search-open' : 'search-closed'}
        open={searchOpen}
        onOpenChange={(open) => {
          setSearchOpen(open);
          if (!open) {
            menuButtonRef.current?.focus();
          }
        }}
        routes={searchRoutes}
        returnFocusRef={menuButtonRef}
      />
    </div>
  );
}
