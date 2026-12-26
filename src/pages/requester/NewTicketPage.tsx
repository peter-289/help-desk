export default function NewTicketPage() {
  return (
    <section aria-labelledby="new-ticket-title" className="mx-auto max-w-3xl space-y-4">
      <h1 id="new-ticket-title" className="text-2xl font-semibold text-primary">
        New ticket
      </h1>
      <p className="text-sm text-secondary">
        Create a new support ticket.
      </p>
      <p className="text-sm text-secondary">
        Include an idempotency key to prevent double-submit if you refresh the page.
      </p>
    </section>
  );
}
