import { createContext } from 'react';
import type { AuthSessionResult, LoginResult, Principal } from '../../domain';
import type { DemoPersonaId, LoginInput } from '../../api/ports';

export type AuthStatus = 'restoring' | 'authenticated' | 'unauthenticated';

export type MfaChallengeKind = 'mfa_required' | 'mfa_enrollment_required';

export interface PendingChallenge {
  token: string;
  kind: MfaChallengeKind;
  next: string | null;
}

export interface AuthContextValue {
  status: AuthStatus;
  principal: Principal | null;
  pendingChallenge: PendingChallenge | null;
  login(input: LoginInput, next?: string | null): Promise<LoginResult>;
  signInPersona(persona: DemoPersonaId): Promise<Principal>;
  completeSession(result: AuthSessionResult): void;
  clearPendingChallenge(): void;
  signOut(): Promise<void>;
  refreshPrincipal(): Promise<Principal>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
