"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { Ambulance as AmbulanceIcon, LocateFixed, MapPin, Minus, Plus } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AttributionControl, Circle, MapContainer, Marker, Polyline, TileLayer, useMap } from "react-leaflet";
import type { Ambulance, LatLng, Route, Traffic } from "@/lib/dispatcher";
import { useI18n } from "@/lib/i18n";

/** Map line colours sampled from 03 (DESIGN_SYSTEM §1.1 traffic tokens). */
export const TRAFFIC_LINE: Record<Exclude<Traffic, null>, string> = {
  light: "#67B36D",
  medium: "#E7CE61",
  heavy: "#D53535",
};
const ROUTE_TEAL = "#0FA185";
const TWEEN_MS = 1400; // a bit shorter than the 1.5 s poll → continuous motion

/** Static geography labels shown in 03 (map annotation, not data). */
const DISTRICTS: { name: string; at: [number, number] }[] = [
  { name: "Nərimanov r.", at: [40.4135, 49.8925] },
  { name: "Yasamal r.", at: [40.3935, 49.8235] },
  { name: "Səbail r.", at: [40.3605, 49.8335] },
];
const BAY: [number, number] = [40.3555, 49.8745];

const ambSvg = renderToStaticMarkup(<AmbulanceIcon width={15} height={15} color="#DA2833" strokeWidth={2.1} />);
const pinSvg = renderToStaticMarkup(<MapPin width={30} height={30} fill="#DA2833" color="#FFFFFF" strokeWidth={1.6} />);

function ambulanceIcon(code: string, assigned: boolean) {
  return L.divIcon({
    className: "",
    iconSize: [0, 0],
    html: `<div data-amb="${code}" style="position:absolute;transform:translate(-12px,-12px);display:flex;align-items:center;gap:3px;white-space:nowrap">
      <div style="width:24px;height:24px;border-radius:7px;background:#fff;display:flex;align-items:center;justify-content:center;box-shadow:0 1px 4px rgba(11,21,35,.35);${assigned ? "outline:2px solid #0FA04F;" : ""}">${ambSvg}</div>
      <div style="background:${assigned ? "#027668" : "#0F7A55"};color:#fff;font:600 10px Inter,system-ui,sans-serif;padding:2px 5px;border-radius:5px;box-shadow:0 1px 3px rgba(11,21,35,.3)">${code}</div>
    </div>`,
  });
}

function patientIcon(label: string) {
  return L.divIcon({
    className: "",
    iconSize: [0, 0],
    html: `<div style="position:absolute;transform:translate(-15px,-29px);display:flex;align-items:flex-start;white-space:nowrap">
      ${pinSvg}
      <div style="margin-top:2px;background:#fff;color:#DA2833;border:1.5px solid #DA2833;font:600 10.5px Inter,system-ui,sans-serif;padding:1px 6px;border-radius:5px">${label}</div>
    </div>`,
  });
}

function textIcon(text: string, color: string, italic = false) {
  return L.divIcon({
    className: "",
    iconSize: [0, 0],
    html: `<div style="position:absolute;transform:translate(-50%,-50%);white-space:nowrap;font:500 11px Inter,system-ui,sans-serif;color:${color};${italic ? "font-style:italic;" : ""}text-shadow:0 0 3px #fff,0 0 3px #fff">${text}</div>`,
  });
}

/** Marker that tweens between polled positions (positions come from the API's polylines). */
function MovingAmbulance({ amb, assigned }: { amb: Ambulance; assigned: boolean }) {
  const ref = useRef<L.Marker | null>(null);
  const from = useRef<L.LatLng | null>(null);
  const target: [number, number] = [amb.position.lat, amb.position.lng];
  const icon = useMemo(() => ambulanceIcon(amb.code, assigned), [amb.code, assigned]);

  useEffect(() => {
    const m = ref.current;
    if (!m) return;
    const start = from.current ?? L.latLng(target);
    const end = L.latLng(target);
    from.current = end;
    if (start.equals(end)) {
      m.setLatLng(end);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / TWEEN_MS);
      m.setLatLng([start.lat + (end.lat - start.lat) * k, start.lng + (end.lng - start.lng) * k]);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target[0], target[1]]);

  return <Marker ref={ref} position={target} icon={icon} zIndexOffset={assigned ? 600 : 400} />;
}

