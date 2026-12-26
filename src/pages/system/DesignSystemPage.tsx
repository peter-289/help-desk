import { Button } from '../../ui';

export default function DesignSystemPage() {
  return (
    <section aria-labelledby="design-system-title" className="space-y-5">
      <div className="space-y-1">
        <h1 id="design-system-title" className="text-2xl font-semibold text-primary">
          Design system
        </h1>
        <p className="text-sm text-secondary">
          Semantic tokens and component previews for the HelpDesk interface.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-subtle bg-surface p-4">
        <Button tone="brand" variant="solid">
          Primary action
        </Button>
        <Button tone="neutral" variant="outline">
          Secondary action
        </Button>
        <Button tone="danger" variant="ghost">
          Destructive action
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-md border border-success-border bg-success-bg p-3 text-sm text-success-fg">
          Success status
        </div>
        <div className="rounded-md border border-warning-border bg-warning-bg p-3 text-sm text-warning-fg">
          Warning status
        </div>
        <div className="rounded-md border border-danger-border bg-danger-bg p-3 text-sm text-danger-fg">
          Danger status
        </div>
        <div className="rounded-md border border-info-border bg-info-bg p-3 text-sm text-info-fg">
          Info status
        </div>
      </div>
    </section>
  );
}
