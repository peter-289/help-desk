import type { Env } from './env';

export interface FeatureFlags {
  designSystem: boolean;
  demoMode: boolean;
}

export function getFeatureFlags(env: Env): FeatureFlags {
  return {
    designSystem: env.VITE_ENABLE_DESIGN_SYSTEM === 'true',
    demoMode: env.VITE_DEMO_MODE === 'true',
  };
}
