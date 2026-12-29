export function isLandingAdAnalyticsEnabled(): boolean {
  try {
    const flag = (import.meta as any)?.env?.VITE_LANDING_AD_ANALYTICS_ENABLED;
    if (flag === 'false' || flag === '0') return false;
    return true;
  } catch {
    return true;
  }
}