function Controls({ center, bounds }: { center: LatLng; bounds: L.LatLngBounds }) {
  const map = useMap();
  const { t } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (box.current) L.DomEvent.disableClickPropagation(box.current);
  }, []);
  const btn =
    "flex h-[1.55rem] w-[1.55rem] items-center justify-center bg-white text-ds-ink hover:bg-ds-subtle";
  return (
    <div ref={box} className="absolute bottom-[0.5rem] right-[0.5rem] z-[500] flex flex-col items-center gap-[0.4rem]">
      <div className="overflow-hidden rounded-ds-chip shadow-ds-card">
        <button type="button" title={t("dsp.map.zoomIn")} className={btn} onClick={() => map.zoomIn()}>
          <Plus className="h-[0.85rem] w-[0.85rem]" strokeWidth={2.2} />
        </button>
        <div className="h-px bg-ds-divider" />
        <button type="button" title={t("dsp.map.zoomOut")} className={btn} onClick={() => map.zoomOut()}>
          <Minus className="h-[0.85rem] w-[0.85rem]" strokeWidth={2.2} />
        </button>
      </div>
      <button
        type="button"
        title={t("dsp.map.locate")}
        className={`${btn} rounded-full shadow-ds-card`}
        onClick={() => (bounds.isValid() ? map.fitBounds(bounds, { padding: [24, 24] }) : map.setView([center.lat, center.lng], 13))}
      >
        <LocateFixed className="h-[0.9rem] w-[0.9rem] text-ds-teal" strokeWidth={2} />
      </button>
    </div>
  );
}

/** Fit once per incident (polling must not reset the dispatcher's zoom). */
function FitOnce({ fitKey, bounds }: { fitKey: string; bounds: L.LatLngBounds }) {
  const map = useMap();
  const done = useRef<string | null>(null);
  useEffect(() => {
    if (done.current === fitKey || !bounds.isValid()) return;
    done.current = fitKey;
    map.fitBounds(bounds, { padding: [22, 22] });
  }, [fitKey, bounds, map]);
  // Leaflet needs a size recompute after the responsive layout settles.
  useEffect(() => {
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(map.getContainer());
    return () => ro.disconnect();
  }, [map]);
  return null;
}

function RouteLine({ route, color, dim = false }: { route: Route; color: string; dim?: boolean }) {
  const pts = route.points as [number, number][];
  return (
    <>
      <Polyline positions={pts} pathOptions={{ color: "#FFFFFF", weight: 7, opacity: dim ? 0.5 : 0.9 }} />
      <Polyline positions={pts} pathOptions={{ color, weight: 4.5, opacity: dim ? 0.55 : 1, lineCap: "round" }} />
    </>
  );
}

export type MapProps = {
  incidentKey: string;
  center: LatLng;
  ambulances: Ambulance[];
  assignedId: number | null;
  /** Approach routes of candidate ambulances (stage 1, before confirmation). */
  showCandidates: boolean;
  assignedRoute: Route | null;
};

