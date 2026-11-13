"use client";

import { Ambulance as AmbulanceIcon, BedDouble, PhoneCall } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import AmbulanceComparison, { type DispatchFn } from "@/components/dispatcher/AmbulanceComparison";
import DispatcherShell from "@/components/dispatcher/DispatcherShell";
import HospitalStage, { type ConfirmHospitalFn } from "@/components/dispatcher/HospitalStage";
import IncidentCard from "@/components/dispatcher/IncidentCard";
import KpiRow from "@/components/dispatcher/KpiRow";
import MapPanel from "@/components/dispatcher/MapPanel";
import RerouteBanner from "@/components/dispatcher/RerouteBanner";
import StageBand from "@/components/dispatcher/StageBand";
import ConnectionBadge from "@/components/ui/ConnectionBadge";
import { apiFetch } from "@/lib/api";
import {
  FINISHED, type Ambulance, type IncidentDetail, type IncidentSummary, type Recommendations, type Stats,
} from "@/lib/dispatcher";
import { useI18n } from "@/lib/i18n";
import { usePolling, useSessionExpiredRedirect } from "@/lib/usePolling";

/** /dispatcher — docs/design/03 content with 04 navy chrome. Everything polled every 1.5 s (R7). */
export default function DispatcherPage() {
  const { t } = useI18n();
  const list = usePolling<IncidentSummary[]>("/incidents");
  const stats = usePolling<Stats>("/dispatcher/stats");
  const fleet = usePolling<Ambulance[]>("/ambulances");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const detail = usePolling<IncidentDetail>(selectedId ? `/incidents/${selectedId}` : null);
  const recs = usePolling<Recommendations>(selectedId ? `/incidents/${selectedId}/recommendations` : null);
  useSessionExpiredRedirect(list.errorStatus, stats.errorStatus, fleet.errorStatus, detail.errorStatus, recs.errorStatus);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  // Deep link from other dispatcher pages (e.g. /city sidebar): /dispatcher?incident=<id>.
  useEffect(() => {
    const id = Number(new URLSearchParams(window.location.search).get("incident"));
    if (id) setSelectedId(id);
  }, []);

  // Default selection: newest active incident; keep the dispatcher's choice while it exists.
  useEffect(() => {
    const rows = list.data;
    if (!rows) return;
    if (selectedId && rows.some((r) => r.id === selectedId)) return;
    const next = rows.find((r) => !FINISHED.has(r.status)) ?? rows[0];
    setSelectedId(next ? next.id : null);
  }, [list.data, selectedId]);

  const refreshAll = useCallback(() => {
    list.refresh();
    stats.refresh();
    fleet.refresh();
    detail.refresh();
    recs.refresh();
  }, [list, stats, fleet, detail, recs]);

  const act = useCallback(
    async (path: string, body: unknown = {}) => {
      setBusy(true);
      setError(null);
      try {
        await apiFetch(path, { method: "POST", body: JSON.stringify(body) });
        refreshAll();
        return true;
      } catch (e) {
        setError(t("dsp.error", { msg: e instanceof Error ? e.message : String(e) }));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [refreshAll, t],
  );

  const onDispatch: DispatchFn = (ambulanceId, opts) =>
    act(`/incidents/${selectedId}/dispatch`, { ambulance_id: ambulanceId, quick: !!opts.quick, override_reason: opts.override_reason ?? null });
  const onConfirmHospital: ConfirmHospitalFn = (hospitalId, overrideReason) =>
    act(`/incidents/${selectedId}/hospital`, { hospital_id: hospitalId, override_reason: overrideReason ?? null });

  const createDemo = async () => {
    setCreating(true);
    setError(null);
    try {
      const inc = await apiFetch<IncidentSummary>("/demo/new-incident", { method: "POST" });
      setSelectedId(inc.id);
      refreshAll();
    } catch (e) {
      setError(t("dispatcher.createError", { msg: e instanceof Error ? e.message : String(e) }));
    } finally {
      setCreating(false);
    }
  };

  // Ignore responses that still belong to the previously selected incident.
  const incident = detail.data && detail.data.id === selectedId ? detail.data : null;
  const rec = recs.data && recs.data.incident_id === selectedId ? recs.data : null;
  const reroute = incident?.pending_reroute ?? null;
  const ambulances = fleet.data ?? [];
  const reconnecting = list.reconnecting || detail.reconnecting;

  return (
    <DispatcherShell
      incidents={list.data}
      selectedId={selectedId}
      onSelect={setSelectedId}
      onCreateDemo={createDemo}
      creating={creating}
      alerts={(stats.data?.waiting_patients ?? 0) + (reroute ? 1 : 0)}
    >
      <div className="flex flex-col gap-[0.5rem]">
        <KpiRow stats={stats.data} incident={incident} />

        {(reconnecting || list.errorStatus === 401) && (
          <div className="flex justify-end">
            <ConnectionBadge reconnecting={reconnecting} expired={list.errorStatus === 401} />
          </div>
        )}
        {error && (
          <p role="alert" className="rounded-ds-panel border border-ds-red-200 bg-ds-red-100 px-[0.75rem] py-[0.4rem] text-[0.7rem] text-ds-on-red">
            {error}
          </p>
        )}
        {reroute && (
          <RerouteBanner
            reroute={reroute}
            busy={busy}
            onAccept={() => act(`/incidents/${selectedId}/reroute/accept`)}
            onReject={() => act(`/incidents/${selectedId}/reroute/reject`)}
          />
        )}

        {list.data && list.data.length === 0 ? (
          <div className="flex flex-col items-center gap-[0.6rem] rounded-ds-card border border-ds-border bg-white py-[3rem] shadow-ds-card" data-testid="empty-state">
            <PhoneCall className="h-[2rem] w-[2rem] text-ds-faint" />
            <p className="text-[0.85rem] font-semibold text-ds-body">{t("dsp.queue.empty")}</p>
            <button
              type="button"
              onClick={createDemo}
              disabled={creating}
              className="rounded-ds-panel bg-ds-red-btn px-[1rem] py-[0.45rem] text-[0.75rem] font-semibold text-white shadow-ds-red disabled:opacity-60"
            >
              {creating ? t("dispatcher.creating") : t("dispatcher.createDemo")}
            </button>
          </div>
        ) : !incident || !rec ? (
          <p className="rounded-ds-card bg-white p-[1.5rem] text-[0.75rem] text-ds-muted shadow-ds-card">{t("dispatcher.loading")}</p>
        ) : (
          <>
            <StageBand icon={AmbulanceIcon} pill={t("dsp.stage1.pill")} title={t("dsp.stage1.title")} info={t("dsp.stage1.info")} />
            <section className="grid grid-cols-[26fr_30.7fr_54fr] gap-[0.6rem]" data-testid="stage1">
              <IncidentCard incident={incident} />
              <MapPanel
                incidentKey={String(incident.id)}
                center={{ lat: incident.lat, lng: incident.lng }}
                ambulances={ambulances}
                assignedId={incident.ambulance?.id ?? null}
                showCandidates={rec.ambulance.stage_open}
                assignedRoute={incident.ambulance?.route ?? null}
              />
              <AmbulanceComparison
                incident={incident}
                recs={rec.ambulance}
                ambulances={ambulances}
                busy={busy}
                onDispatch={onDispatch}
              />
            </section>
            <StageBand
              icon={BedDouble}
              pill={t("dsp.stage2.pill")}
              title={t("dsp.stage2.title")}
              info={t("dsp.stage2.info")}
              muted={rec.hospital.locked}
            />
            <HospitalStage key={incident.id} incident={incident} recs={rec.hospital} busy={busy} onConfirm={onConfirmHospital} />
          </>
        )}
      </div>
    </DispatcherShell>
  );
}
