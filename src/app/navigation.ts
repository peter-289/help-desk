export interface NavItem {
  label: string;
  icon: string;
  route: string;
  permission?: string;
}

export const navItems: NavItem[] = [
  { label: 'Home', icon: 'home', route: '/' },
  { label: 'My tickets', icon: 'ticket', route: '/tickets' },
  { label: 'New ticket', icon: 'plus', route: '/tickets/new', permission: 'ticket:create' },
  { label: 'Queue', icon: 'inbox', route: '/queue', permission: 'ticket:read:unassigned' },
  { label: 'Schedule', icon: 'calendar', route: '/schedule', permission: 'ticket:read:assigned' },
  { label: 'Admin', icon: 'shield', route: '/admin', permission: 'metrics:read' },
];
