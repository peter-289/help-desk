import { createContext, useContext, type ReactNode } from 'react';

export interface AppFeatureFlags {
  designSystem: boolean;
  demoMode: boolean;
}

const FeatureFlagsContext = createContext<AppFeatureFlags>({
  designSystem: false,
  demoMode: false,
});

export function FeatureFlagsProvider({
  flags,
  children,
}: {
  flags: AppFeatureFlags;
  children: ReactNode;
}) {
  return <FeatureFlagsContext.Provider value={flags}>{children}</FeatureFlagsContext.Provider>;
}

export function useFeatureFlags(): AppFeatureFlags {
  return useContext(FeatureFlagsContext);
}
