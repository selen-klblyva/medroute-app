import { useEffect, useState } from "react";
import { apiFetch } from "./api";
import { POLL_MS } from "./config";

/** Polls `path` every `intervalMs` (default 1.5 s); keeps retrying on failure. */
export function usePolling<T>(path: string | null, intervalMs: number = POLL_MS) {
  const [data, setData] = useState<T | null>(null);
  const [reconnecting, setReconnecting] = useState(false);

  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const run = async () => {
      const started = Date.now();
      try {
        const next = await apiFetch<T>(path);
        if (cancelled) return;
        setData(next);
        setReconnecting(false);
      } catch {
        if (!cancelled) setReconnecting(true);
      }
      // Fixed rate: request latency counts toward the interval.
      if (!cancelled) timer = setTimeout(run, Math.max(0, intervalMs - (Date.now() - started)));
    };
    run();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [path, intervalMs]);

  return { data, reconnecting };
}
