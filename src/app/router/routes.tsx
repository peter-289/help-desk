import type { ComponentType } from 'react';
import { createBrowserRouter, Outlet, type RouteObject } from 'react-router-dom';
import App from '../App';
import AppShell from '../layouts/AppShell';
import AuthLayout from '../layouts/AuthLayout';
import PublicLayout from '../layouts/PublicLayout';
import { RequireAuth, RequireFeature, RequirePermission } from './guards';

function lazyPage(loader: () => Promise<{ default: ComponentType }>) {
  return async () => {
    const module = await loader();
    return { Component: module.default };
  };
}

const ProtectedOutlet = () => <Outlet />;

export const appRoutes: RouteObject[] = [
  {
    path: '/',
    element: <App />,
    children: [
      {
        element: <AuthLayout />,
        children: [
          {
            path: 'login',
            lazy: lazyPage(() => import('../../pages/public/LoginPage')),
          },
          {
            path: 'register',
            lazy: lazyPage(() => import('../../pages/public/RegisterPage')),
          },
          {
            path: 'verify-email',
            lazy: lazyPage(() => import('../../pages/public/VerifyEmailPage')),
          },
          {
            path: 'mfa',
            lazy: lazyPage(() => import('../../pages/public/MfaPage')),
          },
          {
            path: 'forgot-password',
            lazy: lazyPage(() => import('../../pages/public/ForgotPasswordPage')),
          },
          {
            path: 'reset-password',
            lazy: lazyPage(() => import('../../pages/public/ResetPasswordPage')),
          },
        ],
      },
      {
        element: <PublicLayout />,
        children: [
          {
            path: 'forbidden',
            lazy: lazyPage(() => import('../../pages/system/ForbiddenPage')),
          },
          {
            path: 'error',
            lazy: lazyPage(() => import('../../pages/system/ErrorPage')),
          },
          {
            element: (
              <RequireFeature flag="demoMode">
                <Outlet />
              </RequireFeature>
            ),
            children: [
              {
                path: 'demo',
                lazy: lazyPage(() => import('../../pages/demo/DemoPage')),
              },
              {
                path: 'demo/stories',
                lazy: lazyPage(() => import('../../pages/demo/DemoStoriesPage')),
              },
            ],
          },
          {
            element: (
              <RequireFeature flag="designSystem">
                <Outlet />
              </RequireFeature>
            ),
            children: [
              {
                path: 'design-system',
                lazy: lazyPage(() => import('../../pages/system/DesignSystemPage')),
              },
            ],
          },
          {
            path: '*',
            lazy: lazyPage(() => import('../../pages/system/NotFoundPage')),
          },
        ],
      },
      {
        element: (
          <RequireAuth>
            <AppShell />
          </RequireAuth>
        ),
        children: [
          {
            index: true,
            lazy: lazyPage(() => import('../../pages/requester/HomePage')),
          },
          {
            path: 'tickets',
            lazy: lazyPage(() => import('../../pages/requester/TicketsPage')),
          },
          {
            element: (
              <RequirePermission permission="ticket:create">
                <ProtectedOutlet />
              </RequirePermission>
            ),
            children: [
              {
                path: 'tickets/new',
                lazy: lazyPage(() => import('../../pages/requester/NewTicketPage')),
              },
            ],
          },
          {
            element: (
              <RequirePermission
                anyOf={['ticket:read:own', 'ticket:read:assigned', 'ticket:read:any']}
              >
                <ProtectedOutlet />
              </RequirePermission>
            ),
            children: [
              {
                path: 'tickets/:ticketId',
                lazy: lazyPage(() => import('../../pages/staff/TicketDetailPage')),
              },
            ],
          },
          {
            element: (
              <RequirePermission permission="appointment:read:own">
                <ProtectedOutlet />
              </RequirePermission>
            ),
            children: [
              {
                path: 'appointments',
                lazy: lazyPage(() => import('../../pages/requester/AppointmentsPage')),
              },
            ],
          },
          {
            element: (
              <RequirePermission anyOf={['ticket:read:unassigned', 'ticket:read:any']}>
                <ProtectedOutlet />
              </RequirePermission>
            ),
            children: [
              {
                path: 'queue',
                lazy: lazyPage(() => import('../../pages/staff/QueuePage')),
              },
            ],
          },
          {
            element: (
              <RequirePermission anyOf={['ticket:read:assigned', 'ticket:read:any']}>
                <ProtectedOutlet />
              </RequirePermission>
            ),
            children: [
              {
                path: 'schedule',
                lazy: lazyPage(() => import('../../pages/staff/SchedulePage')),
              },
            ],
          },
          {
            element: (
              <RequirePermission permission="metrics:read">
                <ProtectedOutlet />
              </RequirePermission>
            ),
            children: [
              {
                path: 'admin',
                lazy: lazyPage(() => import('../../pages/admin/AdminPage')),
              },
            ],
          },
          {
            element: (
              <RequirePermission permission="ticket:read:any">
                <ProtectedOutlet />
              </RequirePermission>
            ),
            children: [
              {
                path: 'admin/tickets',
                lazy: lazyPage(() => import('../../pages/admin/AdminTicketsPage')),
              },
            ],
          },
          {
            element: (
              <RequirePermission permission="user:read">
                <ProtectedOutlet />
              </RequirePermission>
            ),
            children: [
              {
                path: 'admin/users',
                lazy: lazyPage(() => import('../../pages/admin/AdminUsersPage')),
              },
            ],
          },
          {
            element: (
              <RequirePermission permission="category:manage">
                <ProtectedOutlet />
              </RequirePermission>
            ),
            children: [
              {
                path: 'admin/categories',
                lazy: lazyPage(() => import('../../pages/admin/AdminCategoriesPage')),
              },
            ],
          },
          {
            element: (
              <RequirePermission permission="audit:read">
                <ProtectedOutlet />
              </RequirePermission>
            ),
            children: [
              {
                path: 'admin/audit',
                lazy: lazyPage(() => import('../../pages/admin/AdminAuditPage')),
              },
            ],
          },
          {
            path: 'account/profile',
            lazy: lazyPage(() => import('../../pages/account/AccountProfilePage')),
          },
          {
            path: 'account/security',
            lazy: lazyPage(() => import('../../pages/account/AccountSecurityPage')),
          },
          {
            path: 'account/notifications',
            lazy: lazyPage(() => import('../../pages/account/AccountNotificationsPage')),
          },
          {
            path: 'notifications',
            lazy: lazyPage(() => import('../../pages/requester/NotificationsPage')),
          },
        ],
      },
    ],
  },
];

export const router = createBrowserRouter(appRoutes);
