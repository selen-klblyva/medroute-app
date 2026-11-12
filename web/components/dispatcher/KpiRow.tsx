"use client";

import { Ambulance, ArrowDown, ArrowUp, BedDouble, Check, Clock, PhoneCall } from "lucide-react";
import { firstEvent, fmt1, fmtClock, fmtNum, type IncidentDetail, type Stats } from "@/lib/dispatcher";
import { useI18n } from "@/lib/i18n";
import type { TKey } from "@/lib/i18n/az";

type Tone = "red" | "green";
const ICON_TILE: Record<Tone, string> = { red: "bg-ds-red-icon text-ds-red", green: "bg-ds-green-50 text-ds-green" };

function Delta({ value, tone, title, unit = "" }: { value: number; tone: Tone; title: string; unit?: string }) {
  const { lang } = useI18n();
  const Arrow = value < 0 ? ArrowDown : ArrowUp;
  const cls = tone === "red" ? "bg-ds-red-100 text-ds-on-red" : "bg-ds-green-50 text-ds-green-dark";
  return (
    <span title={title} className={`ml-[0.4rem] inline-flex items-center gap-[0.1rem] whitespace-nowrap rounded-ds-chip px-[0.25rem] py-[0.08rem] text-[0.5rem] font-semibold tabular-nums ${cls}`}>
      <Arrow className="h-[0.6rem] w-[0.6rem]" strokeWidth={2.5} />
      {value > 0 ? "+" : ""}
      {fmtNum(value, lang)}
      {unit}
    </span>
  );
}

function Tile({ label, icon: Icon, tone, value, delta, testId }: {
  label: string; icon: typeof PhoneCall; tone: Tone; value: React.ReactNode; delta?: React.ReactNode; testId: string;
}) {
  return (
    <div className="flex min-w-0 items-center gap-[0.4rem] rounded-ds-card border border-ds-divider bg-white px-[0.45rem] py-[0.45rem] shadow-ds-card">
      <span className={`flex h-[2.2rem] w-[2.2rem] shrink-0 items-center justify-center rounded-ds-card ${ICON_TILE[tone]}`}>
        <Icon className="h-[1.2rem] w-[1.2rem]" strokeWidth={1.8} />
      </span>
      <div className="min-w-0">
        <div className="truncate text-[0.56rem] font-medium leading-tight text-ds-body" title={label}>{label}</div>
        <div className="mt-[0.3rem] flex flex-wrap items-center gap-y-[0.15rem] whitespace-nowrap">
          <span data-testid={testId} className="text-[1.25rem] font-bold leading-none tabular-nums text-ds-ink">{value}</span>
          {delta}
        </div>
      </div>
    </div>
  );
}

const STEPS: { key: TKey; status: string }[] = [
  { key: "dsp.step.created", status: "CREATED" },
  { key: "dsp.step.dispatched", status: "DISPATCHED" },
  { key: "dsp.step.onScene", status: "ON_SCENE" },
  { key: "dsp.step.hospital", status: "HOSPITAL_PROPOSED" },
  { key: "dsp.step.confirm", status: "HOSPITAL_CONFIRMED" },
];

/** Stepper driven only by incident_events (first STATUS_CHANGE per status). */
function Stepper({ incident }: { incident: IncidentDetail | null }) {
  const { t, lang } = useI18n();
  const events = incident?.timeline ?? [];
  const times = STEPS.map((s) => firstEvent(events, s.status)?.timestamp ?? null);
  const cancelled = incident?.status === "CANCELLED";
  const current = incident && !cancelled ? times.findIndex((x) => x === null) : -1;

  return (
    <div className="rounded-ds-card border border-ds-divider bg-white px-[0.5rem] py-[0.3rem] shadow-ds-card" data-testid="stepper">
      <div className="text-[0.64rem] font-bold text-ds-ink">{t("dsp.stepper.title")}</div>
      <ol className="mt-[0.2rem] grid grid-cols-5">
        {STEPS.map((s, i) => {
          const done = times[i] !== null;
          const isCurrent = i === current;
          return (
            <li key={s.key} className="relative flex flex-col items-center text-center">
              {i > 0 && (
                <span
                  aria-hidden
                  className={`absolute right-1/2 top-[0.5rem] h-[2px] w-full ${done || isCurrent ? "bg-ds-green" : "bg-ds-divider"}`}
                />
              )}
              <span
                className={`relative z-[1] flex h-[1.05rem] w-[1.05rem] items-center justify-center rounded-full ${
                  done
                    ? "bg-ds-green text-white"
                    : isCurrent
                      ? "border-[0.18rem] border-ds-teal bg-white"
                      : "border-[0.15rem] border-ds-faint bg-white"
                }`}
              >
                {done && <Check className="h-[0.7rem] w-[0.7rem]" strokeWidth={3.2} />}
              </span>
              <span className="mt-[0.12rem] px-[0.1rem] text-[0.5rem] font-medium leading-tight text-ds-body">{t(s.key)}</span>
              <span className="text-[0.5rem] leading-tight tabular-nums text-ds-muted">
                {done ? fmtClock(times[i], lang) : isCurrent && i < 4 ? t("dsp.step.inProgress") : incident ? t("dsp.step.pending") : ""}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export default function KpiRow({ stats, incident }: { stats: Stats | null; incident: IncidentDetail | null }) {
  const { t, lang } = useI18n();
  const dash = "–";
  const deltaHint = t("dsp.kpi.deltaHint", { n: stats?.window_min ?? 60 });
  return (
    <section className="grid grid-cols-[15.5fr_16.3fr_17fr_16.7fr_43.2fr] gap-[0.6rem]">
      <Tile
        testId="dispatcher.kpi.active"
        label={t("dispatcher.kpi.active")}
        icon={PhoneCall}
        tone="red"
        value={stats ? stats.active_calls : dash}
        delta={stats && stats.active_calls_delta > 0 ? <Delta value={stats.active_calls_delta} tone="red" title={deltaHint} /> : null}
      />
      <Tile
        testId="dispatcher.kpi.enRoute"
        label={t("dispatcher.kpi.enRoute")}
        icon={Ambulance}
        tone="green"
        value={stats ? stats.ambulances_en_route : dash}
        delta={stats && stats.ambulances_en_route_delta > 0 ? <Delta value={stats.ambulances_en_route_delta} tone="green" title={deltaHint} /> : null}
      />
      <Tile
        testId="dispatcher.kpi.waiting"
        label={t("dispatcher.kpi.waiting")}
        icon={BedDouble}
        tone="green"
        value={stats ? stats.waiting_patients : dash}
      />
      <Tile
        testId="dispatcher.kpi.avgEta"
        label={t("dsp.kpi.avgEta")}
        icon={Clock}
        tone="green"
        value={
          stats?.avg_eta_min != null ? (
            <span title={t("dsp.kpi.etaHint")}>
              {fmt1(stats.avg_eta_min, lang)} <span className="text-[1.1rem]">{t("dsp.min")}</span>
            </span>
          ) : (
            dash
          )
        }
        delta={
          stats?.avg_eta_delta_min != null && stats.avg_eta_delta_min !== 0 ? (
            <Delta value={stats.avg_eta_delta_min} tone={stats.avg_eta_delta_min < 0 ? "green" : "red"} unit={` ${t("dsp.min")}`} title={t("dsp.kpi.etaDeltaHint")} />
          ) : null
        }
      />
      <Stepper incident={incident} />
    </section>
  );
}
