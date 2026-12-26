import { Link } from 'react-router-dom';

export default function ForbiddenPage() {
  return (
    <section aria-labelledby="forbidden-title" className="mx-auto max-w-md space-y-3 py-10">
      <h1 id="forbidden-title" className="text-2xl font-semibold text-primary">
        Forbidden
      </h1>
      <p className="text-sm text-secondary">
        You do not have access to this page (403). Your account role does not include the
        permission needed here.
      </p>
      <Link to="/" className="inline-block text-sm font-medium text-link hover:underline">
        Go to your home
      </Link>
    </section>
  );
}
