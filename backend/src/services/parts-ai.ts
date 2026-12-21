import { createHash } from "node:crypto";

type Feature = "intent" | "listing" | "garage" | "inventory" | "tow-intake" | "tow-reviews";
type Outcome<T> = { value: T; issue?: never } | { value: null; issue: "busy" | "unavailable" | "invalid" };
type Job = { feature: Feature; start: () => void; reject: () => void };
type Shared = { result: Promise<Outcome<unknown>>; listeners: number };
type Config = { concurrency: number; timeoutMs: number; queueMs: number; cooldownMs: number; cacheMs: number };

const concurrency = Number(process.env.PARTS_AI_CONCURRENCY);
const defaults: Config = {
  concurrency: Number.isInteger(concurrency) && concurrency >= 1 && concurrency <= 4 ? concurrency : 1,
  timeoutMs: 10_000, queueMs: 5_000, cooldownMs: 15_000, cacheMs: 300_000,
};
const perFeature = { intent: 4, listing: 2, garage: 2, inventory: 1, "tow-intake": 2, "tow-reviews": 1 };

// Each decoder returns only validated categories, offsets or indices. Never cache
// raw prompts, account data, model prose, prices, stock, or personalized responses.
export class PartsAI {
  private readonly config: Config;
  private readonly queue: Job[] = [];
  private readonly pending = new Map<string, Shared>();
  private readonly cache = new Map<string, { expires: number; value: unknown }>();
  private active = 0;
  private failures = 0;
  private retryAt = 0;
  private readonly counts = { started: 0, joined: 0, cached: 0, rejected: 0, invalid: 0, unavailable: 0, timeout: 0, cooldown: 0 };

  constructor(config: Partial<Config> = {}) {
    this.config = { ...defaults, ...config };
  }

  stats() {
    return { ...this.counts, running: this.active, queued: this.queue.length, cooling: Date.now() < this.retryAt };
  }

  run<T>(feature: Feature, input: string, work: (signal: AbortSignal) => Promise<T | null>): Promise<Outcome<T>> {
    // Tow suggestions are optional. Bound the total wait including queue time
    // so a stalled model does not hold up a roadside form or the shared CPU.
    const tow = feature === "tow-intake" || feature === "tow-reviews";
    const timeoutMs = tow ? Math.min(5_000, this.config.timeoutMs) : this.config.timeoutMs;
    const queueMs = tow ? Math.min(2_500, this.config.queueMs) : this.config.queueMs;
    const key = feature + ":" + createHash("sha256").update(input).digest("hex");
    const now = Date.now();
    const saved = this.cache.get(key);
    if (saved && saved.expires > now) {
      this.counts.cached++;
      return Promise.resolve({ value: saved.value as T });
    }
    const existing = this.pending.get(key);
    if (existing && existing.listeners < 2048) {
      existing.listeners++;
      this.counts.joined++;
      return existing.result as Promise<Outcome<T>>;
    }
    if (this.retryAt > now || (this.retryAt && this.active)) {
      this.counts.cooldown++;
      return Promise.resolve({ value: null, issue: "unavailable" });
    }
    if (existing || this.queue.filter(j => j.feature === feature).length >= perFeature[feature]) {
      this.counts.rejected++;
      return Promise.resolve({ value: null, issue: "busy" });
    }

    // Publish the promise before starting work, even for synchronous failures.
    let resolve!: (v: Outcome<T>) => void;
    const result = new Promise<Outcome<T>>(r => { resolve = r; });
    this.pending.set(key, { result, listeners: 1 });
    const finish = (v: Outcome<T>) => {
      this.pending.delete(key);
      resolve(v);
    };
    const job: Job = {
      feature,
      reject: () => {
        clearTimeout(timer);
        this.counts.rejected++;
        finish({ value: null, issue: "busy" });
      },
      start: () => {
        clearTimeout(timer);
        const remaining = timeoutMs - (Date.now() - now);
        if (remaining <= 0 || Date.now() - now > queueMs) {
          job.reject();
          this.queue.shift()?.start();
          return;
        }
        this.active++;
        this.counts.started++;
        const signal = AbortSignal.timeout(remaining);
        const execute = async () => {
          try {
            const value = await work(signal);
            signal.throwIfAborted();
            this.failures = this.retryAt = 0;
            if (value === null) {
              this.counts.invalid++;
              finish({ value: null, issue: "invalid" });
            } else {
              if (this.cache.size >= 512) this.cache.delete(this.cache.keys().next().value!);
              this.cache.set(key, { expires: Date.now() + this.config.cacheMs, value });
              finish({ value });
            }
          } catch {
            if (signal.aborted) this.counts.timeout++;
            else this.counts.unavailable++;
            if (++this.failures >= 2) {
              this.retryAt = Date.now() + this.config.cooldownMs;
              for (const queued of this.queue.splice(0)) queued.reject();
            }
            finish({ value: null, issue: "unavailable" });
          } finally {
            this.active--;
            this.queue.shift()?.start();
          }
        };
        void execute();
      },
    };
    const timer = setTimeout(() => {
      const index = this.queue.indexOf(job);
      if (index >= 0) {
        this.queue.splice(index, 1);
        job.reject();
      }
    }, Math.min(queueMs, timeoutMs));
    if (this.active < this.config.concurrency) job.start();
    else this.queue.push(job);
    return result;
  }
}

// One scheduler per transport. In production parts and tow features use the same fetch.
const runtimes = new WeakMap<typeof fetch, PartsAI>();
export function partsAI(request = fetch) {
  let runtime = runtimes.get(request);
  if (!runtime) {
    runtime = new PartsAI();
    runtimes.set(request, runtime);
  }
  return runtime;
}

// Opt-in aggregate process counters only. No query text or user information.
if (process.env.PARTS_AI_METRICS === "1") {
  setInterval(() => console.info("[parts-ai]", partsAI().stats()), 60_000).unref();
}

// Keep the context and thread settings stable between features to avoid reloading
// the same local model. The endpoint is deliberately loopback only.
export function askPartsModel<T>(request: typeof fetch, feature: Feature, input: string,
  system: string, format: object, tokens: number, decode: (data: Record<string, unknown>) => T | null) {
  return partsAI(request).run(feature, input, async signal => {
    const response = await request("http://127.0.0.1:11434/api/chat", {
      method: "POST", redirect: "error", signal, headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: process.env.PARTS_AI_MODEL || "qwen3:1.7b", stream: false, think: false, format, keep_alive: "2m",
        options: {
          temperature: 0, num_thread: 4, num_ctx: 2048, num_predict: tokens,
          ...(process.env.PARTS_AI_DEVICE === "auto" ? {} : { num_gpu: 0 }),
        },
        messages: [{ role: "system", content: system }, { role: "user", content: input }],
      }),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error("Local model unavailable");
    }
    const content = (await response.json()).message?.content;
    if (typeof content !== "string" || content.length > 4096) return null;
    let data;
    try { data = JSON.parse(content); } catch { return null; }
    return data && typeof data === "object" && !Array.isArray(data) ? decode(data) : null;
  });
}
