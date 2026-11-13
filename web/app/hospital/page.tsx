"use client";

import { BarChart3, BedDouble, CircleCheck, ClipboardCheck, ClipboardList } from "lucide-react";
import { useState } from "react";
import CaseCard from "@/components/hospital/CaseCard";
import HospitalHeader from "@/components/hospital/HospitalHeader";
import ResourcePanel, { type CapacityDraft } from "@/components/hospital/ResourcePanel";
import PortalShell, { type PortalNavItem } from "@/components/portal/PortalShell";
import { ApiError, apiFetch } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import type { ChecklistItem, HospitalDashboard } from "@/lib/portal";
import { usePolling, useSessionExpiredRedirect } from "@/lib/usePolling";

/** /hospital — hospital portal (docs/design/04 layout + 01 preparation status). Polls 1.5 s. */
export default function HospitalPage() {
  const { t } = useI18n();
  const { data, reconnecting, errorStatus, refresh } = usePolling<HospitalDashboard>("/hospitals/me/dashboard");
  useSessionExpiredRedirect(errorStatus);
  const [active, setActive] = useState("#incoming");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const act = async (path: string, init: RequestInit = { method: "POST" }) => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(path, init);
      refresh();
      return true;
    } catch (e) {
      setError(t("pt.error", { msg: e instanceof ApiError ? e.message : String(e) }));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const nav: PortalNavItem[] = [
    { key: "hp.nav.incoming", icon: ClipboardList, href: "#incoming", badge: data?.incoming_count || undefined },
    { key: "hp.nav.prepared", icon: ClipboardCheck, href: "#prepared" },
    { key: "hp.nav.resources", icon: BedDouble, href: "#resources" },
    { key: "hp.nav.reports", icon: BarChart3, href: "#reports" },
  ];

  const pill = (
    <span className={`flex items-center gap-[0.375rem] rounded-full px-[0.625rem] py-[0.25rem] text-[0.656rem] font-semibold ${
      reconnecting ? "bg-ds-amber-bg text-ds-amber-fg" : "bg-ds-pill-bg text-ds-pill-fg"}`}>
      <span className={`h-[0.45rem] w-[0.45rem] rounded-full ${reconnecting ? "bg-ds-medium" : "bg-ds-green"}`} />
      {reconnecting ? t("pt.reconnecting") : t("pt.online")}
    </span>
  );

  return (
    <PortalShell role="hospital" titleKey="hp.title" userKey="hp.user" userSubKey="hp.role" nav={nav} active={active} onNavigate={setActive} pill={pill}>
      {!data ? (
        <div className="h-[10rem] animate-pulse rounded-ds-card bg-white shadow-ds-card" />
      ) : (
        <div className="mx-auto max-w-[72rem] space-y-[0.75rem]">
          <HospitalHeader data={data} />

          {error && (
            <div role="alert" className="rounded-ds-panel border border-ds-red-200 bg-ds-red-50 px-[0.75rem] py-[0.45rem] text-[0.7rem] text-ds-on-red">
              {error}
            </div>
          )}

          <section id="incoming" className="scroll-mt-[5rem] space-y-[0.5rem]" data-testid="requests">
            <div className="flex items-center gap-[0.5rem]">
              <h2 className="text-[1.1rem] font-bold text-ds-ink">{t("hp.requests")}</h2>
              {data.incoming_count > 0 && (
                <span className="rounded-full bg-ds-badge px-[0.5rem] py-[0.1rem] text-[0.62rem] font-bold text-white" data-testid="new-count">
                  {t("hp.newCount", { n: data.incoming_count })}
                </span>
              )}
            </div>
            {data.cases.length === 0 ? (
              <div className="rounded-ds-card border border-dashed border-ds-border bg-white px-[1rem] py-[1.2rem] text-center" data-testid="no-cases">
                <div className="text-[0.8rem] font-semibold text-ds-ink">{t("hp.noCases")}</div>
                <div className="mt-[0.2rem] text-[0.66rem] text-ds-muted">{t("hp.noCasesHint")}</div>
              </div>
            ) : (
              data.cases.map((c) => (
                <CaseCard
                  key={c.id}
                  c={c}
                  busy={busy}
                  onAccept={() => act(`/incidents/${c.id}/hospital/accept`)}
                  onDecline={(reason) => act(`/incidents/${c.id}/hospital/decline`, { method: "POST", body: JSON.stringify({ reason }) })}
                  onCheck={(item: ChecklistItem, done: boolean) =>
                    act(`/incidents/${c.id}/hospital/checklist`, { method: "POST", body: JSON.stringify({ item, done }) })}
                  onHandOver={() => act(`/incidents/${c.id}/handover`)}
                />
              ))
            )}
          </section>

          <ResourcePanel
            hospital={data.hospital}
            busy={busy}
            onSave={(d: CapacityDraft) =>
              act(`/hospitals/${data.hospital.id}/capacity`, { method: "PATCH", body: JSON.stringify(d) })}
          />

          <section id="prepared" className="scroll-mt-[5rem] rounded-ds-card border border-ds-border bg-white p-[0.75rem] shadow-ds-card" data-testid="prepared">
            <h2 className="mb-[0.45rem] text-[0.94rem] font-bold text-ds-ink">{t("hp.nav.prepared")}</h2>
            {data.handed_over.length === 0 ? (
              <p className="text-[0.68rem] text-ds-muted">{t("hp.preparedEmpty")}</p>
            ) : (
              <ul className="flex flex-wrap gap-[0.4rem]">
                {data.handed_over.map((h) => (
                  <li key={h.id} className="inline-flex items-center gap-[0.3rem] rounded-full bg-ds-pill-bg px-[0.6rem] py-[0.2rem] text-[0.66rem] font-semibold tabular-nums text-ds-pill-fg">
                    <CircleCheck className="h-[0.8rem] w-[0.8rem]" /> {h.code}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </PortalShell>
  );
}
