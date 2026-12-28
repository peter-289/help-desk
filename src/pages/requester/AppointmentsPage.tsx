import { Button } from '../../ui';

export default function AppointmentsPage() {
  return (
    <section aria-labelledby="appointments-title" className="mx-auto max-w-5xl space-y-2">
      <h1 id="appointments-title" className="text-2xl font-semibold text-primary">
        Appointments
      </h1>
      <p className="text-sm text-secondary">
        Upcoming and past visits. Add them to your calendar.
      </p>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <Button tone="brand" variant="outline">
            Upcoming
          </Button>
        </div>
        <div>
          <Button tone="neutral" variant="outline">
            Past
          </Button>
        </div>
      </div>
    </section>
  );
}
