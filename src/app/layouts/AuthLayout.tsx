import { Link, Outlet } from 'react-router-dom';
import { authCopy } from '../../features/auth';
import { getEnv } from '../config/env';
import { brand } from '../config/brand';

function appVersion(): string {
  try {
    return getEnv().VITE_APP_VERSION;
  } catch {
    return '';
  }
}

export default function AuthLayout() {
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
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link to="/login" className="text-base font-semibold text-primary">
            {brand.name}
          </Link>
          <span className="text-xs text-secondary">{authCopy.brandTagline}</span>
        </div>
      </header>
      <main
        id="main-content"
        tabIndex={-1}
        className="flex flex-1 items-center justify-center p-4 sm:p-6"
      >
        <div className="w-full max-w-lg rounded-lg border border-subtle bg-surface p-5 shadow-sm sm:p-6">
          <Outlet />
        </div>
      </main>
      <footer className="border-t border-subtle px-4 py-3 text-center text-xs text-tertiary">
        {brand.name}
        {version ? ` ${version}` : ''}
      </footer>
    </div>
  );
}
