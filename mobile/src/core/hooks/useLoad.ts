import { useFocusEffect } from "expo-router";
import { useCallback, useLayoutEffect, useRef, useState } from "react";

/**
 * Loads on focus and whenever `deps` change. Only the newest load may write state: an older response, or one that
 * finishes after the screen lost focus, is ignored. `reload()` returns the promise so callers can await a refresh.
 * With `pollMs` the screen also re-reads silently every `pollMs` while it is focused (never in the background):
 * a silent read shows no spinner, and if it fails the data already on screen stays.
 */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[], pollMs?: number) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const generation = useRef(0);
  const active = useRef<number | null>(null);
  const focused = useRef(false);
  const request = useRef(fn);
  const previousDeps = useRef(deps);
  const run = useCallback((silent: boolean) => {
    if (silent && active.current !== null) return Promise.resolve();
    const mine = ++generation.current;
    active.current = mine;
    if (!silent) {
      setLoading(true);
      setError(null);
    }
    return Promise.resolve().then(request.current)
      .then((d) => {
        if (mine !== generation.current) return;
        setData(d);
        if (silent) setError(null);
      })
      .catch((e) => {
        if (mine === generation.current && !silent) setError(e?.message ?? "Error");
      })
      .finally(() => {
        if (active.current === mine) active.current = null;
        if (mine === generation.current && !silent) setLoading(false);
      });
  }, []);
  const reload = useCallback(() => run(false), [run]);
  useLayoutEffect(() => {
    request.current = fn;
    const previous = previousDeps.current;
    if (previous.length === deps.length && deps.every((item, index) => Object.is(item, previous[index]))) return;
    previousDeps.current = deps;
    if (focused.current) void reload();
  });
  // Reload whenever the screen regains focus so lists reflect edits made on a pushed screen.
  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      void reload();
      const timer = pollMs ? setInterval(() => run(true), pollMs) : null;
      return () => {
        generation.current++;
        active.current = null;
        focused.current = false;
        if (timer) clearInterval(timer);
      };
    }, [reload, run, pollMs])
  );
  return { data, error, loading, reload };
}
