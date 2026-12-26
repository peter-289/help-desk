export function ConfigErrorPage({ message }: { message: string }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas p-6">
      <section className="max-w-lg rounded-lg border border-danger-border bg-danger-bg p-6 text-danger-fg">
        <h1 className="text-xl font-semibold">Configuration error</h1>
        <p className="mt-2 text-sm">{message}</p>
      </section>
    </main>
  );
}
