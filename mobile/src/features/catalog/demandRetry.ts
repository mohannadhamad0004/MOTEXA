type Result = { status: number; data: { code?: string } | null };

// No persistent queue or query history. Retry only an explicit classifier refusal,
// never account rate limits, ambiguous network failures or accepted submissions.
export async function submitDemandEvent(
  session: () => Promise<string | null>,
  post: (token: string) => Promise<Result>,
  wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms)),
  clock = Date.now,
) {
  const started = clock();
  const token = await session();
  if (!token) return;
  const first = await post(token);
  if (first.status !== 429 || first.data?.code !== "DEMAND_BUSY") return;
  // A narrow retry window makes the same customers collide again on a busy
  // model. Spread this single background retry over twenty seconds.
  await wait(5000 + Math.floor(Math.random() * 20_000));
  const now = clock();
  if (now - started > 35_000 || Math.floor(started / 86400000) !== Math.floor(now / 86400000)) return;
  if (await session() === token) await post(token);
}
