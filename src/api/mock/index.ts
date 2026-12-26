import type { Principal } from '../../domain';
import type { HelpdeskApi, SessionEndReason } from '../ports';

export interface MockApiOptions {
  latency: 'off' | 'fast' | 'realistic' | 'slow';
}

export function createMockApi(_options: MockApiOptions): HelpdeskApi {
  const listeners = new Set<(reason: SessionEndReason) => void>();

  const principal: Principal = {
    userId: 'user-1' as Principal['userId'],
    roles: ['requester'],
    permissions: ['ticket:create'],
    mfaVerifiedAt: null,
  };

  return {
    auth: {
      async getMe() {
        return principal;
      },
      async logout() {
        listeners.forEach((listener) => listener('user_action'));
      },
    },
    onSessionChange(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
