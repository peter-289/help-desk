import { Fragment, createElement, useState, type ReactNode } from 'react';

/** Placeholder error boundary; FE-3 replaces it with the full feedback implementation. */
export function ErrorBoundary({ children }: { children?: ReactNode }) {
  return createElement(Fragment, null, children);
}

export function useErrorBoundary() {
  const [error] = useState<Error | null>(null);
  return { hasError: error !== null, error, resetError: () => undefined };
}
