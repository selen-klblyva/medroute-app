"use client";

import { ArrowLeft, Building2, CalendarClock, ClipboardList, FileClock, Hourglass, MapPin, Timer, Truck, User } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import DispatcherShell from "@/components/dispatcher/DispatcherShell";
import { SlaChip } from "@/components/dispatcher/IncidentCard";
import { Decisions, HospitalAssignment, Timeline, VitalsTable } from "@/components/incident/IncidentAudit";
import { card, DemoBadge, EmptyState, fmtDateTime, Skeleton, Tile } from "@/components/incident/ui";
import ConnectionBadge from "@/components/ui/ConnectionBadge";
import { PriorityPill, StatusPill } from "@/components/ui/StatusPill";
import { getUser } from "@/lib/api";
import { capitalize, fmtNum, type IncidentDetail, type IncidentSummary } from "@/lib/dispatcher";
import { useI18n } from "@/lib/i18n";
import type { TKey } from "@/lib/i18n/az";
import { usePolling, useSessionExpiredRedirect } from "@/lib/usePolling";

/**
 * /incidents/[id] (dispatcher + admin): full audit of one incident: timeline with actor/role/time,
 * dispatch decisions (recommended vs chosen + reason), vitals, hospital assignment + reasoning,
 * response and transport time (computed by the API from incident_events, never stored).
 */
