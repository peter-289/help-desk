/**
 * QueryBoundary - renders based on TanStack Query state.
 * Props: query result, loading, empty, error render slots, isEmpty predicate.
 *
 * Usage:
 * const { data, error, isLoading } = useQuery(...);
 * <QueryBoundary
 *   data={data}
 *   error={error}
 *   isLoading={isLoading}
 *   loading={function () { return React.createElement('div'); }}
 *   empty={function () { return React.createElement('div'); }}
 *   error={function () { return React.createElement('div'); }}
 * />
 */
export function QueryBoundary(_data, _error, _isLoading, _children, _loading, _empty, _isEmpty) {
  if (_isLoading) {
    return _loading ?? null;
  }
  if (_data === undefined || _data === null) {
    return _empty ?? null;
  }
  if (_isEmpty && _isEmpty(_data)) {
    return _empty ?? null;
  }
  return _children ?? _data;
}
