"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { Building2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AttributionControl, CircleMarker, MapContainer, Marker, TileLayer, Tooltip, useMap } from "react-leaflet";
import { LOAD_COLOR, loadLevel, type CityOverview } from "@/lib/city";
import { useI18n } from "@/lib/i18n";

const PRIORITY_DOT: Record<string, string> = { CRITICAL: "#B10A16", HIGH: "#DA2833", MEDIUM: "#E6AF36", LOW: "#6D7480" };

const hospSvg = renderToStaticMarkup(<Building2 width={14} height={14} color="#FFFFFF" strokeWidth={2.1} />);

function districtIcon(label: string, beds: string, color: string, below: boolean) {
  return L.divIcon({
    className: "",
    iconSize: [0, 0],
    html: `<div style="position:absolute;transform:translate(-13px,-13px);display:flex;${below ? "flex-direction:column;align-items:flex-start;" : ""}align-items:center;gap:4px;white-space:nowrap">
      <div style="width:26px;height:26px;border-radius:8px;background:${color};display:flex;align-items:center;justify-content:center;box-shadow:0 1px 4px rgba(11,21,35,.35);border:2px solid #fff">${hospSvg}</div>
      <div style="background:#fff;border-radius:6px;padding:2px 6px;box-shadow:0 1px 3px rgba(11,21,35,.3);font:600 10.5px Inter,system-ui,sans-serif;color:#0B1523;line-height:1.3">
        ${label} · <span style="font-weight:700;color:${color}">${beds}</span>
        <span style="margin-left:3px;background:#DA2833;color:#fff;border-radius:3px;padding:0 3px;font-size:8px;font-weight:700">DEMO</span>
      </div>
    </div>`,
  });
}

function Fit({ bounds }: { bounds: L.LatLngBounds }) {
  const map = useMap();
  const done = useRef(false);
  useEffect(() => {
    if (done.current || !bounds.isValid()) return;
    done.current = true; // fit once: polling must not reset the user's zoom
    map.fitBounds(bounds, { padding: [24, 24] });
  }, [bounds, map]);
  useEffect(() => {
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(map.getContainer());
    return () => ro.disconnect();
  }, [map]);
  return null;
}

export default function CityMap({ data }: { data: CityOverview }) {
  const { t } = useI18n();
  const [tilesFailed, setTilesFailed] = useState(false);
  const tileStats = useRef({ ok: 0, err: 0 });

  const districts = useMemo(
    () =>
      data.hospital_load_by_district.map((d) => ({
        ...d,
        lat: d.hospitals.reduce((s, h) => s + h.lat, 0) / d.hospitals.length,
        lng: d.hospitals.reduce((s, h) => s + h.lng, 0) / d.hospitals.length,
      })),
    [data.hospital_load_by_district],
  ).map((d, _i, all) => ({
    ...d,
    // Label goes below the icon when another district marker sits just east (avoids overlap).
    labelBelow: all.some((o) => o !== d && o.lng > d.lng && o.lng - d.lng < 0.05 && Math.abs(o.lat - d.lat) < 0.03),
  }));

  const bounds = useMemo(() => {
    const b = L.latLngBounds([]);
    for (const p of data.points) b.extend([p.lat, p.lng]);
    for (const d of districts) b.extend([d.lat, d.lng]);
    return b;
    // first fit only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.points.length]);

  return (
    <div
      className="relative isolate h-full min-h-[14rem] overflow-hidden rounded-ds-panel border border-ds-border bg-[#EEF3F7]"
      style={{
        backgroundImage:
          "linear-gradient(#D9E2EA 1px, transparent 1px), linear-gradient(90deg, #D9E2EA 1px, transparent 1px)",
        backgroundSize: "1.5rem 1.5rem",
      }}
      data-testid="city-map"
      data-tiles={tilesFailed ? "failed" : "ok"}
    >
      <MapContainer
        center={[40.405, 49.88]}
        zoom={11}
        zoomSnap={0.25}
        zoomControl={false}
        attributionControl={false}
        className="h-full w-full !bg-transparent [&_.leaflet-control-attribution]:!bg-white/70 [&_.leaflet-control-attribution]:!px-[0.2rem] [&_.leaflet-control-attribution]:!text-[0.42rem] [&_.leaflet-control-attribution]:!leading-tight"
      >
        <AttributionControl position="topright" prefix={false} />
        {!tilesFailed && (
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution="© OpenStreetMap"
            referrerPolicy="strict-origin-when-cross-origin"
            eventHandlers={{
              tileload: () => {
                tileStats.current.ok += 1;
              },
              tileerror: () => {
                tileStats.current.err += 1;
                if (tileStats.current.err >= 4 && tileStats.current.ok === 0) setTilesFailed(true);
              },
            }}
          />
        )}
        <Fit bounds={bounds} />

        {data.points.map((p, i) => (
          <CircleMarker
            key={i}
            center={[p.lat, p.lng]}
            radius={5}
            pathOptions={{ color: "#FFFFFF", weight: 1.5, fillColor: PRIORITY_DOT[p.priority] ?? "#DA2833", fillOpacity: 0.85 }}
          >
            <Tooltip direction="top">{`${t("city.district", { d: p.district })} · ${String(p.hour).padStart(2, "0")}:00`}</Tooltip>
          </CircleMarker>
        ))}

        {districts.map((d) => (
          <Marker
            key={d.district}
            position={[d.lat, d.lng]}
            zIndexOffset={800}
            icon={districtIcon(t("city.district", { d: d.district }), t("city.map.beds", { n: d.beds_available }), LOAD_COLOR[loadLevel(d.beds_available)], d.labelBelow)}
          >
            <Tooltip direction="bottom" offset={[0, 16]}>{d.hospitals.map((h) => `${h.name} (DEMO): ${h.beds_available}`).join(" · ")}</Tooltip>
          </Marker>
        ))}
      </MapContainer>

      {tilesFailed && (
        <span className="pointer-events-none absolute left-1/2 top-[0.5rem] z-[500] -translate-x-1/2 rounded-ds-chip bg-white/90 px-[0.4rem] py-[0.1rem] text-[0.52rem] text-ds-muted">
          {t("dsp.map.tilesFailed")}
        </span>
      )}
      <span className="pointer-events-none absolute left-[0.5rem] top-[0.5rem] z-[500] rounded-full bg-ds-amber-bg px-[0.45rem] py-[0.1rem] text-[0.56rem] font-semibold text-ds-amber-fg shadow-ds-card">
        {t("city.sim")}
      </span>
      <div className="pointer-events-none absolute bottom-[0.5rem] left-[0.5rem] z-[500] flex flex-wrap items-center gap-[0.45rem] rounded-ds-chip bg-white/95 px-[0.45rem] py-[0.2rem] text-[0.56rem] font-medium text-ds-body shadow-ds-card">
        <span>{t("city.map.legend")}</span>
        {([["low", "≥ 5"], ["mid", "3–4"], ["high", "≤ 2"]] as const).map(([k, label]) => (
          <span key={k} className="flex items-center gap-[0.2rem]">
            <span className="h-[0.55rem] w-[0.55rem] rounded-[0.15rem]" style={{ background: LOAD_COLOR[k] }} />
            {label}
          </span>
        ))}
        <span className="ml-[0.2rem] flex items-center gap-[0.2rem]">
          <span className="h-[0.5rem] w-[0.5rem] rounded-full border border-white bg-ds-red" />
          {t("city.map.calls")}
        </span>
      </div>
    </div>
  );
}
