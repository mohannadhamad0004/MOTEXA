/** Both clients append /api themselves. A web build may share its server's origin. */
export function getApiOrigin() {
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, "").replace(/\/api$/, "");
  if (configured) return configured;
  if (typeof window !== "undefined" && /^https?:$/.test(window.location?.protocol)) {
    return window.location.origin;
  }
  return undefined;
}
