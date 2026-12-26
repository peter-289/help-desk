import { useParams } from 'react-router-dom';
import { useAuth } from '../../features/auth';

export default function TicketDetailPage() {
  const { ticketId } = useParams();
  return (
    <section aria-labelledby="ticket-detail-title" className="mx-auto max-w-5xl space-y-4">
      <h1 id="ticket-detail-title" className="text-2xl font-semibold text-primary">
        Ticket detail
      </h1>
      <p className="text-sm text-secondary">
        Timeline, solution, comments and appointments.
      </p>
      {ticketId ? (
        <p className="text-sm text-secondary">
          Ticket detail for {ticketId}.
        </p>
      ) : null}
    </section>
  );
}