export default function IncidentDetailPage() {
  const { t, tx, lang } = useI18n();
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const list = usePolling<IncidentSummary[]>("/incidents");
  // profile=false: this audit view never needs the consent-gated medical profile.
  const detail = usePolling<IncidentDetail>(`/incidents/${id}?profile=false`);
  useSessionExpiredRedirect(list.errorStatus, detail.errorStatus);
  const [role, setRole] = useState<string | null>(null);
  useEffect(() => setRole(getUser()?.role ?? null), []);

  const inc = detail.data && String(detail.data.id) === id ? detail.data : null;
  const dur = inc?.durations;
  const minutes = (v: number | null | undefined) => (v == null ? "—" : `${fmtNum(v, lang)}`);
  const back = role === "admin"
    ? { href: "/history", label: t("inc.back.history") }
    : { href: `/dispatcher?incident=${id}`, label: t("inc.back.ops") };

  return (
    <DispatcherShell
      incidents={list.data}
      selectedId={Number(id)}
      onSelect={(next) => router.push(`/incidents/${next}`)}
      alerts={0}
      activeNav="history"
      roles={["dispatcher", "admin"]}
    >
      <div className="flex flex-col gap-[0.5rem]" data-testid="incident-detail-page">
        <div className="flex items-center gap-[0.6rem]">
          <Link href={back.href} className="flex items-center gap-[0.25rem] rounded-ds-panel border border-ds-border bg-white px-[0.5rem] py-[0.25rem] text-[0.62rem] font-semibold text-ds-body shadow-ds-card hover:text-ds-ink">
            <ArrowLeft className="h-[0.8rem] w-[0.8rem]" /> {back.label}
          </Link>
          <h2 className="flex items-center gap-[0.35rem] text-[0.94rem] font-bold text-ds-ink">
            <FileClock className="h-[1.1rem] w-[1.1rem] text-ds-teal" strokeWidth={1.9} />
            {t("inc.title")}
          </h2>
          <div className="ml-auto">
            <ConnectionBadge reconnecting={detail.reconnecting && detail.errorStatus !== 404} expired={detail.errorStatus === 401} />
          </div>
        </div>

        {detail.errorStatus === 404 || detail.errorStatus === 403 ? (
          <div className={card}><EmptyState icon={FileClock} text={t("inc.notFound")} testId="incident-not-found" /></div>
        ) : !inc ? (
          <div className="grid grid-cols-[38fr_62fr] gap-[0.5rem]" data-testid="incident-loading" aria-label={t("inc.loading")}>
            <Skeleton className="h-[9rem]" />
            <Skeleton className="h-[9rem]" />
            <Skeleton className="h-[20rem]" />
            <Skeleton className="h-[20rem]" />
          </div>
        ) : (
          <>
            {/* Header: incident card + duration KPIs */}
            <section className="grid grid-cols-[38fr_62fr] gap-[0.5rem]">
              <article className="overflow-hidden rounded-ds-card border border-ds-border bg-white shadow-ds-card">
                <header className="flex items-center gap-[0.4rem] border-b border-ds-red-200 bg-ds-red-100 px-[0.6rem] py-[0.3rem]">
                  <span className="text-[0.85rem] font-bold text-ds-ink" data-testid="incident-code">{inc.code}</span>
                  <StatusPill status={inc.status} />
                  <PriorityPill priority={inc.priority} />
                  <span
                    className={`ml-auto rounded-full px-[0.45rem] py-[0.08rem] text-[0.54rem] font-semibold ${inc.is_seeded ? "bg-ds-amber-bg text-ds-amber-fg" : "bg-ds-pill-bg text-ds-pill-fg"}`}
                    data-testid="incident-kind"
                  >
                    {inc.is_seeded ? t("inc.simulated") : t("inc.live")}
                  </span>
                </header>
                <dl className="grid grid-cols-[1rem_5.5rem_1fr] items-start gap-x-[0.35rem] gap-y-[0.3rem] px-[0.6rem] py-[0.45rem] text-[0.6rem]">
                  <CalendarClock className="h-[0.85rem] w-[0.85rem] text-ds-body" strokeWidth={1.8} />
                  <dt className="font-semibold text-ds-ink">{t("inc.created")}</dt>
                  <dd className="tabular-nums text-ds-body">{fmtDateTime(inc.created_at, lang)}</dd>
                  <MapPin className="h-[0.85rem] w-[0.85rem] text-ds-body" strokeWidth={1.8} />
                  <dt className="font-semibold text-ds-ink">{t("dsp.inc.address")}</dt>
                  <dd className="text-ds-body">{inc.address}</dd>
                  <User className="h-[0.85rem] w-[0.85rem] text-ds-body" strokeWidth={1.8} />
                  <dt className="font-semibold text-ds-ink">{t("inc.patient")}</dt>
                  <dd className="text-ds-body">
                    {inc.patient_sex && inc.patient_age != null
                      ? t("inc.patientValue", { sex: t(`inc.sex.${inc.patient_sex}` as TKey), age: inc.patient_age })
                      : "—"}
                  </dd>
                  <ClipboardList className="h-[0.85rem] w-[0.85rem] text-ds-body" strokeWidth={1.8} />
                  <dt className="font-semibold text-ds-ink">{t("dsp.inc.symptoms")}</dt>
                  <dd className="text-ds-body">{capitalize(inc.symptoms.map((s) => tx("sym", s)).join(", "))}</dd>
                  <Truck className="h-[0.85rem] w-[0.85rem] text-ds-red" strokeWidth={1.8} />
                  <dt className="font-semibold text-ds-ink">{t("inc.ambulance")}</dt>
                  <dd className="font-semibold text-ds-ink" data-testid="incident-ambulance">{inc.ambulance ? `${inc.ambulance.code} (${inc.ambulance.type})` : "—"}</dd>
                  <Building2 className="h-[0.85rem] w-[0.85rem] text-ds-teal" strokeWidth={1.8} />
                  <dt className="font-semibold text-ds-ink">{t("inc.hospital")}</dt>
                  <dd className="flex items-center gap-[0.3rem] font-semibold text-ds-ink">
                    {inc.hospital ? <>{inc.hospital.name}{inc.hospital.is_demo && <DemoBadge />}</> : "—"}
                  </dd>
                  {inc.cancelled_reason && (
                    <>
                      <span />
                      <dt className="font-semibold text-ds-on-red">{t("inc.cancelReason")}</dt>
                      <dd className="text-ds-on-red">{inc.cancelled_reason}</dd>
                    </>
                  )}
                </dl>
              </article>

              <div className="flex flex-col gap-[0.5rem]">
                <div className="grid grid-cols-3 gap-[0.5rem]">
                  <Tile label={t("inc.kpi.response")} icon={Timer} tone="red" value={minutes(dur?.response_min)} sub={dur?.response_min != null ? `${t("dsp.min")} · ${t("inc.kpi.responseSub")}` : t("inc.kpi.pending")} testId="kpi-response" />
                  <Tile label={t("inc.kpi.transport")} icon={Truck} value={minutes(dur?.transport_min)} sub={dur?.transport_min != null ? `${t("dsp.min")} · ${t("inc.kpi.transportSub")}` : t("inc.kpi.pending")} testId="kpi-transport" />
                  <Tile label={t("inc.kpi.total")} icon={Hourglass} value={minutes(dur?.total_min)} sub={dur?.total_min != null ? `${t("dsp.min")} · ${t("inc.kpi.totalSub")}` : t("inc.kpi.pending")} testId="kpi-total" />
                </div>
                <div className={`${card} flex-1 !py-[0.45rem]`}>
                  <div className="mb-[0.3rem] text-[0.6rem] font-semibold text-ds-ink">{t("inc.kpi.sla")}</div>
                  <div className="grid grid-cols-3 gap-[0.3rem]" data-testid="sla-timers">
                    {inc.sla.map((s) => <SlaChip key={s.name} sla={s} />)}
                  </div>
                </div>
              </div>
            </section>

            <section className="grid grid-cols-[38fr_62fr] items-start gap-[0.5rem]">
              <Timeline incident={inc} />
              <div className="flex flex-col gap-[0.5rem]">
                <Decisions incident={inc} />
                <HospitalAssignment incident={inc} />
                <VitalsTable incident={inc} />
              </div>
            </section>
          </>
        )}
      </div>
    </DispatcherShell>
  );
}
