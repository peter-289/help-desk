import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <section aria-labelledby="not-found-title" className="mx-auto max-w-md space-y-3 py-10">
      <h1 id="not-found-title" className="text-2xl font-semibold text-primary">
        Not found
      </h1>
      <p className="text-sm text-secondary">The page you requested does not exist (404).</p>
      <Link to="/" className="inline-block text-sm font-medium text-link hover:underline">
        Go to your home
      </Link>
    </section>
  );
}
