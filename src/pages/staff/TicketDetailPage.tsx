import { useParams } from 'react-router-dom';

export default function TicketDetailPage() {
  const { ticketId } = useParams();
  return (
    <section aria-labelledby="ticket-detail-title" className="mx-auto max-w-5xl space-y-2">
      <h1 id="ticket-detail-title" className="text-2xl font-semibold text-primary">
        Ticket detail
      </h1>
      <p className="text-sm text-secondary">
        Timeline, solution, comments and appointments{ticketId ? ` for ${ticketId}` : ''}.
      </p>
    </section>
  );
}
