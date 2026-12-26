import type { Permission, Role } from './types';

export const PERMISSION_CATALOGUE = [
  'ticket:create',
  'ticket:read:own',
  'ticket:read:assigned',
  'ticket:read:unassigned',
  'ticket:read:any',
  'ticket:comment:own',
  'ticket:comment:assigned',
  'ticket:comment:any',
  'ticket:confirm:own',
  'ticket:claim:unassigned',
  'ticket:assign',
  'ticket:classify:assigned',
  'ticket:classify:any',
  'ticket:publish_solution:assigned',
  'ticket:publish_solution:any',
  'ticket:resolve:assigned',
  'ticket:resolve:any',
  'ticket:cancel:own',
  'ticket:cancel:any',
  'ticket:link:assigned',
  'ticket:link:any',
  'appointment:read:own',
  'appointment:read:assigned',
  'appointment:read:any',
  'appointment:respond:own',
  'appointment:propose:assigned',
  'appointment:cancel:assigned',
  'appointment:cancel:any',
  'category:read',
  'category:manage',
  'metrics:read',
  'audit:read',
  'user:read',
  'user:manage',
  'role:assign',
  'session:read:own',
  'session:revoke:own',
  'session:revoke:any',
] as const satisfies readonly Permission[];

export type CataloguePermission = (typeof PERMISSION_CATALOGUE)[number];

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  requester: [
    'ticket:create',
    'ticket:read:own',
    'ticket:comment:own',
    'ticket:confirm:own',
    'ticket:cancel:own',
    'appointment:read:own',
    'appointment:respond:own',
    'category:read',
    'session:read:own',
    'session:revoke:own',
  ],
  helper: [
    'ticket:read:assigned',
    'ticket:read:unassigned',
    'ticket:claim:unassigned',
    'ticket:comment:assigned',
    'ticket:classify:assigned',
    'ticket:publish_solution:assigned',
    'ticket:resolve:assigned',
    'ticket:link:assigned',
    'appointment:read:assigned',
    'appointment:propose:assigned',
    'appointment:cancel:assigned',
    'category:read',
  ],
  admin: [
    'ticket:read:any',
    'ticket:comment:any',
    'ticket:assign',
    'ticket:classify:any',
    'ticket:publish_solution:any',
    'ticket:resolve:any',
    'ticket:cancel:any',
    'ticket:link:any',
    'appointment:read:any',
    'appointment:cancel:any',
    'category:read',
    'category:manage',
    'metrics:read',
    'audit:read',
    'user:read',
    'user:manage',
    'role:assign',
    'session:revoke:any',
  ],
};

export function resolvePermissions(
  roles: Role[],
  serverPermissions?: Permission[],
): Permission[] {
  if (serverPermissions !== undefined) {
    return Array.from(new Set(serverPermissions));
  }
  const result = new Set<Permission>();
  for (const role of roles) {
    for (const permission of ROLE_PERMISSIONS[role]) {
      result.add(permission);
    }
  }
  return Array.from(result);
}

export function hasPermission(permissions: readonly Permission[], permission: Permission): boolean {
  return permissions.includes(permission);
}
