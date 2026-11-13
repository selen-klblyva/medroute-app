"use client";

import { ChevronRight, ClipboardList, Eye, FileClock, Scale, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import DispatcherShell from "@/components/dispatcher/DispatcherShell";
import StageBand from "@/components/dispatcher/StageBand";
import { card, CardHeader, DemoBadge, EmptyState, fmtDateTime, RolePill, Skeleton } from "@/components/incident/ui";
import ConnectionBadge from "@/components/ui/ConnectionBadge";
import { PriorityPill, StatusPill } from "@/components/ui/StatusPill";
import { getUser } from "@/lib/api";
import { capitalize, type Decision, type IncidentSummary } from "@/lib/dispatcher";
import { useI18n } from "@/lib/i18n";
import type { TKey } from "@/lib/i18n/az";
import { usePolling, useSessionExpiredRedirect } from "@/lib/usePolling";

type Row = IncidentSummary & { is_seeded: boolean; district: string | null };
type AccessRow = {
  id: number; actor_role: string; actor_name: string | null; incident_id: number | null; incident_code: string | null;
  subject_name: string | null; resource: string; time: string;
};
type Audit = { access_logs: AccessRow[]; dispatch_decisions: Decision[] };
type Tab = "all" | "live" | "simulated" | "cancelled" | "audit";

// The list writes one access_log per incident read (R8), so it refreshes slowly instead of every 1.5 s.
const LIST_MS = 30_000;
const AUDIT_MS = 5_000;

const th = "whitespace-nowrap px-[0.45rem] py-[0.35rem] text-left text-[0.56rem] font-semibold text-ds-ink";
const td = "border-t border-ds-divider px-[0.45rem] py-[0.35rem] text-[0.6rem] text-ds-body";

/** /history (dispatcher + admin): every incident (live + simulated) and, for the admin, the audit log. */
export default function HistoryPage() {
  const { t, tx, lang } = useI18n();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("all");
  const [role, setRole] = useState<string | null>(null);
  useEffect(() => setRole(getUser()?.role ?? null), []);
  const isAdmin = role === "admin";

  const live = usePolling<IncidentSummary[]>("/incidents");
  const all = usePolling<Row[]>("/incidents?include_seeded=true", LIST_MS);
  const audit = usePolling<Audit>(isAdmin && tab === "audit" ? "/audit?limit=200" : null, AUDIT_MS);
  useSessionExpiredRedirect(live.errorStatus, all.errorStatus, audit.errorStatus);

  const rows = useMemo(() => {
    const data = all.data ?? [];
    if (tab === "live") return data.filter((r) => !r.is_seeded);
    if (tab === "simulated") return data.filter((r) => r.is_seeded);
    if (tab === "cancelled") return data.filter((r) => r.status === "CANCELLED");
    return data;
  }, [all.data, tab]);

  const tabs: Tab[] = isAdmin ? ["all", "live", "simulated", "cancelled", "audit"] : ["all", "live", "simulated", "cancelled"];
  const open = (id: number) => router.push(`/incidents/${id}`);

  return (
    <DispatcherShell
      incidents={live.data}
      selectedId={null}
      onSelect={open}
      alerts={0}
      activeNav="history"
      roles={["dispatcher", "admin"]}
    >
      <div className="flex flex-col gap-[0.5rem]" data-testid="history-page">
        <StageBand icon={FileClock} pill={t("inc.back.history")} title={t("hist.title")} info={t("hist.sub")} />

        <div className="flex items-center gap-[0.3rem]" role="tablist">
          {tabs.map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              data-testid={`tab-${k}`}
              onClick={() => setTab(k)}
              className={`flex items-center gap-[0.25rem] rounded-full px-[0.75rem] py-[0.3rem] text-[0.66rem] font-semibold transition-colors ${
                tab === k ? "bg-ds-red text-white shadow-ds-red" : "border border-ds-border bg-white text-ds-body hover:text-ds-ink"
              }`}
            >
              {k === "audit" && <ShieldCheck className="h-[0.8rem] w-[0.8rem]" />}
              {t(`hist.tab.${k}` as TKey)}
            </button>
          ))}
          {tab !== "audit" && all.data && (
            <span className="ml-[0.4rem] text-[0.6rem] text-ds-muted" data-testid="history-count">{t("hist.count", { n: rows.length })}</span>
          )}
          <div className="ml-auto">
            <ConnectionBadge reconnecting={all.reconnecting} expired={all.errorStatus === 401} />
          </div>
        </div>

        {tab === "audit" ? (
          isAdmin ? renderAudit(audit.data, open) : null
        ) : (
          <article className={card}>
            {!all.data ? (
              <div className="space-y-[0.4rem]" data-testid="history-loading" aria-label={t("hist.loading")}>
                {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-[1.6rem] !shadow-none bg-ds-subtle" />)}
              </div>
            ) : rows.length === 0 ? (
              <EmptyState icon={ClipboardList} text={t("hist.empty")} testId="history-empty" />
            ) : (
              <table className="w-full border-separate border-spacing-0" data-testid="history-table">
                <thead>
                  <tr className="bg-ds-subtle">
                    <th className={`${th} rounded-l-ds-panel`}>{t("hist.col.code")}</th>
                    <th className={th}>{t("hist.col.time")}</th>
                    <th className={th}>{t("hist.col.status")}</th>
                    <th className={th}>{t("hist.col.priority")}</th>
                    <th className={th}>{t("hist.col.symptoms")}</th>
                    <th className={th}>{t("hist.col.district")}</th>
                    <th className={th}>{t("hist.col.ambulance")}</th>
                    <th className={th}>{t("hist.col.hospital")}</th>
                    <th className={`${th} rounded-r-ds-panel`} />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="cursor-pointer transition-colors hover:bg-ds-subtle" onClick={() => open(r.id)} data-testid={`history-row-${r.code}`}>
                      <td className={`${td} whitespace-nowrap font-bold text-ds-ink`}>
                        {r.code}
                        {r.is_seeded && <span className="ml-[0.3rem] rounded-full bg-ds-amber-bg px-[0.3rem] text-[0.48rem] font-semibold text-ds-amber-fg">{t("hist.simTag")}</span>}
                      </td>
                      <td className={`${td} whitespace-nowrap tabular-nums`}>{fmtDateTime(r.created_at, lang)}</td>
                      <td className={td}><StatusPill status={r.status} /></td>
                      <td className={td}><PriorityPill priority={r.priority} /></td>
                      <td className={`${td} max-w-[14rem] truncate`}>{capitalize(r.symptoms.map((s) => tx("sym", s)).join(", "))}</td>
                      <td className={`${td} whitespace-nowrap`}>{r.district ?? "—"}</td>
                      <td className={`${td} whitespace-nowrap font-semibold`}>{r.ambulance?.code ?? "—"}</td>
                      <td className={td}>
                        {r.hospital ? (
                          <span className="flex items-center gap-[0.25rem]">{r.hospital.name}{r.hospital.is_demo && <DemoBadge />}</span>
                        ) : "—"}
                      </td>
                      <td className={`${td} w-[1.5rem]`}><ChevronRight className="h-[0.85rem] w-[0.85rem] text-ds-faint" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </article>
        )}
      </div>
    </DispatcherShell>
  );

  function renderAudit(data: Audit | null, onOpen: (id: number) => void) {
    if (!data) {
      return (
        <div className="grid grid-cols-2 gap-[0.5rem]" data-testid="audit-loading">
          <Skeleton className="h-[16rem]" />
          <Skeleton className="h-[16rem]" />
        </div>
      );
    }
    return (
      <section className="grid grid-cols-[48fr_52fr] items-start gap-[0.5rem]" data-testid="audit-view">
        <article className={card} data-testid="audit-decisions">
          <CardHeader icon={Scale} title={t("audit.decisions")} sub={`(${data.dispatch_decisions.length})`} />
          {data.dispatch_decisions.length === 0 ? (
            <EmptyState icon={Scale} text={t("audit.empty")} />
          ) : (
            <table className="w-full border-separate border-spacing-0">
              <thead>
                <tr className="bg-ds-subtle">
                  <th className={`${th} rounded-l-ds-panel`}>{t("audit.col.time")}</th>
                  <th className={th}>{t("audit.col.incident")}</th>
                  <th className={th}>{t("audit.col.kind")}</th>
                  <th className={th}>{t("audit.col.recommended")}</th>
                  <th className={th}>{t("audit.col.chosen")}</th>
                  <th className={`${th} rounded-r-ds-panel`}>{t("audit.col.reason")}</th>
                </tr>
              </thead>
              <tbody>
                {data.dispatch_decisions.map((d) => (
                  <tr key={d.id} className="cursor-pointer hover:bg-ds-subtle" onClick={() => d.incident_id && onOpen(d.incident_id)}>
                    <td className={`${td} whitespace-nowrap tabular-nums`}>{fmtDateTime(d.created_at, lang)}</td>
                    <td className={`${td} whitespace-nowrap font-semibold text-ds-ink`}>{d.incident_code ?? "—"}</td>
                    <td className={td}>{t(`inc.dec.${d.kind}` as TKey)}</td>
                    <td className={td}>{d.recommended_label ?? "—"}</td>
                    <td className={`${td} font-semibold ${d.followed ? "text-ds-green-dark" : "text-ds-on-red"}`}>{d.chosen_label ?? "—"}</td>
                    <td className={`${td} text-ds-muted`}>{d.override_reason ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </article>
        <article className={card} data-testid="audit-access">
          <CardHeader icon={Eye} title={t("audit.access")} sub={`(${data.access_logs.length})`} />
          {data.access_logs.length === 0 ? (
            <EmptyState icon={Eye} text={t("audit.empty")} />
          ) : (
            <table className="w-full border-separate border-spacing-0">
              <thead>
                <tr className="bg-ds-subtle">
                  <th className={`${th} rounded-l-ds-panel`}>{t("audit.col.time")}</th>
                  <th className={th}>{t("audit.col.actor")}</th>
                  <th className={th}>{t("audit.col.resource")}</th>
                  <th className={th}>{t("audit.col.incident")}</th>
                  <th className={`${th} rounded-r-ds-panel`}>{t("audit.col.subject")}</th>
                </tr>
              </thead>
              <tbody>
                {data.access_logs.map((r) => (
                  <tr key={r.id}>
                    <td className={`${td} whitespace-nowrap tabular-nums`}>{fmtDateTime(r.time, lang)}</td>
                    <td className={td}>
                      <span className="flex items-center gap-[0.25rem] whitespace-nowrap">
                        <RolePill role={r.actor_role} label={tx("role", r.actor_role)} />
                        {r.actor_name ?? "—"}
                      </span>
                    </td>
                    <td className={`${td} ${r.resource === "medical_profile" ? "font-semibold text-ds-on-red" : ""}`}>{tx("resource", r.resource)}</td>
                    <td className={`${td} whitespace-nowrap font-semibold text-ds-ink`}>{r.incident_code ?? "—"}</td>
                    <td className={td}>{r.subject_name ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </article>
      </section>
    );
  }
}
