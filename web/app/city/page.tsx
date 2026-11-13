"use client";

import { Ambulance, BedDouble, ChartColumn, Clock, FlaskConical, Grid3x3, Hospital, Info, MapPin, PhoneCall } from "lucide-react";
import { useRouter } from "next/navigation";
import DensityHeatmap from "@/components/city/DensityHeatmap";
import CityMapPanel from "@/components/city/CityMapPanel";
import ImpactCard from "@/components/city/ImpactCard";
import DispatcherShell from "@/components/dispatcher/DispatcherShell";
import StageBand from "@/components/dispatcher/StageBand";
import ConnectionBadge from "@/components/ui/ConnectionBadge";
import { hh, LOAD_COLOR, loadLevel, type CityOverview } from "@/lib/city";
import type { IncidentSummary } from "@/lib/dispatcher";
import { useI18n } from "@/lib/i18n";
import { usePolling, useSessionExpiredRedirect } from "@/lib/usePolling";

type Tone = "red" | "green";
const ICON_TILE: Record<Tone, string> = { red: "bg-ds-red-icon text-ds-red", green: "bg-ds-green-50 text-ds-green" };

/** KPI tile — same anatomy as the 03 KPI row. */
function Tile({ label, icon: Icon, tone, value, sub, testId }: {
  label: string; icon: typeof PhoneCall; tone: Tone; value: React.ReactNode; sub?: string; testId: string;
}) {
  return (
    <div className="flex min-w-0 items-center gap-[0.5rem] rounded-ds-card border border-ds-divider bg-white px-[0.55rem] py-[0.45rem] shadow-ds-card">
      <span className={`flex h-[2.2rem] w-[2.2rem] shrink-0 items-center justify-center rounded-ds-card ${ICON_TILE[tone]}`}>
        <Icon className="h-[1.2rem] w-[1.2rem]" strokeWidth={1.8} />
      </span>
      <div className="min-w-0">
        <div className="truncate text-[0.56rem] font-medium leading-tight text-ds-body" title={label}>{label}</div>
        <div className="mt-[0.3rem] flex items-baseline gap-[0.35rem] whitespace-nowrap">
          <span data-testid={testId} className="text-[1.25rem] font-bold leading-none tabular-nums text-ds-ink">{value}</span>
          {sub && <span className="truncate text-[0.56rem] font-medium text-ds-muted">{sub}</span>}
        </div>
      </div>
    </div>
  );
}

function CardHeader({ icon: Icon, title, sub, sim }: { icon: typeof Info; title: string; sub?: string; sim: string }) {
  return (
    <header className="mb-[0.5rem] flex items-center gap-[0.5rem]">
      <span className="flex h-[1.7rem] w-[1.7rem] shrink-0 items-center justify-center rounded-ds-panel bg-ds-green-50 text-ds-teal">
        <Icon className="h-[1rem] w-[1rem]" strokeWidth={1.9} />
      </span>
      <h3 className="text-[0.81rem] font-bold text-ds-ink">
        {title} {sub && <span className="text-[0.62rem] font-medium text-ds-muted">{sub}</span>}
      </h3>
      <span className="ml-auto rounded-full bg-ds-amber-bg px-[0.5rem] py-[0.12rem] text-[0.6rem] font-semibold text-ds-amber-fg">{sim}</span>
    </header>
  );
}

const card = "rounded-ds-card border border-ds-border bg-white p-[0.75rem] shadow-ds-card";
const FRESH: Record<string, string> = { green: "text-ds-muted", yellow: "text-ds-amber-fg", red: "text-ds-heavy" };

