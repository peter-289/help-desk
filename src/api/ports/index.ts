import type { Principal } from '../../domain';

export type SessionEndReason = 'expired' | 'revoked' | 'reuse_detected' | 'user_action';

export interface HelpdeskApi {
  auth: {
    getMe(): Promise<Principal>;
    logout(): Promise<void>;
  };
  onSessionChange(listener: (reason: SessionEndReason) => void): () => void;
}
