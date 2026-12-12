const windowMs = 15 * 60_000;
const maxBuckets = 20_000;

export function createLoginLimiter() {
  const buckets = new Map<string, {count: number; expiresAt: number}>();
  let sweepAt = 0;

  return (client: string, account: string, now = Date.now()): number => {
    if (now >= sweepAt) {
      for (const [key, bucket] of buckets) {
        if (bucket.expiresAt <= now) buckets.delete(key);
      }
      sweepAt = now + 60_000;
    }

    const scopes = [
      {key: 'client:' + client, limit: 90},
      {key: JSON.stringify([client, account]), limit: 10},
    ];
    const entries = scopes.map(({key, limit}) => {
      const current = buckets.get(key);
      const active = current && current.expiresAt > now ? current : undefined;
      return {key, limit, active};
    });
    const wait = Math.max(0, ...entries.map(({active, limit}) =>
      active && active.count >= limit ? active.expiresAt - now : 0));
    if (wait) return Math.ceil(wait / 1000);
    if (buckets.size + entries.filter(({key}) => !buckets.has(key)).length > maxBuckets) return 60;
    for (const {key, active} of entries) {
      buckets.set(key, {count: (active?.count ?? 0) + 1, expiresAt: active?.expiresAt ?? now + windowMs});
    }
    return 0;
  };
}
