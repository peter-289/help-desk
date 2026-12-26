import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Bell,
  BookOpen,
  Calendar,
  CalendarClock,
  ChevronDown,
  Clock,
  FolderTree,
  Home,
  Inbox,
  LayoutDashboard,
  List,
  Lock,
  LogOut,
  Palette,
  Plus,
  RotateCcw,
  ScrollText,
  Search,
  ShieldCheck,
  Ticket,
  User,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import type { DemoPersonaId } from '../../api/ports';
import { authCopy, landingPathFor, useAuth } from '../../features/auth';
import { useFeatureFlags } from '../../features/common';
import { useDemoActions } from '../../features/demo';
import { cn } from '../../lib/cn';
import { getInitials } from '../../lib/format';
import { getNavItems, type NavIcon } from '../navigation';
import { brand } from '../config/brand';
import { useTheme, type DensityPreference, type ThemePreference } from '../providers/ThemeProvider';

const iconMap: Record<NavIcon, LucideIcon> = {
  home: Home,
  ticket: Ticket,
  plus: Plus,
  calendar: Calendar,
  inbox: Inbox,
  'calendar-clock': CalendarClock,
  'layout-dashboard': LayoutDashboard,
  'ticket-list': List,
  users: Users,
  'folder-tree': FolderTree,
  'scroll-text': ScrollText,
};

function personaForRoles(roles: readonly string[]): DemoPersonaId {
  if (roles.includes('admin')) {
    return 'admin';
  }
  if (roles.includes('helper')) {
    return 'helper';
  }
  return 'requester';
}

function skipLinkClass(): string {
  return 'sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:border focus:border-brand-border focus:bg-brand-bg focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-brand-fg';
}

function AccountMenu() {
  const { principal, signOut } = useAuth();
  const flags = useFeatureFlags();
  const { theme, density, setTheme, setDensity } = useTheme();
  const detailsRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        detailsRef.current?.removeAttribute('open');
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      const details = detailsRef.current;
      if (details?.open && event.target instanceof Node && !details.contains(event.target)) {
        details.removeAttribute('open');
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, []);

  if (!principal) {
    return null;
  }

  const close = () => detailsRef.current?.removeAttribute('open');

  return (
    <details ref={detailsRef} className="relative">
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-md border border-subtle bg-canvas px-2 py-1.5 text-sm text-primary hover:bg-subtle">
        <span
          aria-hidden="true"
          className="flex size-7 items-center justify-center rounded-full bg-brand-bg text-xs font-semibold text-brand-fg"
        >
          {getInitials(principal.displayName)}
        </span>
        <span className="hidden max-w-32 truncate sm:inline">{principal.displayName}</span>
        <ChevronDown aria-hidden="true" className="size-4 text-secondary" />
        <span className="sr-only">Account menu</span>
      </summary>
      <div className="absolute right-0 z-40 mt-2 w-64 rounded-md border border-default bg-overlay p-2 shadow-lg">
        <div className="border-b border-subtle px-2 py-2">
          <p className="truncate text-sm font-semibold text-primary">{principal.displayName}</p>
          <p className="truncate text-xs text-secondary">{principal.email}</p>
        </div>
        <nav aria-label="Account" className="py-1">
          <Link
            to="/account/profile"
            onClick={close}
            className="flex items-center gap-2 rounded-sm px-2 py-1.5 text-sm text-primary hover:bg-subtle"
          >
            <User aria-hidden="true" className="size-4 text-secondary" />
            Profile
          </Link>
          <Link
            to="/account/security"
            onClick={close}
            className="flex items-center gap-2 rounded-sm px-2 py-1.5 text-sm text-primary hover:bg-subtle"
          >
            <Lock aria-hidden="true" className="size-4 text-secondary" />
            Security
          </Link>
          <Link
            to="/account/notifications"
            onClick={close}
            className="flex items-center gap-2 rounded-sm px-2 py-1.5 text-sm text-primary hover:bg-subtle"
          >
            <Bell aria-hidden="true" className="size-4 text-secondary" />
            Notifications
          </Link>
          {flags.demoMode ? (
            <>
              <Link
                to="/demo/stories"
                onClick={close}
                className="flex items-center gap-2 rounded-sm px-2 py-1.5 text-sm text-primary hover:bg-subtle"
              >
                <BookOpen aria-hidden="true" className="size-4 text-secondary" />
                Demo stories
              </Link>
              <Link
                to="/demo"
                onClick={close}
                className="flex items-center gap-2 rounded-sm px-2 py-1.5 text-sm text-primary hover:bg-subtle"
              >
                <Palette aria-hidden="true" className="size-4 text-secondary" />
                Demo landing
              </Link>
            </>
          ) : null}
          {flags.designSystem ? (
            <Link
              to="/design-system"
              onClick={close}
              className="flex items-center gap-2 rounded-sm px-2 py-1.5 text-sm text-primary hover:bg-subtle"
            >
              <ShieldCheck aria-hidden="true" className="size-4 text-secondary" />
              Design system
            </Link>
          ) : null}
        </nav>
        <div className="space-y-2 border-t border-subtle px-2 py-2">
          <div className="space-y-1">
            <label htmlFor="account-theme" className="text-xs font-medium text-secondary">
              Theme
            </label>
            <select
              id="account-theme"
              value={theme}
              onChange={(event: ChangeEvent<HTMLSelectElement>) => {
                const value = event.currentTarget.value;
                if (value === 'light' || value === 'dark' || value === 'system') {
                  setTheme(value satisfies ThemePreference);
                }
              }}
              className="w-full rounded-md border border-default bg-canvas px-2 py-1.5 text-sm text-primary"
            >
              <option value="system">System</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </div>
          <div className="space-y-1">
            <label htmlFor="account-density" className="text-xs font-medium text-secondary">
              Density
            </label>
            <select
              id="account-density"
              value={density}
              onChange={(event: ChangeEvent<HTMLSelectElement>) => {
                const value = event.currentTarget.value;
                if (value === 'comfortable' || value === 'compact') {
                  setDensity(value satisfies DensityPreference);
                }
              }}
              className="w-full rounded-md border border-default bg-canvas px-2 py-1.5 text-sm text-primary"
            >
              <option value="comfortable">Comfortable</option>
              <option value="compact">Compact</option>
            </select>
          </div>
        </div>
        <div className="border-t border-subtle pt-2">
          <button
            type="button"
            onClick={() => {
              close();
              void signOut();
            }}
            className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm text-danger-fg hover:bg-danger-bg"
          >
            <LogOut aria-hidden="true" className="size-4" />
            Sign out
          </button>
        </div>
      </div>
    </details>
  );
}

