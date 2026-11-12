"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Live ETA countdown. The server value (simulated minutes along the polyline) arrives every
 * poll; between polls we extrapolate with the rate observed between the last two samples
 * (simulated minutes per real ms, i.e. DEMO_SPEED), so the display ticks every 250 ms.
 */
export function useCountdown(minutes: number | null, live: boolean): number | null {
  const sample = useRef<{ v: number; at: number; rate: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (minutes == null) {
      sample.current = null;
      return;
    }
    const at = Date.now();
    const prev = sample.current;
    let rate = prev?.rate ?? 0;
    if (prev && live && minutes < prev.v && at > prev.at) rate = (prev.v - minutes) / (at - prev.at);
    sample.current = { v: minutes, at, rate: live ? rate : 0 };
  }, [minutes, live]);

  useEffect(() => {
    if (!live) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [live]);

  const s = sample.current;
  if (minutes == null || !s) return minutes;
  return Math.max(0, s.v - s.rate * Math.max(0, now - s.at));
}
