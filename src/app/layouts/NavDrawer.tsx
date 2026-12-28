import { useRef } from 'react';
import { NavLink } from 'react-router-dom';
import {
  Calendar,
  CalendarClock,
  FolderTree,
  Home,
  Inbox,
  LayoutDashboard,
  LifeBuoy,
  List,
  Plus,
  ScrollText,
  Search,
  Ticket,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import { brand } from '../config/brand';
import type { NavIcon, NavItem } from '../navigation';
import { cn } from '../../lib/cn';
import { Drawer, IconButton, Kbd } from '../../ui';
import { shellCopy } from './copy';

const navIcons: Record<NavIcon, LucideIcon> = {
  home: Home,
  ticket: Ticket,
  plus: Plus,
  calendar: Calendar,
  inbox: Inbox,
  'calendar-clock': CalendarClock,
  'layout-dashboard': LayoutDashboard,
  'ticket-list': List,
  users: Users,
  'folder-tree': FolderTree,
  'scroll-text': ScrollText,
};

export interface NavDrawerProps {
  open: boolean;
  onOpenChange(open: boolean): void;
  items: NavItem[];
  onSearch(): void;
  onNavigate(): void;
  onCloseAutoFocus(event: Event): void;
}

export function NavDrawer({
  open,
  onOpenChange,
  items,
  onSearch,
  onNavigate,
  onCloseAutoFocus,
}: NavDrawerProps) {
  const contentRef = useRef<HTMLDivElement>(null);
  const primaryItems = items.filter((item) => item.primary);
  const regularItems = items.filter((item) => !item.primary);

  const handleOpenAutoFocus = (event: Event) => {
    event.preventDefault();
    const panel = contentRef.current;
    if (!panel) {
      return;
    }
    const active = panel.querySelector<HTMLElement>('a[aria-current="page"]');
    const firstItem = panel.querySelector<HTMLElement>('nav a, nav button');
    (active ?? firstItem)?.focus();
  };

  const renderItems = (list: NavItem[]) => (
    <ul className="space-y-1">
      {list.map((item) => {
        const Icon = navIcons[item.icon];
        return (
          <li key={item.route}>
            <NavLink
              to={item.route}
              end={item.route === '/'}
              onClick={onNavigate}
              className={({ isActive }) =>
                cn(
                  'nav-drawer-item relative flex items-center gap-3 rounded-md px-3 text-sm',
                  item.primary
                    ? isActive
                      ? 'bg-brand-solid font-semibold text-inverse'
                      : 'bg-brand-bg font-medium text-brand-fg hover:bg-brand-border'
                    : isActive
                      ? 'bg-subtle font-semibold text-primary'
                      : 'font-medium text-secondary hover:bg-subtle hover:text-primary',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    aria-hidden="true"
                    className={cn(
                      'absolute inset-y-2 start-0 w-0.5 rounded-full',
                      item.primary ? 'bg-inverse' : 'bg-brand-solid',
                      isActive ? 'opacity-100' : 'opacity-0',
                    )}
                  />
                  <Icon aria-hidden="true" className="size-5 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </>
              )}
            </NavLink>
          </li>
        );
      })}
    </ul>
  );

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title={shellCopy.drawerTitle}
      contentId="main-navigation-drawer"
      contentRef={contentRef}
      onOpenAutoFocus={handleOpenAutoFocus}
      onCloseAutoFocus={onCloseAutoFocus}
    >
      <div className="flex items-center justify-between gap-2 pb-3">
        <span className="flex min-w-0 items-center gap-2 px-1 text-base font-semibold text-primary">
          <span
            aria-hidden="true"
            className="flex size-7 shrink-0 items-center justify-center rounded-md bg-brand-solid text-inverse"
          >
            <LifeBuoy className="size-4" />
          </span>
          <span className="truncate">{brand.name}</span>
        </span>
        <IconButton aria-label={shellCopy.closeMenu} onClick={() => onOpenChange(false)}>
          <X aria-hidden="true" className="size-5" />
        </IconButton>
      </div>

      <nav aria-label="Main" className="flex-1">
        <button
          type="button"
          onClick={onSearch}
          aria-keyshortcuts="Control+K Meta+K"
          className="nav-drawer-item flex w-full items-center gap-3 rounded-md px-3 text-sm font-medium text-secondary hover:bg-subtle hover:text-primary"
        >
          <Search aria-hidden="true" className="size-5 shrink-0" />
          <span className="flex-1 text-start">{shellCopy.search}</span>
          <Kbd>{shellCopy.searchShortcut}</Kbd>
        </button>

        {primaryItems.length > 0 ? (
          <div className="mt-4 space-y-1">
            <p className="px-3 text-xs font-medium text-tertiary">{shellCopy.quickActions}</p>
            {renderItems(primaryItems)}
          </div>
        ) : null}

        {regularItems.length > 0 ? (
          <div className="mt-4 space-y-1">
            {primaryItems.length > 0 ? (
              <p className="px-3 text-xs font-medium text-tertiary">{shellCopy.navigation}</p>
            ) : null}
            {renderItems(regularItems)}
          </div>
        ) : null}
      </nav>
    </Drawer>
  );
}
