import { Link } from 'react-router-dom';
import { demoCopy } from '../../features/demo';

export default function DemoStoriesPage() {
  return (
    <section aria-labelledby="stories-title" className="space-y-3">
      <h1 id="stories-title" className="text-2xl font-semibold text-primary">
        {demoCopy.storiesTitle}
      </h1>
      <p className="max-w-3xl text-sm text-secondary">{demoCopy.storiesDescription}</p>
      <Link to="/demo" className="inline-block text-sm font-medium text-link hover:underline">
        {demoCopy.backToDemo}
      </Link>
    </section>
  );
}
