import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell } from 'lucide-react';
import { useApi } from '../../api/context';
import type { Notification } from '../../domain';
import { formatRelativeTime } from '../../lib/format';
import { IconButton, Popover, PopoverContent, PopoverTrigger, notify } from '../../ui';
import { formatUnreadBadge } from './badge';
import { notificationsCopy } from './copy';

export interface NotificationsMenuProps {
  userId: string;
  open: boolean;
  onOpenChange(open: boolean): void;
  onCloseAutoFocus?: (event: Event) => void;
}

const notificationsKey = (userId: string) => ['notifications', userId] as const;

export function NotificationsMenu({
  userId,
  open,
  onOpenChange,
  onCloseAutoFocus,
}: NotificationsMenuProps) {
  const api = useApi();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const latestQuery = useQuery({
    queryKey: [...notificationsKey(userId), 'latest'],
    queryFn: ({ signal }) => api.notifications.list({ limit: 5 }, signal),
    staleTime: 30_000,
  });

  const unreadQuery = useQuery({
    queryKey: [...notificationsKey(userId), 'unread'],
    queryFn: ({ signal }) => api.notifications.list({ unreadOnly: true, limit: 50 }, signal),
    staleTime: 30_000,
  });

  const invalidateNotifications = () =>
    queryClient.invalidateQueries({ queryKey: notificationsKey(userId) });

  const markRead = useMutation({
    mutationFn: (notificationId: string) => api.notifications.markRead(notificationId),
    onSuccess: () => {
      void invalidateNotifications();
    },
    onError: () => {
      notify.error(notificationsCopy.markReadError);
    },
  });

  const markAllRead = useMutation({
    mutationFn: () => api.notifications.markAllRead(),
    onSuccess: () => {
      void invalidateNotifications();
    },
    onError: () => {
      notify.error(notificationsCopy.markAllError);
    },
  });

  const unreadCount = unreadQuery.data?.items.length ?? 0;
  const badge = formatUnreadBadge(unreadCount);
  const latest = latestQuery.data?.items ?? [];

  const openNotification = (notification: Notification) => {
    if (!notification.read) {
      markRead.mutate(notification.id);
    }
    onOpenChange(false);
    if (notification.ticketId) {
      navigate(`/tickets/${notification.ticketId}`);
    } else {
      navigate('/notifications');
    }
  };

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <IconButton
          aria-label={notificationsCopy.triggerLabel(unreadCount)}
          aria-haspopup="dialog"
          className="relative"
        >
          <Bell aria-hidden="true" className="size-5" />
          {unreadCount > 0 ? (
            <span
              aria-hidden="true"
              data-badge={badge}
              className="notifications-badge absolute end-1 top-0.5 flex min-w-4 items-center justify-center rounded-full bg-danger-solid px-1 text-xs font-semibold leading-4 text-inverse"
            />
          ) : null}
        </IconButton>
      </PopoverTrigger>
      <PopoverContent
        aria-labelledby="notifications-menu-title"
        onCloseAutoFocus={onCloseAutoFocus}
        className="w-80 max-w-[calc(100vw-16px)] p-0"
      >
        <div className="flex items-center justify-between gap-2 border-b border-subtle px-3 py-2">
          <h2 id="notifications-menu-title" className="text-sm font-semibold text-primary">
            {notificationsCopy.heading}
          </h2>
          {unreadCount > 0 ? (
            <button
              type="button"
              disabled={markAllRead.isPending}
              onClick={() => markAllRead.mutate()}
              className="rounded-sm px-2 py-1 text-xs font-medium text-link hover:bg-subtle disabled:text-disabled"
            >
              {markAllRead.isPending
                ? notificationsCopy.markAllPending
                : notificationsCopy.markAllRead}
            </button>
          ) : null}
        </div>
        <div className="max-h-96 overflow-y-auto">
          {latestQuery.isPending ? (
            <p role="status" className="px-3 py-4 text-sm text-secondary">
              {notificationsCopy.loading}
            </p>
          ) : latestQuery.isError ? (
            <div className="space-y-2 px-3 py-4">
              <p role="alert" className="text-sm text-danger-fg">
                {notificationsCopy.loadError}
              </p>
              <button
                type="button"
                onClick={() => void latestQuery.refetch()}
                className="rounded-sm border border-default px-2 py-1 text-xs font-medium text-primary hover:bg-subtle"
              >
                {notificationsCopy.retry}
              </button>
            </div>
          ) : latest.length === 0 ? (
            <p className="px-3 py-4 text-sm text-secondary">{notificationsCopy.empty}</p>
          ) : (
            <ul className="divide-y divide-subtle">
              {latest.map((notification) => (
                <li key={notification.id}>
                  <button
                    type="button"
                    onClick={() => openNotification(notification)}
                    className="flex w-full flex-col gap-1 px-3 py-2.5 text-start hover:bg-subtle"
                  >
                    <span className="flex items-start justify-between gap-2">
                      <span
                        className={
                          notification.read
                            ? 'text-sm text-secondary'
                            : 'text-sm font-semibold text-primary'
                        }
                      >
                        {notification.title}
                      </span>
                      {!notification.read ? (
                        <span className="shrink-0 rounded-sm bg-brand-bg px-1.5 py-0.5 text-xs font-medium text-brand-fg">
                          {notificationsCopy.unread}
                        </span>
                      ) : null}
                    </span>
                    <span className="text-xs text-secondary">{notification.body}</span>
                    <span className="text-xs text-tertiary">
                      {formatRelativeTime(new Date(notification.createdAt))}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="border-t border-subtle px-3 py-2">
          <Link
            to="/notifications"
            onClick={() => onOpenChange(false)}
            className="text-sm font-medium text-link hover:underline"
          >
            {notificationsCopy.viewAll}
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  );
}
