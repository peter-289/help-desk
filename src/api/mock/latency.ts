import type { LatencyProfile } from '../ports';

export interface LatencyController {
  getProfile(): LatencyProfile;
  setProfile(profile: LatencyProfile): void;
  wait(signal?: AbortSignal): Promise<void>;
}

export function abortableDelay(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) {
    if (signal?.aborted) {
      return Promise.reject(new DOMException('The operation was aborted.', 'AbortError'));
    }
    return Promise.resolve();
  }
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('The operation was aborted.', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('The operation was aborted.', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function pickLatency(profile: LatencyProfile, random: () => number): number {
  if (profile === 'off') {
    return 0;
  }
  if (profile === 'fast') {
    return 30 + Math.floor(random() * 51);
  }
  if (profile === 'slow') {
    return 1200 + Math.floor(random() * 1801);
  }
  if (random() < 0.1) {
    return 800;
  }
  return 120 + Math.floor(random() * 331);
}

export function createLatencyController(
  initial: LatencyProfile,
  random: () => number = Math.random,
): LatencyController {
  let profile: LatencyProfile = initial;

  return {
    getProfile: () => profile,
    setProfile(next) {
      profile = next;
    },
    async wait(signal) {
      const ms = pickLatency(profile, random);
      await abortableDelay(ms, signal);
    },
  };
}