/** /city — city overview (SPEC 8.5) + impact card (8.6). Dispatcher chrome; everything simulated and labelled. */
export default function CityPage() {
  const { t, lang } = useI18n();
  const router = useRouter();
  const overview = usePolling<CityOverview>("/city/overview");
  const list = usePolling<IncidentSummary[]>("/incidents");
  useSessionExpiredRedirect(overview.errorStatus, list.errorStatus);
  const d = overview.data;

  const peakHour = d ? d.by_hour.indexOf(Math.max(...d.by_hour)) : 0;
  const top = d ? Object.entries(d.by_district).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "az"))[0] : undefined;
  const hospitals = d ? d.hospital_load_by_district.flatMap((x) => x.hospitals) : [];
  const beds = hospitals.reduce((s, h) => s + h.beds_available, 0);
  const reconnecting = overview.reconnecting || list.reconnecting;

  return (
    <DispatcherShell
      incidents={list.data}
      selectedId={null}
      onSelect={(id) => router.push(`/dispatcher?incident=${id}`)}
      alerts={0}
      activeNav="city"
      roles={["dispatcher", "admin"]}
    >
      <div className="flex flex-col gap-[0.5rem]" data-testid="city-page">
        <StageBand icon={ChartColumn} pill={t("city.pill")} title={t("city.band.title")} info={t("city.band.info")} />

        {(reconnecting || overview.errorStatus === 401) && (
          <div className="flex justify-end">
            <ConnectionBadge reconnecting={reconnecting} expired={overview.errorStatus === 401} />
          </div>
        )}

        {!d ? (
          <p className="rounded-ds-card bg-white p-[1.5rem] text-[0.75rem] text-ds-muted shadow-ds-card">{t("dispatcher.loading")}</p>
        ) : (
          <>
            <section className="grid grid-cols-4 gap-[0.5rem]">
              <Tile label={t("city.kpi.incidents")} icon={PhoneCall} tone="red" value={d.incident_count} sub={t("city.sim")} testId="kpi-city-incidents" />
              <Tile label={t("city.kpi.peakHour")} icon={Clock} tone="red" value={hh(peakHour)} sub={t("city.kpi.calls", { n: d.by_hour[peakHour] })} testId="kpi-city-peak" />
              <Tile
                label={t("city.kpi.topDistrict")}
                icon={MapPin}
                tone="green"
                value={top ? t("city.district", { d: top[0] }) : "—"}
                sub={top ? t("city.kpi.calls", { n: top[1] }) : undefined}
                testId="kpi-city-top"
              />
              <Tile label={t("city.kpi.beds")} icon={BedDouble} tone="green" value={beds} sub={t("city.kpi.hospitals", { n: hospitals.length })} testId="kpi-city-beds" />
            </section>

            <section className="grid grid-cols-[38fr_62fr] gap-[0.5rem]">
              <div className={`${card} flex flex-col`}>
                <CardHeader icon={Hospital} title={t("city.map.title")} sim={t("city.sim")} />
                <div className="min-h-[15rem] flex-1">
                  <CityMapPanel data={d} />
                </div>
                <ul className="mt-[0.5rem] divide-y divide-ds-divider" data-testid="district-load">
                  {d.hospital_load_by_district.flatMap((x) =>
                    x.hospitals.map((h) => (
                      <li key={h.id} className="flex items-center gap-[0.45rem] py-[0.3rem]">
                        <span className="h-[0.55rem] w-[0.55rem] shrink-0 rounded-[0.15rem]" style={{ background: LOAD_COLOR[loadLevel(x.beds_available)] }} />
                        <div className="min-w-0 flex-1 leading-tight">
                          <div className="flex items-center gap-[0.3rem] text-[0.62rem] font-semibold text-ds-ink">
                            {h.name}
                            <span className="rounded-[0.2rem] bg-ds-red px-[0.2rem] text-[0.45rem] font-bold text-white">DEMO</span>
                          </div>
                          <div className="mt-[0.1rem] text-[0.52rem] text-ds-muted">
                            {t("city.district", { d: x.district })} ·{" "}
                            <span className={FRESH[h.freshness.level]}>{t("city.map.updated", { m: Math.round(h.freshness.minutes_ago) })}</span>
                          </div>
                        </div>
                        <span className="shrink-0 text-right text-[0.62rem] font-bold tabular-nums text-ds-ink">{t("city.map.beds", { n: h.beds_available })}</span>
                      </li>
                    )),
                  )}
                </ul>
              </div>

              <div className={card}>
                <CardHeader icon={Grid3x3} title={t("city.heat.title")} sub={t("city.heat.sub")} sim={t("city.sim")} />
                <DensityHeatmap data={d} />
              </div>
            </section>

            <section className="grid grid-cols-[38fr_62fr] gap-[0.5rem]">
              <div className={`${card} flex flex-col`} data-testid="deployment">
                <CardHeader icon={Ambulance} title={t("city.dep.title")} sim={t("city.sim")} />
                {d.deployment_recommendations.length === 0 ? (
                  <p className="text-[0.66rem] text-ds-muted">{t("city.dep.empty")}</p>
                ) : (
                  <ol className="mb-[0.5rem] space-y-[0.4rem]">
                    {d.deployment_recommendations.map((r, i) => (
                      <li key={r.district} className={`flex gap-[0.5rem] rounded-ds-panel border p-[0.5rem] ${i === 0 ? "border-ds-ring bg-ds-green-100" : "border-ds-border bg-white"}`}>
                        <span className="flex h-[1.3rem] w-[1.3rem] shrink-0 items-center justify-center rounded-full bg-ds-teal-pill text-[0.62rem] font-bold text-white">{i + 1}</span>
                        <div className="min-w-0">
                          <p className="text-[0.68rem] font-semibold leading-snug text-ds-ink">{lang === "en" ? r.text_en : r.text_az}</p>
                          <p className="mt-[0.1rem] text-[0.56rem] text-ds-muted">{t("city.dep.basis", { n: r.incidents, w: r.window })}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
                <p className="mt-auto flex items-center gap-[0.4rem] rounded-ds-panel bg-ds-subtle px-[0.6rem] py-[0.35rem] text-[0.56rem] text-ds-body">
                  <FlaskConical className="h-[0.8rem] w-[0.8rem] shrink-0 text-ds-amber-fg" />
                  {t("city.dep.note")}
                </p>
              </div>
              <ImpactCard />
            </section>
          </>
        )}
      </div>
    </DispatcherShell>
  );
}
