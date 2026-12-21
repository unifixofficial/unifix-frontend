/**
 * Feature gate for VCET ERP integration.
 *
 * Enabled across development, preview, and production builds by default.
 * Override explicitly via EXPO_PUBLIC_ERP_ENABLED ('true' | 'false').
 */
export function isErpFeatureEnabled(): boolean {
  if (process.env.EXPO_PUBLIC_ERP_ENABLED === 'true') return true;
  if (process.env.EXPO_PUBLIC_ERP_ENABLED === 'false') return false;
  return true;
}
