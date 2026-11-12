"use client";

/* eslint-disable @next/next/no-img-element */
import { CircleCheck, Timer } from "lucide-react";
import { fmtClock, fmtNum } from "@/lib/dispatcher";
import { useI18n } from "@/lib/i18n";
import { FRESH_TONE, type HospitalDashboard } from "@/lib/portal";

/** 04 hospital header card (placeholder photo + DEMO, name, "Sistemə qoşulub") + avg hand-over KPI. */
export default function HospitalHeader({ data }: { data: HospitalDashboard }) {
  const { t, lang } = useI18n();
  const h = data.hospital;
  const avg = data.stats.avg_arrival_to_handover_min;
  return (
    <section className="grid gap-[0.6rem] lg:grid-cols-[1fr_auto]" data-testid="hospital-header">
      <div className="flex items-center gap-[0.9rem] rounded-ds-card border border-ds-border bg-white p-[0.75rem] shadow-ds-card">
        <div className="relative h-[4.4rem] w-[6.6rem] shrink-0 overflow-hidden rounded-ds-panel">
          <img src="/design/hospital-thumb.png" alt="" className="h-full w-full object-cover" />
          {h.is_demo && (
            <span className="absolute left-[0.2rem] top-[0.2rem] rounded-[0.25rem] bg-ds-red px-[0.25rem] text-[0.5rem] font-bold leading-[0.85rem] text-white">
              DEMO
            </span>
          )}
        </div>
        <div className="min-w-0">
          <h2 className="truncate text-[1.25rem] font-bold text-ds-ink">{h.name}</h2>
          <div className="mt-[0.35rem] flex flex-wrap items-center gap-x-[0.75rem] gap-y-[0.25rem]">
            <span className="inline-flex items-center gap-[0.3rem] rounded-full bg-ds-pill-bg px-[0.7rem] py-[0.25rem] text-[0.75rem] font-semibold text-ds-pill-fg">
              <CircleCheck className="h-[0.85rem] w-[0.85rem] fill-ds-green text-white" strokeWidth={2.5} />
              {t("hp.connected")}
            </span>
            <span className={`text-[0.66rem] font-medium tabular-nums ${FRESH_TONE[h.freshness.level]}`} data-testid="hospital-freshness">
              {t("pt.lastUpdated", { t: fmtClock(h.freshness.updated_at, lang) })} · {t("pt.freshAgo", { n: Math.floor(h.freshness.minutes_ago) })}
            </span>
          </div>
        </div>
      </div>
      <div id="reports" className="flex scroll-mt-[5rem] items-center gap-[0.65rem] rounded-ds-card border border-ds-border bg-white px-[0.9rem] py-[0.65rem] shadow-ds-card lg:min-w-[15rem]" data-testid="avg-handover">
        <span className="flex h-[2.4rem] w-[2.4rem] shrink-0 items-center justify-center rounded-ds-card bg-ds-green-50 text-ds-teal">
          <Timer className="h-[1.2rem] w-[1.2rem]" strokeWidth={1.9} />
        </span>
        <div className="leading-tight">
          <div className="text-[0.656rem] font-medium text-ds-muted">{t("hp.avgHandover")}</div>
          <div className="text-[1.25rem] font-bold tabular-nums text-ds-ink">
            {avg == null ? "—" : `${fmtNum(avg, lang)} ${t("dsp.min")}`}
          </div>
          <div className="text-[0.58rem] text-ds-muted">
            {data.stats.sample_count ? t("hp.avgHandoverSub", { n: data.stats.sample_count }) : t("hp.noData")}
          </div>
        </div>
      </div>
    </section>
  );
}
