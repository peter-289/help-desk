import { Link } from 'react-router-dom';

export default function HomePage() {
  return (
    <main className="mx-auto max-w-3xl p-6">
      <h1 className="text-2xl font-semibold text-primary">HelpDesk</h1>
      <p className="mt-2 text-secondary">Welcome to the HelpDesk demo.</p>
      <div className="mt-4">
        <Link
          to="/tickets/new"
          className="inline-flex items-center justify-center rounded-md border border-brand-border bg-brand-solid px-3 py-2 text-sm font-medium text-brand-fg"
        >
          New ticket
        </Link>
      </div>
    </main>
  );
}
