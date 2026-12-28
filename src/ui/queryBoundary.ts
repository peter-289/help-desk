import type { ReactNode } from 'react';

export interface QueryBoundaryProps<T> {
  data: T | undefined;
  error?: unknown;
  isLoading: boolean;
  isEmpty?: (data: T) => boolean;
  loading?: ReactNode;
  empty?: ReactNode;
  errorSlot?: ReactNode;
  children: ReactNode | ((data: T) => ReactNode);
}

/** Renders loading, empty, error or data slots for a query result. */
export function QueryBoundary<T>({
  data,
  error,
  isLoading,
  isEmpty,
  loading,
  empty,
  errorSlot,
  children,
}: QueryBoundaryProps<T>) {
  if (isLoading) {
    return loading ?? null;
  }
  if (error) {
    return errorSlot ?? null;
  }
  if (data === undefined || data === null || isEmpty?.(data)) {
    return empty ?? null;
  }
  return typeof children === 'function' ? children(data) : children;
}