function SearchDialog({
  open,
  onClose,
  routes,
}: {
  open: boolean;
  onClose: () => void;
  routes: Array<{ label: string; route: string }>;
}) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    inputRef.current?.focus();
  }, [open]);

  if (!open) {
    return null;
  }

  const normalized = query.trim().toLowerCase();
  const results = routes.filter((route) =>
    normalized ? route.label.toLowerCase().includes(normalized) : true,
  );

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-20">
      <div
        aria-hidden="true"
        className="fixed inset-0 bg-neutral-solid opacity-50"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="search-dialog-title"
        className="relative z-10 w-full max-w-lg rounded-lg border border-default bg-overlay p-4 shadow-lg"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 id="search-dialog-title" className="text-base font-semibold text-primary">
            Global search
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="rounded-md p-1 text-secondary hover:bg-subtle hover:text-primary"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>
        <div className="mt-3 space-y-3">
          <label htmlFor="global-search-input" className="sr-only">
            Search tickets, people and pages
          </label>
          <input
            ref={inputRef}
            id="global-search-input"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                onClose();
              }
            }}
            placeholder="Search tickets, people and pages"
            className="w-full rounded-md border border-default bg-canvas px-3 py-2 text-sm text-primary placeholder:text-tertiary"
          />
          <ul className="max-h-64 space-y-1 overflow-y-auto">
            {results.length > 0 ? (
              results.map((route) => (
                <li key={route.route}>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      navigate(route.route);
                    }}
                    className="w-full rounded-sm px-2 py-1.5 text-left text-sm text-primary hover:bg-subtle"
                  >
                    {route.label}
                  </button>
                </li>
              ))
            ) : (
              <li className="px-2 py-1.5 text-sm text-secondary">No matching pages.</li>
            )}
          </ul>
        </div>
      </div>
    </div>
  );
}

