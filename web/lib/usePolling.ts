"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, apiFetch } from "./api";
import { POLL_MS } from "./config";

/** Statuses that are not connection problems: polling stops instead of retrying. */
const FINAL = new Set([401, 403, 404]);

export type PollState<T> = {
  data: T | null;
  /** True after a network/5xx failure; polling keeps retrying until it succeeds. */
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
        const status = e instanceof ApiError ? e.status : null;
        setErrorStatus(status);
        if (status !== null && FINAL.has(status)) {
          // 401 session gone, 403 no permission, 404 gone: not a connection problem; stop polling this url.
          setReconnecting(false);
          if (status === 404) setData(null);
          return;
        }
        setReconnecting(true);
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

/** Sends the tab to /login when any polled request answered 401 (apiFetch already cleared the session). */
export function useSessionExpiredRedirect(...statuses: (number | null)[]) {
  const router = useRouter();
  const expired = statuses.includes(401);
  useEffect(() => {
    if (expired) router.replace("/login");
  }, [expired, router]);
}
