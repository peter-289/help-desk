import type { Principal } from '../../domain';
import type { DemoPersonaId } from '../../api/ports';
import { sanitizeNext } from '../../lib/url';

export const AUTH_ROUTE_PATHS = [
  '/login',
  '/register',
  '/verify-email',
  '/mfa',
  '/forgot-password',
  '/reset-password',
] as const;

export function isAuthPath(path: string): boolean {
  const pathname = (path.split(/[?#]/)[0] ?? path).replace(/\/+$/, '') || '/';
  return AUTH_ROUTE_PATHS.some(
    (authPath) => pathname === authPath || pathname.startsWith(`${authPath}/`),
  );
}

export function safeNextOrNull(next: string | null | undefined): string | null {
  const safe = sanitizeNext(next ?? null);
  if (!safe || isAuthPath(safe)) {
    return null;
  }
  return safe;
}

export function landingPathFor(principal: Pick<Principal, 'roles'>): string {
  if (principal.roles.includes('admin')) {
    return '/admin';
  }
  if (principal.roles.includes('helper')) {
    return '/queue';
  }
  return '/';
}

export function resolvePostAuthPath(
  next: string | null | undefined,
  principal: Pick<Principal, 'roles'>,
): string {
  return safeNextOrNull(next) ?? landingPathFor(principal);
}

export function parsePersona(value: string | null | undefined): DemoPersonaId | null {
  if (value === 'requester' || value === 'helper' || value === 'admin') {
    return value;
  }
  return null;
}

export function personaLabel(persona: DemoPersonaId): string {
  if (persona === 'requester') return 'Requester';
  if (persona === 'helper') return 'Helper';
  return 'Admin';
}
