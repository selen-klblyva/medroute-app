"use client";

import dynamic from "next/dynamic";
import type { CityOverview } from "@/lib/city";

/** Plain grid shown while Leaflet loads (CLAUDE.md: grid fallback). */
function GridFallback() {
  return (
    <div
      className="h-full min-h-[14rem] rounded-ds-panel border border-ds-border bg-[#EEF3F7]"
      style={{
        backgroundImage:
          "linear-gradient(#D9E2EA 1px, transparent 1px), linear-gradient(90deg, #D9E2EA 1px, transparent 1px)",
        backgroundSize: "1.5rem 1.5rem",
      }}
    />
  );
}

const CityMap = dynamic(() => import("./CityMap"), { ssr: false, loading: GridFallback });

export default function CityMapPanel({ data }: { data: CityOverview }) {
  return <CityMap data={data} />;
}
