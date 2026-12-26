import type { FailNextOptions, LatencyProfile } from '../ports';

export interface ScenarioController {
  setLatency(profile: LatencyProfile): void;
  failNext(options: FailNextOptions): void;
  goOffline(): void;
  expireSession(): void;
  advanceTime(days: number): string;
}

export interface PendingFailure extends FailNextOptions {
  id: number;
}

export interface ScenarioState {
  pendingFailures: PendingFailure[];
  offline: boolean;
  nextFailureId: number;
}

export function createScenarioState(): ScenarioState {
  return {
    pendingFailures: [],
    offline: false,
    nextFailureId: 1,
  };
}

export function takeFailure(state: ScenarioState, label: string): PendingFailure | null {
  const index = state.pendingFailures.findIndex(
    (failure) => failure.match === undefined || label.includes(failure.match),
  );
  if (index === -1) {
    return null;
  }
  const [failure] = state.pendingFailures.splice(index, 1);
  return failure ?? null;
}
