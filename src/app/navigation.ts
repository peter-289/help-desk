import { hasPermission, type Permission, type Role } from '../domain';
import type { FeatureFlags } from './config/features';

export type NavIcon =
  | 'home'
  | 'ticket'
  | 'plus'
  | 'calendar'
  | 'inbox'
  | 'calendar-clock'
  | 'layout-dashboard'
  | 'ticket-list'
  | 'users'
  | 'folder-tree'
  | 'scroll-text';

export interface NavItem {
  label: string;
  icon: NavIcon;
  route: string;
  roles: Role[];
  permission?: Permission;
  anyOf?: Permission[];
  feature?: keyof FeatureFlags;
  primary?: boolean;
}

export const navItems: NavItem[] = [
  { label: 'Home', icon: 'home', route: '/', roles: ['requester'] },
  {
    label: 'My tickets',
    icon: 'ticket',
    route: '/tickets',
    roles: ['requester', 'helper'],
  },
  {
    label: 'Appointments',
    icon: 'calendar',
    route: '/appointments',
    roles: ['requester'],
    permission: 'appointment:read:own',
  },
  {
    label: 'New ticket',
    icon: 'plus',
    route: '/tickets/new',
    roles: ['requester'],
    permission: 'ticket:create',
    primary: true,
  },
  {
    label: 'Queue',
    icon: 'inbox',
    route: '/queue',
    roles: ['helper'],
    anyOf: ['ticket:read:unassigned', 'ticket:read:any'],
  },
  {
    label: 'Schedule',
    icon: 'calendar-clock',
    route: '/schedule',
    roles: ['helper'],
    anyOf: ['ticket:read:assigned', 'ticket:read:any'],
  },
  {
    label: 'Overview',
    icon: 'layout-dashboard',
    route: '/admin',
    roles: ['admin'],
    permission: 'metrics:read',
  },
  {
    label: 'All tickets',
    icon: 'ticket-list',
    route: '/admin/tickets',
    roles: ['admin'],
    permission: 'ticket:read:any',
  },
  {
    label: 'Users',
    icon: 'users',
    route: '/admin/users',
    roles: ['admin'],
    permission: 'user:read',
  },
  {
    label: 'Categories',
    icon: 'folder-tree',
    route: '/admin/categories',
    roles: ['admin'],
    permission: 'category:manage',
  },
  {
    label: 'Audit',
    icon: 'scroll-text',
    route: '/admin/audit',
    roles: ['admin'],
    permission: 'audit:read',
  },
];

export function primaryRole(roles: readonly Role[]): Role {
  if (roles.includes('admin')) {
    return 'admin';
  }
  if (roles.includes('helper')) {
    return 'helper';
  }
  return 'requester';
}

function allowsPermission(permissions: readonly Permission[], item: NavItem): boolean {
  if (item.permission && !hasPermission(permissions, item.permission)) {
    return false;
  }
  if (
    item.anyOf &&
    item.anyOf.length > 0 &&
    !item.anyOf.some((permission) => hasPermission(permissions, permission))
  ) {
    return false;
  }
  return true;
}

export function getNavItems(
  principal: { roles: Role[]; permissions: Permission[] },
  flags: FeatureFlags,
): NavItem[] {
  const role = primaryRole(principal.roles);
  return navItems
    .filter((item) => {
      if (!item.roles.includes(role)) {
        return false;
      }
      if (!allowsPermission(principal.permissions, item)) {
        return false;
      }
      if (item.feature && !flags[item.feature]) {
        return false;
      }
      return true;
    })
    .sort((left, right) => Number(Boolean(right.primary)) - Number(Boolean(left.primary)));
}
