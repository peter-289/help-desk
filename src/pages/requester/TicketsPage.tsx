import { Button } from '../../ui';

export default function TicketsPage() {
  return (
    <section aria-labelledby="tickets-title" className="mx-auto max-w-5xl space-y-2">
      <h1 id="tickets-title" className="text-2xl font-semibold text-primary">
        My tickets
      </h1>
      <p className="text-sm text-secondary">
        Status tabs, search, filters and pagination. Your open and resolved tickets.
      </p>
      <div className="grid grid-cols-2 gap-4 mb-4">
        <div>
          <Button tone="brand" variant="outline">
            Open tickets
          </Button>
        </div>
        <div>
          <Button tone="neutral" variant="outline">
            Resolved
          </Button>
        </div>
      </div>
      <p className="text-sm text-secondary">Status tabs, search, filters and pagination.</p>
    </section>
  );
}
