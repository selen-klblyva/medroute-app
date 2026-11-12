"use client";

import { useState } from "react";
import AppShell from "@/components/ui/AppShell";
import ConnectionBadge from "@/components/ui/ConnectionBadge";
import { PriorityPill, StatusPill } from "@/components/ui/StatusPill";
import { apiFetch } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { usePolling } from "@/lib/usePolling";

type IncidentRow = {
  id: number;
  code: string;
  status: string;
  priority: string;
  address: string;
  symptoms: string[];
  ambulance: { code: string } | null;
  created_at: string;
};

const DONE = new Set(["CLOSED", "CANCELLED", "HANDED_OVER"]);
const MOVING = new Set(["DISPATCHED", "EN_ROUTE", "TRANSPORTING"]);
const COLUMNS = ["col.code", "col.status", "col.priority", "col.address", "col.symptoms", "col.ambulance", "col.created"] as const;

export default function DispatcherPage() {
  const { t, lang } = useI18n();
  const { data, reconnecting, errorStatus, refresh } = usePolling<IncidentRow[]>("/incidents");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const rows = data ?? [];
  const active = rows.filter((r) => !DONE.has(r.status));
  // Order and labels follow docs/design/03-dispatcher.jpg.
  const kpis = [
    { key: "dispatcher.kpi.active" as const, value: active.length, tone: "bg-primary-soft text-primary", icon: "📞" },
    { key: "dispatcher.kpi.enRoute" as const, value: rows.filter((r) => MOVING.has(r.status)).length, tone: "bg-success-soft text-success", icon: "🚑" },
    { key: "dispatcher.kpi.waiting" as const, value: rows.filter((r) => r.status === "CREATED").length, tone: "bg-success-soft text-success", icon: "🛏️" },
  ];

  const createDemo = async () => {
    setCreating(true);
    setCreateError(null);
    try {
      await apiFetch("/demo/new-incident", { method: "POST" });
      refresh();
    } catch (e) {
      setCreateError(t("dispatcher.createError", { msg: e instanceof Error ? e.message : String(e) }));
    } finally {
      setCreating(false);
    }
  };

  const fmtTime = (iso: string) =>
    new Date(iso).toLocaleTimeString(lang === "az" ? "az-Latn-AZ" : "en-GB", { hour: "2-digit", minute: "2-digit" });

  return (
    <AppShell
      titleKey="dispatcher.title"
      role="dispatcher"
      roleKey="login.as.dispatcher"
      subtitleKey="dispatcher.role"
      nav={[{ key: "nav.opsPanel", active: true }, { key: "nav.activeCalls", badge: active.length }]}
      actions={<ConnectionBadge reconnecting={reconnecting} expired={errorStatus === 401} />}
    >
      <div className="grid gap-4 sm:grid-cols-3">
        {kpis.map((k) => (
          <div key={k.key} className="flex items-center gap-3 rounded-card bg-white p-4 shadow-card">
            <span aria-hidden className={`flex h-11 w-11 items-center justify-center rounded-xl text-xl ${k.tone}`}>{k.icon}</span>
            <div>
              <div className="text-xs font-medium text-ink-muted">{t(k.key)}</div>
              <div data-testid={k.key} className="text-2xl font-bold">{data ? k.value : "–"}</div>
            </div>
          </div>
        ))}
      </div>

      <section className="mt-5 rounded-card bg-white shadow-card">
        <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
          <h2 className="text-base font-bold">{t("dispatcher.queue")}</h2>
          <button
            type="button"
            data-testid="create-demo"
            onClick={createDemo}
            disabled={creating}
            className="ml-auto rounded-btn bg-primary px-4 py-2 text-sm font-semibold text-white shadow-cta transition hover:bg-primary-dark disabled:opacity-60"
          >
            {creating ? t("dispatcher.creating") : t("dispatcher.createDemo")}
          </button>
        </div>
        {createError && (
          <p role="alert" className="mx-4 mt-3 rounded-btn bg-primary-soft px-3 py-2 text-sm text-primary">{createError}</p>
        )}
        {!data ? (
          <p className="p-6 text-sm text-ink-muted">{t("dispatcher.loading")}</p>
        ) : rows.length === 0 ? (
          <p className="p-6 text-sm text-ink-muted">{t("dispatcher.empty")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm" data-testid="incident-table">
              <thead className="bg-surface text-xs text-ink-muted">
                <tr>
                  {COLUMNS.map((c) => (
                    <th key={c} className="px-4 py-2.5 font-semibold">{t(c)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t border-line">
                    <td className="whitespace-nowrap px-4 py-3 font-semibold">{r.code}</td>
                    <td className="px-4 py-3"><StatusPill status={r.status} /></td>
                    <td className="px-4 py-3"><PriorityPill priority={r.priority} /></td>
                    <td className="px-4 py-3">{r.address}</td>
                    <td className="px-4 py-3 text-ink-muted">{r.symptoms.join(", ")}</td>
                    <td className="px-4 py-3">{r.ambulance?.code ?? "—"}</td>
                    <td className="px-4 py-3 tabular-nums">{fmtTime(r.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </AppShell>
  );
}
