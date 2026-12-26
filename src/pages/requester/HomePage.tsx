import { Link, Navigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { useAuth } from '../../features/auth';

export default function HomePage() {
  const { principal } = useAuth();
  if (!principal) {
    return null;
  }
  if (principal.roles.includes('admin')) {
    return <Navigate to="/admin" replace />;
  }
  if (principal.roles.includes('helper')) {
    return <Navigate to="/queue" replace />;
  }
  return (
    <section aria-labelledby="home-title" className="mx-auto max-w-4xl space-y-4">
      <div className="space-y-1">
        <h1 id="home-title" className="text-2xl font-semibold text-primary">
          Home
        </h1>
        <p className="text-sm text-secondary">
          Welcome back, {principal.displayName}. Raise a new ticket or follow your open requests.
        </p>
      </div>
      <div className="flex flex-wrap gap-3">
        <Link
          to="/tickets/new"
          className="inline-flex items-center gap-2 rounded-md border border-brand-border bg-brand-solid px-3 py-2 text-sm font-medium text-inverse hover:bg-brand-bg hover:text-brand-fg"
        >
          <Plus aria-hidden="true" className="size-4" />
          New ticket
        </Link>
        <Link
          to="/tickets"
          className="inline-flex items-center rounded-md border border-default bg-surface px-3 py-2 text-sm font-medium text-primary hover:bg-subtle"
        >
          My tickets
        </Link>
      </div>
    </section>
  );
}
