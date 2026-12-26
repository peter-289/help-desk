import type { ReactNode } from 'react';

export function RequireAuth({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

export function RequirePermission({
  children,
  permission,
}: {
  children: ReactNode;
  permission?: string;
}) {
  void permission;
  return <>{children}</>;
}
