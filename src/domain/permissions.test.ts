import { describe, expect, it } from 'vitest';
import {
  PERMISSION_CATALOGUE,
  ROLE_PERMISSIONS,
  hasPermission,
  resolvePermissions,
} from './permissions';
import type { Permission, Role } from './types';

// Independently written expected matrix (mirrors the backend role map, section 5).
const EXPECTED_CATALOGUE: readonly Permission[] = [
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
];

const EXPECTED_ROLES: Record<Role, Permission[]> = {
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

describe('permission catalogue', () => {
  it('has exactly 38 unique permissions matching the expected catalogue', () => {
    expect(PERMISSION_CATALOGUE).toHaveLength(38);
    expect(new Set(PERMISSION_CATALOGUE).size).toBe(38);
    expect([...PERMISSION_CATALOGUE].sort()).toEqual([...EXPECTED_CATALOGUE].sort());
  });

  it('does not grant any unknown permission from roles', () => {
    const catalogue = new Set<string>(PERMISSION_CATALOGUE);
    for (const permissions of Object.values(ROLE_PERMISSIONS)) {
      for (const permission of permissions) {
        expect(catalogue.has(permission)).toBe(true);
      }
    }
  });
});

describe('role permission map', () => {
  for (const role of ['requester', 'helper', 'admin'] as const) {
    it(`matches the independent expected matrix for ${role}`, () => {
      expect([...ROLE_PERMISSIONS[role]].sort()).toEqual([...EXPECTED_ROLES[role]].sort());
      expect(new Set(ROLE_PERMISSIONS[role]).size).toBe(ROLE_PERMISSIONS[role].length);
    });
  }
});

describe('resolvePermissions', () => {
  it('prefers server permissions when supplied (including an empty list)', () => {
    expect(resolvePermissions(['admin'], ['ticket:read:any'])).toEqual(['ticket:read:any']);
    expect(resolvePermissions(['admin'], [])).toEqual([]);
  });

  it('deduplicates server permissions', () => {
    expect(resolvePermissions([], ['a', 'a', 'b'] as Permission[])).toEqual(['a', 'b']);
  });

  it('merges additive roles', () => {
    const permissions = resolvePermissions(['requester', 'helper']);
    expect(permissions).toContain('ticket:create');
    expect(permissions).toContain('ticket:claim:unassigned');
    expect(permissions).toContain('ticket:confirm:own');
    expect(permissions).not.toContain('ticket:read:any');
  });

  it('handles an empty role list', () => {
    expect(resolvePermissions([])).toEqual([]);
  });

  it('checks permission membership', () => {
    expect(hasPermission(['ticket:create'], 'ticket:create')).toBe(true);
    expect(hasPermission(['ticket:create'], 'ticket:assign')).toBe(false);
  });
});
