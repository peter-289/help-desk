import { Link } from 'react-router-dom';

export default function ErrorPage() {
  return (
    <section aria-labelledby="error-title" className="mx-auto max-w-md space-y-3 py-10">
      <h1 id="error-title" className="text-2xl font-semibold text-primary">
        Something went wrong
      </h1>
      <p className="text-sm text-secondary">
        An unexpected error interrupted this screen. Try reloading the application.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="rounded-md border border-default bg-surface px-3 py-2 text-sm font-medium text-primary hover:bg-subtle"
        >
          Reload
        </button>
        <Link to="/" className="text-sm font-medium text-link hover:underline">
          Go to your home
        </Link>
      </div>
    </section>
  );
}
