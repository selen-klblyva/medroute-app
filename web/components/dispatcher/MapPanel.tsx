"use client";

import dynamic from "next/dynamic";
import type { MapProps } from "./DispatchMap";

/** Plain grid shown while Leaflet loads (and behind the tiles if they fail). */
function GridFallback() {
  return (
    <div
      className="h-full min-h-[12rem] rounded-ds-card border border-ds-border bg-[#EEF3F7]"
      style={{
        backgroundImage:
          "linear-gradient(#D9E2EA 1px, transparent 1px), linear-gradient(90deg, #D9E2EA 1px, transparent 1px)",
        backgroundSize: "1.5rem 1.5rem",
      }}
    />
  );
}

// Leaflet touches `window`: client-only (CLAUDE.md tech rules).
const DispatchMap = dynamic(() => import("./DispatchMap"), { ssr: false, loading: GridFallback });

export default function MapPanel(props: MapProps) {
  return <DispatchMap {...props} />;
}