export default function AppShell() {
  const { principal, signInPersona } = useAuth();
  const flags = useFeatureFlags();
  const demoActions = useDemoActions();
  const navigate = useNavigate();
  const [searchOpen, setSearchOpen] = useState(false);
  const [switchingPersona, setSwitchingPersona] = useState(false);
  const [demoError, setDemoError] = useState<string | null>(null);

  const navList = useMemo(() => {
    if (!principal) {
      return [];
    }
    const items = getNavItems(principal, flags);
    const primary = items.filter((item) => item.primary);
    const rest = items.filter((item) => !item.primary);
    return [...primary, ...rest];
  }, [principal, flags]);

  const searchRoutes = useMemo(() => {
    const accountRoutes = [
      { label: 'Profile', route: '/account/profile' },
      { label: 'Security', route: '/account/security' },
      { label: 'Notifications', route: '/notifications' },
      { label: 'Notification settings', route: '/account/notifications' },
    ];
    return [...navList.map((item) => ({ label: item.label, route: item.route })), ...accountRoutes];
  }, [navList]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen((current) => !current);
      }
      if (event.key === 'Escape') {
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  if (!principal) {
    return null;
  }

  const persona = personaForRoles(principal.roles);
  const brandTarget = landingPathFor(principal);

  const switchPersona = async (nextPersona: DemoPersonaId) => {
    setDemoError(null);
    setSwitchingPersona(true);
    try {
      const nextPrincipal = await signInPersona(nextPersona);
      navigate(landingPathFor(nextPrincipal));
    } catch {
      setDemoError(authCopy.demoSwitcher.switchError);
    } finally {
      setSwitchingPersona(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas text-primary">
      <a href="#main-content" className={skipLinkClass()}>
        Skip to main content
      </a>

      {flags.demoMode ? (
        <div
          role="region"
          aria-label="Demo mode"
          className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 border-b border-info-border bg-info-bg px-3 py-2 text-xs text-info-fg sm:text-sm"
        >
          <span>Demo: data is simulated and stored in this browser.</span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                void demoActions.reset();
              }}
              className="inline-flex items-center gap-1 rounded-sm border border-info-border bg-canvas px-2 py-1 text-xs font-medium text-info-fg hover:bg-info-bg"
            >
              <RotateCcw aria-hidden="true" className="size-3.5" />
              Reset demo data
            </button>
            <button
              type="button"
              onClick={() => {
                void demoActions.expireSession();
              }}
              className="inline-flex items-center gap-1 rounded-sm border border-info-border bg-canvas px-2 py-1 text-xs font-medium text-info-fg hover:bg-info-bg"
            >
              <Clock aria-hidden="true" className="size-3.5" />
              Simulate session expiry
            </button>
            <Link to="/demo" className="font-medium underline underline-offset-2">
              Learn more
            </Link>
          </div>
        </div>
      ) : null}

      <header className="sticky top-0 z-30 border-b border-subtle bg-surface">
        <div className="flex flex-wrap items-center gap-2 px-3 py-2 sm:px-4">
          <Link to={brandTarget} className="text-base font-semibold text-primary">
            {brand.name}
          </Link>
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label="Search (Ctrl+K)"
            aria-keyshortcuts="Control+K Meta+K"
            className="inline-flex items-center gap-2 rounded-md border border-default bg-canvas px-2.5 py-1.5 text-sm text-secondary hover:bg-subtle hover:text-primary"
          >
            <Search aria-hidden="true" className="size-4" />
            <span className="hidden sm:inline">Search</span>
            <kbd className="hidden rounded-sm border border-subtle bg-subtle px-1.5 py-0.5 font-mono text-xs text-secondary sm:inline">
              Ctrl K
            </kbd>
          </button>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Link
              to="/notifications"
              aria-label="Notifications"
              className="inline-flex items-center justify-center rounded-md border border-subtle bg-canvas p-2 text-secondary hover:bg-subtle hover:text-primary"
            >
              <Bell aria-hidden="true" className="size-4" />
            </Link>
            {flags.demoMode ? (
              <label className="flex items-center gap-1 text-xs text-secondary">
                <span className="hidden lg:inline">{authCopy.demoSwitcher.label}</span>
                <select
                  aria-label={authCopy.demoSwitcher.label}
                  value={persona}
                  disabled={switchingPersona}
                  onChange={(event) => {
                    const value = event.currentTarget.value;
                    if (value === 'requester' || value === 'helper' || value === 'admin') {
                      void switchPersona(value);
                    }
                  }}
                  className="rounded-md border border-default bg-canvas px-2 py-1.5 text-sm text-primary disabled:opacity-60"
                >
                  <option value="requester">{authCopy.demoSwitcher.requester}</option>
                  <option value="helper">{authCopy.demoSwitcher.helper}</option>
                  <option value="admin">{authCopy.demoSwitcher.admin}</option>
                </select>
              </label>
            ) : null}
            <AccountMenu />
          </div>
        </div>
        {demoError ? (
          <div role="alert" className="border-t border-danger-border bg-danger-bg px-4 py-2 text-sm text-danger-fg">
            {demoError}
          </div>
        ) : null}
      </header>

      <div className="flex flex-col md:flex-row">
        <nav
          aria-label="Primary"
          className="flex gap-1 overflow-x-auto border-b border-subtle bg-surface p-2 md:w-56 md:shrink-0 md:flex-col md:items-stretch md:border-b-0 md:border-r md:p-3"
        >
          {navList.map((item) => {
            const Icon = iconMap[item.icon];
            return (
              <NavLink
                key={item.route}
                to={item.route}
                end={item.route === '/'}
                className={({ isActive }) =>
                  cn(
                    'flex shrink-0 items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                    item.primary
                      ? 'border border-brand-border bg-brand-solid text-inverse hover:bg-brand-bg hover:text-brand-fg'
                      : isActive
                        ? 'bg-subtle text-primary'
                        : 'text-secondary hover:bg-subtle hover:text-primary',
                  )
                }
              >
                <Icon aria-hidden="true" className="size-4" />
                {item.label}
              </NavLink>
            );
          })}
        </nav>
        <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>

      <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} routes={searchRoutes} />
    </div>
  );
}
