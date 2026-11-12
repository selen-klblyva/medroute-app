"use client";

import { ClipboardList, FileClock, MapPin, Timer, TriangleExclamationPoint, User } from "lucide-react";
import Link from "next/link";
import { capitalize, fmtNum, type IncidentDetail, type Sla } from "@/lib/dispatcher";
import { useI18n } from "@/lib/i18n";
import type { TKey } from "@/lib/i18n/az";

const SLA_TONE: Record<string, string> = {
  green: "bg-ds-green-50 text-ds-green-dark border-ds-pill-bg",
  yellow: "bg-ds-amber-bg text-ds-amber-fg border-[#F1DFB5]",
  red: "bg-ds-red-100 text-ds-on-red border-ds-red-200",
  none: "bg-ds-subtle text-ds-faint border-ds-divider",
};

/** SLA chip (SPEC §8.1): minutes computed by the API from incident_events. */
export function SlaChip({ sla }: { sla: Sla }) {
  const { t, lang } = useI18n();
  const full = t(`dsp.sla.full.${sla.name}` as TKey);
  return (
    <div
      data-testid={`sla-${sla.name}`}
      data-level={sla.level ?? "none"}
      title={t("dsp.sla.hint", { name: full, y: sla.yellow_min, r: sla.red_min })}
      className={`flex min-w-0 flex-col rounded-ds-chip border px-[0.3rem] py-[0.1rem] ${SLA_TONE[sla.level ?? "none"]}`}
    >
      <span className="truncate text-[0.46rem] font-medium leading-tight opacity-90">{t(`dsp.sla.${sla.name}` as TKey)}</span>
      <span className="flex items-center gap-[0.15rem] text-[0.56rem] font-bold leading-tight tabular-nums">
        {sla.running && <Timer className="h-[0.6rem] w-[0.6rem]" strokeWidth={2.2} />}
        {sla.minutes == null ? "—" : `${fmtNum(sla.minutes, lang)} ${t("dsp.min")}`}
      </span>
    </div>
  );
}

function Row({ icon: Icon, label, children, iconClass = "text-ds-body" }: {
  icon: typeof MapPin; label: string; children: React.ReactNode; iconClass?: string;
}) {
  return (
    <div className="grid grid-cols-[1rem_5.1rem_1fr] items-start gap-[0.3rem] border-t border-ds-divider py-[0.3rem]">
      <Icon className={`h-[0.9rem] w-[0.9rem] ${iconClass}`} strokeWidth={1.8} />
      <span className="text-[0.6rem] font-semibold leading-tight text-ds-ink">{label}</span>
      <span className="text-[0.6rem] leading-tight text-ds-body">{children}</span>
    </div>
  );
}

export default function IncidentCard({ incident }: { incident: IncidentDetail }) {
  const { t, tx } = useI18n();
  const headerKey: TKey =
    incident.status === "CANCELLED" ? "dsp.inc.cancelled"
    : ["HANDED_OVER", "CLOSED"].includes(incident.status) ? "dsp.inc.closed"
    : "dsp.inc.active";
  const urgent = incident.priority === "HIGH" || incident.priority === "CRITICAL";

  return (
    <article className="flex flex-col overflow-hidden rounded-ds-card border border-ds-border bg-white shadow-ds-card" data-testid="incident-card">
      <header className="flex items-center gap-[0.4rem] border-b border-ds-red-200 bg-ds-red-100 px-[0.6rem] py-[0.28rem]">
        <TriangleExclamationPoint className="h-[0.95rem] w-[0.95rem] text-ds-red" strokeWidth={2} />
        <h3 className="text-[0.75rem] font-bold text-ds-red">{t(headerKey)}</h3>
        <Link
          href={`/incidents/${incident.id}`}
          data-testid="incident-detail-link"
          title={t("inc.detail.open")}
          className="ml-auto flex items-center gap-[0.15rem] rounded-ds-chip px-[0.25rem] py-[0.05rem] text-[0.52rem] font-semibold text-ds-on-red hover:bg-ds-red-200"
        >
          <FileClock className="h-[0.7rem] w-[0.7rem]" strokeWidth={2} />
          {t("inc.detail.short")}
        </Link>
      </header>
      <div className="flex flex-1 flex-col px-[0.55rem] pb-[0.3rem] pt-[0.3rem]">
        <div className="pb-[0.25rem] text-[0.78rem] font-bold text-ds-ink" data-testid="incident-code">
          {t("dsp.inc.id")} {incident.code}
        </div>
        <Row icon={MapPin} label={t("dsp.inc.address")}>{incident.address}</Row>
        <Row icon={User} label={t("dsp.inc.caller")}>
          {incident.patient_name ? t("dsp.inc.callerValue", { name: incident.patient_name }) : t("dsp.inc.callerAnon")}
        </Row>
        <Row icon={ClipboardList} label={t("dsp.inc.symptoms")}>{capitalize(incident.symptoms.map((s) => tx("sym", s)).join(", "))}</Row>
        <Row icon={TriangleExclamationPoint} iconClass="text-ds-red" label={t("dsp.inc.priority")}>
          <span
            className={`inline-block rounded-ds-chip px-[0.7rem] py-[0.15rem] text-[0.66rem] font-semibold ${
              urgent ? "bg-ds-red-200 text-ds-on-red" : "bg-ds-amber-bg text-ds-amber-fg"
            }`}
          >
            {t(`dsp.prio.${incident.priority}` as TKey)}
          </span>
        </Row>
        <div className="mt-auto grid grid-cols-3 gap-[0.2rem] border-t border-ds-divider pt-[0.3rem]" data-testid="sla-timers">
          {incident.sla.map((s) => (
            <SlaChip key={s.name} sla={s} />
          ))}
        </div>
      </div>
    </article>
  );
}
