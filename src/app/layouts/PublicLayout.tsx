import { Link, Outlet } from 'react-router-dom';
import { landingPathFor, useAuth } from '../../features/auth';
import { useFeatureFlags } from '../../features/common';
import { getEnv } from '../config/env';
import { brand } from '../config/brand';

function appVersion(): string {
  try {
    return getEnv().VITE_APP_VERSION;
  } catch {
    return '';
  }
}

export default function PublicLayout() {
  const { status, principal } = useAuth();
  const flags = useFeatureFlags();
  const version = appVersion();

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-primary">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[var(--z-popover)] focus:rounded-md focus:border focus:border-brand-border focus:bg-brand-bg focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-brand-fg"
      >
        Skip to main content
      </a>
      <header className="border-b border-subtle bg-surface">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link to="/" className="text-base font-semibold text-primary">
            {brand.name}
          </Link>
          <nav aria-label="Public" className="flex flex-wrap items-center gap-3 text-sm">
            {flags.demoMode ? (
              <Link to="/demo" className="font-medium text-secondary hover:text-primary">
                Demo
              </Link>
            ) : null}
            {flags.designSystem ? (
              <Link to="/design-system" className="font-medium text-secondary hover:text-primary">
                Design system
              </Link>
            ) : null}
            {status === 'authenticated' && principal ? (
              <Link to={landingPathFor(principal)} className="font-medium text-link hover:underline">
                Open app
              </Link>
            ) : (
              <Link to="/login" className="font-medium text-link hover:underline">
                Sign in
              </Link>
            )}
          </nav>
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
        <Outlet />
      </main>
      <footer className="border-t border-subtle px-4 py-3 text-center text-xs text-tertiary">
        {brand.name}
        {version ? ` ${version}` : ''}
      </footer>
    </div>
  );
}
