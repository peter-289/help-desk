import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import {
  hasPermission,
  type Permission,
} from '../../domain';
import { useFeatureFlags, type AppFeatureFlags } from '../../features/common';
import { useAuth } from '../../features/auth';
import { isSafeRelativePath } from '../../lib/url';
import NotFoundPage from '../../pages/system/NotFoundPage';

function GuardLoading() {
  return (
    <div role="status" className="mx-auto max-w-md p-6 text-sm text-secondary">
      Checking your session…
    </div>
  );
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'restoring') {
    return <GuardLoading />;
  }

  if (status === 'unauthenticated') {
    const relative = `${location.pathname}${location.search}${location.hash}`;
    const next = isSafeRelativePath(relative) ? relative : null;
    const to = next ? `/login?next=${encodeURIComponent(next)}` : '/login';
    return <Navigate to={to} replace />;
  }

  return <>{children}</>;
}

export function RequirePermission({
  children,
  permission,
  anyOf,
}: {
  children: ReactNode;
  permission?: Permission;
  anyOf?: Permission[];
}) {
  const { status, principal } = useAuth();
  const location = useLocation();

  if (status === 'restoring') {
    return <GuardLoading />;
  }

  if (status === 'unauthenticated' || !principal) {
    const relative = `${location.pathname}${location.search}${location.hash}`;
    const next = isSafeRelativePath(relative) ? relative : null;
    const to = next ? `/login?next=${encodeURIComponent(next)}` : '/login';
    return <Navigate to={to} replace />;
  }

  const permissions = principal.permissions;
  const singleAllowed = permission ? hasPermission(permissions, permission) : true;
  const anyAllowed =
    anyOf && anyOf.length > 0
      ? anyOf.some((candidate) => hasPermission(permissions, candidate))
      : true;

  if (!singleAllowed || !anyAllowed) {
    return <Navigate to="/forbidden" replace />;
  }

  return <>{children}</>;
}

export function RequireFeature({
  flag,
  children,
}: {
  flag: keyof AppFeatureFlags;
  children: ReactNode;
}) {
  const flags = useFeatureFlags();
  if (!flags[flag]) {
    return <NotFoundPage />;
  }
  return <>{children}</>;
}
