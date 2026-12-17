/**
 * Feature gate for VCET ERP integration.
 *
 * Kept disabled in production builds until live VCET ERP endpoint
 * verification and institutional authorization are complete.
 * Override explicitly via EXPO_PUBLIC_ERP_ENABLED ('true' | 'false').
 */
export function isErpFeatureEnabled(): boolean {
  if (process.env.EXPO_PUBLIC_ERP_ENABLED === 'true') return true;
  if (process.env.EXPO_PUBLIC_ERP_ENABLED === 'false') return false;
  return __DEV__;
}
