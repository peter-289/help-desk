import { describe, expect, it } from 'vitest';
import { resolvePermissions, type Role } from '../domain';
import type { FeatureFlags } from './config/features';
import { getNavItems, primaryRole } from './navigation';

const flags: FeatureFlags = { designSystem: true, demoMode: true };

function principalFor(roles: Role[], removePermissions: string[] = []) {
  const permissions = resolvePermissions(roles).filter(
    (permission) => !removePermissions.includes(permission),
  );
  return { roles, permissions };
}

function labelsFor(roles: Role[], removePermissions: string[] = []): string[] {
  return getNavItems(principalFor(roles, removePermissions), flags).map((item) => item.label);
}

describe('navigation registry', () => {
  it('chooses the primary role with admin > helper > requester precedence', () => {
    expect(primaryRole(['requester'])).toBe('requester');
    expect(primaryRole(['requester', 'helper'])).toBe('helper');
    expect(primaryRole(['requester', 'helper', 'admin'])).toBe('admin');
  });

  it('filters requester items by role and permission, with New ticket first', () => {
    expect(labelsFor(['requester'])).toEqual(['New ticket', 'Home', 'My tickets', 'Appointments']);
    expect(labelsFor(['requester'], ['ticket:create'])).toEqual([
      'Home',
      'My tickets',
      'Appointments',
    ]);
    expect(labelsFor(['requester'], ['appointment:read:own'])).toEqual([
      'New ticket',
      'Home',
      'My tickets',
    ]);
    expect(labelsFor(['requester'], ['ticket:create', 'appointment:read:own'])).toEqual([
      'Home',
      'My tickets',
    ]);
  });

  it('filters helper items by role and anyOf permissions', () => {
    expect(labelsFor(['helper'])).toEqual(['My tickets', 'Queue', 'Schedule']);
    expect(labelsFor(['helper'], ['ticket:read:unassigned', 'ticket:read:assigned'])).toEqual([
      'My tickets',
    ]);
    expect(getNavItems(principalFor(['requester']), flags)).not.toContainEqual(
      expect.objectContaining({ label: 'Queue' }),
    );
  });

  it('filters admin items by role and individual permissions', () => {
    expect(labelsFor(['admin'])).toEqual([
      'Overview',
      'All tickets',
      'Users',
      'Categories',
      'Audit',
    ]);
    expect(labelsFor(['admin'], ['user:read', 'audit:read'])).toEqual([
      'Overview',
      'All tickets',
      'Categories',
    ]);
    expect(labelsFor(['admin'], ['metrics:read'])).not.toContain('Overview');
  });

  it('uses only the primary role when a user has multiple roles', () => {
    expect(labelsFor(['requester', 'helper'])).toEqual(['My tickets', 'Queue', 'Schedule']);
  });
});
