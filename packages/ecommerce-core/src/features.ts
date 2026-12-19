import type { FeatureFlagKey, FeatureFlags } from '@platform/shared-types';

export function isFeatureEnabled(features: FeatureFlags, key: FeatureFlagKey): boolean {
  return features[key] === true;
}

export function getEnabledFeatures(features: FeatureFlags): FeatureFlagKey[] {
  return (Object.entries(features) as [FeatureFlagKey, boolean | undefined][])
    .filter(([, enabled]) => enabled === true)
    .map(([key]) => key);
}
