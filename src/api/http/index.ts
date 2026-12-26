import type { HelpdeskApi, SessionEndReason } from '../ports';

export interface HttpApiOptions {
  baseUrl: string;
  timeoutMs: number;
}

export function createHttpApi(_options: HttpApiOptions): HelpdeskApi {
  const listeners = new Set<(reason: SessionEndReason) => void>();

  // Temporary placeholder until the HTTP adapter milestone replaces this module.
  const placeholder = {
    auth: {
      async getMe() {
        throw new Error('HTTP adapter not implemented yet');
      },
      async logout() {
        listeners.forEach((listener) => listener('user_action'));
      },
    },
    onSessionChange(listener: (reason: SessionEndReason) => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };

  return placeholder as unknown as HelpdeskApi;
}
