/** Hosted deployments must explicitly run in development to accept indoor positions. */
export function indoorTrackingSession(id: string, indoor: boolean) {
  return indoor ? 'indoor:' + id : id;
}

export function isIndoorTrackingSession(id: string | null | undefined) {
  return id?.startsWith('indoor:') === true;
}

export function permitsIndoorTracking(): boolean {
  return (process.env.NODE_ENV ?? (process.env.npm_lifecycle_event === 'dev' ? 'development' : '')) === 'development';
}
