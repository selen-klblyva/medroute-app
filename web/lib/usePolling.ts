"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, apiFetch } from "./api";
import { POLL_MS } from "./config";

export type PollState<T> = {
  data: T | null;
  /** True after a failed request; polling keeps retrying until it succeeds. */
  reconnecting: boolean;
  /** HTTP status of the last failure (401 → session expired), else null. */
  errorStatus: number | null;
  refresh: () => void;
};

/** Polls `url` every `intervalMs` (default 1.5 s) with automatic retry. Pass null to pause. */
export function usePolling<T>(url: string | null, intervalMs: number = POLL_MS): PollState<T> {
  const [data, setData] = useState<T | null>(null);
  const [reconnecting, setReconnecting] = useState(false);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const tick = useRef<() => void>(() => {});

  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const run = async () => {
      const started = Date.now();
      clearTimeout(timer);
      try {
        const next = await apiFetch<T>(url);
        if (cancelled) return;
        setData(next);
        setReconnecting(false);
        setErrorStatus(null);
      } catch (e) {
        if (cancelled) return;
        setReconnecting(true);
        setErrorStatus(e instanceof ApiError ? e.status : null);
      }
      // Fixed rate: request latency counts toward the interval.
      if (!cancelled) timer = setTimeout(run, Math.max(0, intervalMs - (Date.now() - started)));
    };
    tick.current = run;
    run();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [url, intervalMs]);

  const refresh = useCallback(() => tick.current(), []);
  return { data, reconnecting, errorStatus, refresh };
}
