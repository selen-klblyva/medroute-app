import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "./api";
import { POLL_MS } from "./config";

/**
 * Polls `path` every 1.5 s (SPEC R7) while the screen is focused; keeps retrying on failure.
 * `offline` turns true after a failed request and back to false on the next success.
 */
export function usePolling<T>(path: string | null, intervalMs: number = POLL_MS) {
  const [data, setData] = useState<T | null>(null);
  const [offline, setOffline] = useState(false);
  const [focused, setFocused] = useState(true);
  const [kick, setKick] = useState(0);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  useEffect(() => {
    if (!path || !focused) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const run = async () => {
      const started = Date.now();
      try {
        const next = await apiFetch<T>(path);
        if (cancelled) return;
        setData(next);
        setOffline(false);
      } catch {
        if (!cancelled) setOffline(true);
      }
      // Fixed rate: request latency counts toward the interval.
      if (!cancelled) timer = setTimeout(run, Math.max(0, intervalMs - (Date.now() - started)));
    };
    run();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [path, intervalMs, focused, kick]);

  const retry = useCallback(() => setKick((k) => k + 1), []);
  return { data, offline, retry, setData };
}