export default function DispatchMap({ incidentKey, center, ambulances, assignedId, showCandidates, assignedRoute }: MapProps) {
  const { t } = useI18n();
  const [tilesFailed, setTilesFailed] = useState(false);
  const tileStats = useRef({ ok: 0, err: 0 });

  const visible = ambulances.filter((a) => a.status !== "OFFLINE");
  const candidateRoutes = showCandidates
    ? visible.filter((a) => a.status === "IDLE" && a.route && a.route.to === "scene")
    : [];

  const bounds = useMemo(() => {
    // Minimum ~2.5 km extent around the scene so a lone point never zooms to street level.
    const b = L.latLngBounds([[center.lat - 0.012, center.lng - 0.016], [center.lat + 0.012, center.lng + 0.016]]);
    for (const a of candidateRoutes) for (const p of a.route!.points) b.extend(p as [number, number]);
    if (assignedRoute) for (const p of assignedRoute.points) b.extend(p as [number, number]);
    const assigned = visible.find((a) => a.id === assignedId);
    if (assigned) b.extend([assigned.position.lat, assigned.position.lng]);
    return b;
    // Bounds only matter for the first fit and the locate button.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incidentKey, showCandidates, assignedId, assignedRoute?.to]);

  return (
    <div
      className="relative isolate h-full min-h-[12rem] overflow-hidden rounded-ds-card border border-ds-border bg-[#EEF3F7] shadow-ds-card"
      style={{
        backgroundImage:
          "linear-gradient(#D9E2EA 1px, transparent 1px), linear-gradient(90deg, #D9E2EA 1px, transparent 1px)",
        backgroundSize: "1.5rem 1.5rem",
      }}
      data-testid="dispatch-map"
      data-tiles={tilesFailed ? "failed" : "ok"}
    >
      <MapContainer
        center={[center.lat, center.lng]}
        zoom={13}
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
        <FitOnce fitKey={incidentKey} bounds={bounds} />

        {candidateRoutes.map((a) => (
          <RouteLine key={a.id} route={a.route!} color={a.route!.traffic ? TRAFFIC_LINE[a.route!.traffic] : ROUTE_TEAL} />
        ))}
        {assignedRoute && assignedRoute.points.length > 1 && (
          <RouteLine
            route={assignedRoute}
            color={assignedRoute.to === "hospital" ? ROUTE_TEAL : assignedRoute.traffic ? TRAFFIC_LINE[assignedRoute.traffic] : ROUTE_TEAL}
          />
        )}

        {DISTRICTS.map((d) => (
          <Marker key={d.name} position={d.at} icon={textIcon(d.name, "#2D3440")} interactive={false} />
        ))}
        <Marker position={BAY} icon={textIcon(t("dsp.districts.bay"), "#3D6CCB", true)} interactive={false} />

        <Circle
          center={[center.lat, center.lng]}
          radius={420}
          pathOptions={{ color: "#DA2833", weight: 0, fillColor: "#DA2833", fillOpacity: 0.16 }}
        />
        <Circle
          center={[center.lat, center.lng]}
          radius={190}
          pathOptions={{ color: "#DA2833", weight: 0, fillColor: "#DA2833", fillOpacity: 0.18 }}
        />
        <Marker position={[center.lat, center.lng]} icon={patientIcon(t("dsp.map.patient"))} zIndexOffset={800} />

        {visible.map((a) => (
          <MovingAmbulance key={a.id} amb={a} assigned={a.id === assignedId} />
        ))}
        <Controls center={center} bounds={bounds} />
      </MapContainer>

      {/* Legend (03 bottom-left) */}
      <div className="pointer-events-none absolute bottom-[0.5rem] left-[0.5rem] z-[500] flex items-center gap-[0.45rem] rounded-ds-chip bg-white/95 px-[0.45rem] py-[0.2rem] text-[0.56rem] font-medium text-ds-body shadow-ds-card">
        <span className="font-semibold text-ds-ink">{t("dsp.map.traffic")}</span>
        {(["light", "medium", "heavy"] as const).map((k) => (
          <span key={k} className="flex items-center gap-[0.2rem]">
            <span className="h-[0.42rem] w-[0.42rem] rounded-full" style={{ background: TRAFFIC_LINE[k] }} />
            {t(`dsp.traffic.${k}`)}
          </span>
        ))}
      </div>
      {tilesFailed && (
        <div className="absolute left-1/2 top-[0.4rem] z-[500] -translate-x-1/2 rounded-ds-chip bg-white/90 px-[0.4rem] py-[0.1rem] text-[0.55rem] text-ds-muted">
          {t("dsp.map.tilesFailed")}
        </div>
      )}
    </div>
  );
}
