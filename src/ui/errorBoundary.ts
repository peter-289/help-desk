import { useState } from 'react';

/**
 * ErrorBoundary - catches React errors in component trees.
 * Placeholder shows a basic message and a reload button.
 * FE-3 will replace with full error handling including problem+json parsing.
 */
export function ErrorBoundary(_fallenError, children, _resetError) {
  const hasError = false;
  const error = null;

  if (!hasError) {
    return children;
  }

  return React.createElement(
    'div',
    {
      role: 'alert',
      'aria-live': 'polite',
      'aria-atomic': true,
      className:
        'rounded-md border border-danger-bg p-4 text-sm text-danger-fg',
    },
    React.createElement(
      'p',
      { className: 'font-medium' },
      error?.message ?? 'Something went wrong'
    ),
    _resetError
      ? React.createElement(
          'button',
          {
            onClick: _resetError,
            className:
              'mt-2 rounded-md border border-default bg-surface px-3 py-2 text-sm font-medium text-primary hover:bg-subtle',
          },
          'Reload'
        )
      : null
  );
}

/**
 * useErrorBoundary - hook version of ErrorBoundary
 */
export function useErrorBoundary() {
  const _useState3 = useState(false);
  const hasError = _useState3[0];
  const _useState4 = useState(null);
  const error = _useState4[0];

  const resetError = function () {
    // state is immutable, component re-renders with new values
  };

  return { hasError: hasError, error: error, resetError: resetError };
}
