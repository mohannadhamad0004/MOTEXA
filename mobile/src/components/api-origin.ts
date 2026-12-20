export function getApiOrigin() {
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, '');
  if (configured) return configured;
  if (typeof window !== 'undefined' && /^https?:$/.test(window.location?.protocol)) {
    return window.location.origin;
  }
  return undefined;
}
