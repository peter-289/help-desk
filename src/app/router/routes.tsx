import { createBrowserRouter } from 'react-router-dom';
import App from '../App';
import { RequireAuth, RequirePermission } from './guards';
import HomePage from '../../pages/requester/HomePage';
import NewTicketPage from '../../pages/requester/NewTicketPage';
import LoginPage from '../../pages/public/LoginPage';
import RegisterPage from '../../pages/public/RegisterPage';
import QueuePage from '../../pages/staff/QueuePage';
import TicketDetailPage from '../../pages/staff/TicketDetailPage';
import SchedulePage from '../../pages/staff/SchedulePage';
import AdminPage from '../../pages/admin/AdminPage';
import NotFoundPage from '../../pages/system/NotFoundPage';
import ForbiddenPage from '../../pages/system/ForbiddenPage';

export const router = createBrowserRouter([
  {
    path: '/',
    element: <App />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'login', element: <LoginPage /> },
      { path: 'register', element: <RegisterPage /> },
      { path: 'forbidden', element: <ForbiddenPage /> },
      {
        path: 'tickets/new',
        element: (
          <RequireAuth>
            <RequirePermission permission="ticket:create">
              <NewTicketPage />
            </RequirePermission>
          </RequireAuth>
        ),
      },
      {
        path: 'queue',
        element: (
          <RequireAuth>
            <RequirePermission permission="ticket:read:unassigned">
              <QueuePage />
            </RequirePermission>
          </RequireAuth>
        ),
      },
      {
        path: 'tickets/:ticketId',
        element: (
          <RequireAuth>
            <RequirePermission permission="ticket:read:own">
              <TicketDetailPage />
            </RequirePermission>
          </RequireAuth>
        ),
      },
      {
        path: 'schedule',
        element: (
          <RequireAuth>
            <RequirePermission permission="ticket:read:assigned">
              <SchedulePage />
            </RequirePermission>
          </RequireAuth>
        ),
      },
      {
        path: 'admin',
        element: (
          <RequireAuth>
            <RequirePermission permission="metrics:read">
              <AdminPage />
            </RequirePermission>
          </RequireAuth>
        ),
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
