"use client";

import { Ambulance as AmbIcon, Check, ChevronDown, CircleCheck, Star, Zap } from "lucide-react";
import { useState } from "react";
import {
  fitLevel, fmtClock, fmt1, fmtNum, firstEvent,
  type Ambulance, type AmbulanceCandidate, type IncidentDetail, type Recommendations, type Traffic,
} from "@/lib/dispatcher";
import { useI18n } from "@/lib/i18n";
import type { TKey } from "@/lib/i18n/az";
import Modal from "./Modal";

const BAR_COLOR: Record<Exclude<Traffic, null>, string> = { light: "#2F9D42", medium: "#E6AF36", heavy: "#D41D1D" };
const FIT_CLASS = {
  high: "bg-ds-green-50 text-ds-pill-fg",
  mid: "bg-ds-amber-bg text-ds-amber-fg",
  low: "bg-ds-red-100 text-ds-on-red",
} as const;

function TrafficBars({ traffic }: { traffic: Traffic }) {
  const color = traffic ? BAR_COLOR[traffic] : "#C9D1DA";
  return (
    <span aria-hidden className="flex h-[0.8rem] items-end gap-[0.09rem]">
      {[0.3, 0.5, 0.7, 0.9].map((h) => (
        <span key={h} className="w-[0.17rem] rounded-[1px]" style={{ height: `${h * 0.9}rem`, background: color }} />
      ))}
    </span>
  );
}

type Row = AmbulanceCandidate & { snapshotPct: number; isRecommended: boolean };

export type DispatchFn = (ambulanceId: number, opts: { quick?: boolean; override_reason?: string }) => Promise<boolean>;

export default function AmbulanceComparison({ incident, recs, ambulances, busy, onDispatch }: {
  incident: IncidentDetail;
  recs: Recommendations["ambulance"];
  ambulances: Ambulance[];
  busy: boolean;
  onDispatch: DispatchFn;
}) {
  const { t, lang, ts } = useI18n();
  const [whyOpen, setWhyOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [overrideId, setOverrideId] = useState<number | null>(null);
  const [reason, setReason] = useState("");

  // After confirmation, freeze the ranking to the snapshot stored with the decision (dispatch_decisions.scores).
  const decisions = (incident.dispatch_decisions ?? []).filter((d) => d.kind === "AMBULANCE");
  const snapshot = decisions.find((d) => (d.scores?.length ?? 0) > 1 && d.scores!.every((s) => s.code));
  const lastDecision = decisions[decisions.length - 1];
  // Latest decision wins (an accepted reroute records the new unit as the recommendation).
  const recommendedId = lastDecision?.recommended_id ?? recs.recommended_id;
  const assignedId = incident.ambulance?.id ?? null;
  // Snapshot rows carry code/distance/ETA/traffic/reasons; live candidates drop busy units.
  const candidates: AmbulanceCandidate[] = snapshot
    ? snapshot.scores!.map((s) => ({
        crew_ready: true, recommended: s.id === snapshot.recommended_id, traffic: null, reasons: [],
        ...s, rank: s.rank ?? 99,
      }) as AmbulanceCandidate)
    : recs.candidates;

  const byRank = [...candidates].sort((a, b) => a.rank - b.rank);
  const shown = byRank.slice(0, 3);
  if (assignedId && !shown.some((c) => c.id === assignedId)) {
    const extra = candidates.find((c) => c.id === assignedId);
    if (extra) shown.push(extra);
  }
  // Mockup 03 lists the compared units by distance; the recommendation is highlighted, not re-ordered.
  const rows: Row[] = shown
    .sort((a, b) => a.distance_km - b.distance_km)
    .map((c) => ({ ...c, snapshotPct: c.suitability_pct, isRecommended: c.id === recommendedId }));
  const etas = rows.map((r) => r.eta_min);
  const best = Math.min(...etas);
  const worst = Math.max(...etas);
  const rec = candidates.find((c) => c.id === recommendedId) ?? null;
  const chosen = candidates.find((c) => c.id === assignedId) ?? null;
  const why = chosen ?? rec;
  const statusOf = (id: number): TKey => {
    if (id === assignedId) return "dsp.amb.status.assigned";
    const s = ambulances.find((a) => a.id === id)?.status;
    return s === "IDLE" ? "dsp.amb.status.ready" : s === "OFFLINE" ? "dsp.amb.status.offline" : "dsp.amb.status.busy";
  };
  const open = recs.stage_open;
  const dispatchedAt = firstEvent(incident.timeline, "DISPATCHED")?.timestamp;
  const idle = (id: number) => ambulances.find((a) => a.id === id)?.status === "IDLE";

  const submitOverride = async () => {
    if (overrideId == null || reason.trim().length < 2) return;
    if (await onDispatch(overrideId, { override_reason: reason.trim() })) {
      setOverrideOpen(false);
      setReason("");
    }
  };

  const th = "px-[0.3rem] py-[0.3rem] text-[0.56rem] font-semibold leading-tight text-ds-ink";
  const td = "px-[0.35rem] py-[0.32rem] text-[0.64rem] text-ds-body";

  return (
    <article className="flex flex-col rounded-ds-card border border-ds-border bg-white px-[0.6rem] pb-[0.5rem] pt-[0.45rem] shadow-ds-card" data-testid="ambulance-comparison">
      <header className="mb-[0.35rem] flex items-center gap-[0.5rem]">
        <span className="flex h-[1.5rem] w-[1.5rem] items-center justify-center rounded-ds-chip bg-ds-teal-pill text-white">
          <Star className="h-[0.85rem] w-[0.85rem]" strokeWidth={2} />
        </span>
        <h3 className="whitespace-nowrap text-[0.78rem] font-bold text-ds-ink">{t("dsp.amb.title")}</h3>
        <div className="ml-auto flex flex-col items-end whitespace-nowrap text-[0.56rem] leading-[0.75rem]">
          <button
            type="button"
            onClick={() => setWhyOpen((o) => !o)}
            aria-expanded={whyOpen}
            className="flex items-center gap-[0.2rem] font-semibold text-ds-teal"
            data-testid="why-toggle"
          >
            {t("dsp.amb.why")}
            <ChevronDown className={`h-[0.8rem] w-[0.8rem] transition ${whyOpen ? "rotate-180" : ""}`} strokeWidth={2.4} />
          </button>
          {open && (
            <button
              type="button"
              data-testid="override-open"
              onClick={() => {
                setOverrideId(null);
                setOverrideOpen(true);
              }}
              className="font-semibold text-ds-muted underline decoration-dotted underline-offset-2 hover:text-ds-ink"
            >
              {t("dsp.amb.other")}
            </button>
          )}
        </div>
      </header>

      <div className="mb-[0.45rem] overflow-hidden rounded-ds-panel border border-ds-divider">
        <table className="w-full table-fixed border-separate border-spacing-0 text-center" data-testid="ambulance-table">
          <colgroup>
            <col className="w-[13%]" />
            <col className="w-[10%]" />
            <col className="w-[15%]" />
            <col className="w-[18.5%]" />
            <col className="w-[12%]" />
            <col className="w-[31.5%]" />
          </colgroup>
          <thead className="bg-ds-subtle">
            <tr>
              <th className={`${th} text-left`}>{t("dsp.amb.col.code")}</th>
              <th className={th}>{t("dsp.amb.col.distance")}</th>
              <th className={th}>{t("dsp.amb.col.eta")}</th>
              <th className={`${th} text-left`}>{t("dsp.amb.col.traffic")}</th>
              <th className={th}>{t("dsp.amb.col.status")}</th>
              <th className={th}>{t("dsp.amb.col.fit")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const lvl = fitLevel(r.snapshotPct);
              const etaCls =
                r.eta_min === best ? "bg-ds-eta-good text-ds-eta-good-fg"
                : r.eta_min === worst ? "bg-ds-eta-bad text-ds-eta-bad-fg"
                : "bg-ds-subtle text-ds-ink";
              const hl = r.isRecommended;
              const cellHl = hl ? "bg-ds-green-100 border-y-[1.5px] border-ds-ring first:border-l-[1.5px] last:border-r-[1.5px] first:rounded-l-ds-panel last:rounded-r-ds-panel" : "border-t border-ds-divider";
              return (
                <tr key={r.id} data-testid={`amb-row-${r.code}`} data-recommended={hl ? "true" : "false"}>
                  <td className={`${td} ${cellHl} text-left`}>
                    <span className="flex items-center gap-[0.4rem] whitespace-nowrap">
                      <AmbIcon className="h-[1rem] w-[1rem] shrink-0 text-ds-red" strokeWidth={1.9} />
                      <span className="text-[0.72rem] font-bold text-ds-ink">{r.code}</span>
                    </span>
                  </td>
                  <td className={`${td} ${cellHl} whitespace-nowrap tabular-nums`}>{fmt1(r.distance_km, lang)} km</td>
                  <td className={`${td} ${cellHl}`}>
                    <span className={`inline-block min-w-[3.2rem] whitespace-nowrap rounded-ds-chip px-[0.45rem] py-[0.18rem] text-[0.68rem] font-bold tabular-nums ${etaCls}`}>
                      {fmtNum(r.eta_min, lang)} {t("dsp.min")}
                    </span>
                  </td>
                  <td className={`${td} ${cellHl} overflow-hidden text-left`}>
                    {/* Wrapper may wrap (empty-state label spans two lines) so it never spills into Status. */}
                    <span className="flex min-w-0 items-center gap-[0.35rem]">
                      <TrafficBars traffic={r.traffic} />
                      <span className="min-w-0 leading-tight">
                        {r.traffic ? (
                          <>
                            <span className="block whitespace-nowrap text-[0.6rem]">{t(`dsp.traffic.${r.traffic}.title` as TKey)}</span>
                            <span className="block whitespace-nowrap text-[0.56rem] text-ds-muted">{t(`dsp.traffic.${r.traffic}.sub` as TKey)}</span>
                          </>
                        ) : (
                          <span className="block whitespace-normal break-words text-[0.58rem] text-ds-muted">{t("dsp.traffic.none")}</span>
                        )}
                      </span>
                    </span>
                  </td>
                  <td className={`${td} ${cellHl} whitespace-nowrap`}>{t(statusOf(r.id))}</td>
                  <td className={`${td} ${cellHl}`}>
                    <span className="flex items-center justify-center gap-[0.3rem]">
                      {/* "Yüksək" / "(95%)" on two lines, as in 03 */}
                      <span className={`min-w-[3.4rem] rounded-ds-chip px-[0.35rem] py-[0.1rem] text-[0.6rem] font-semibold leading-tight tabular-nums ${FIT_CLASS[lvl]}`}>
                        {t(`dsp.fit.${lvl}`, { p: r.snapshotPct }).split(/ (?=\()/).map((part) => (
                          <span key={part} className="block whitespace-nowrap">{part}</span>
                        ))}
                      </span>
                      {hl && (
                        <span className="flex items-center gap-[0.2rem] whitespace-nowrap rounded-ds-chip bg-ds-green-confirm px-[0.4rem] py-[0.25rem] text-[0.58rem] font-semibold text-white shadow-ds-green">
                          <Check className="h-[0.7rem] w-[0.7rem]" strokeWidth={3} />
                          {t("dsp.recommended")}
                        </span>
                      )}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Action bar: recommendation + explicit human confirmation (R1, D3). */}
      <div className="mt-auto flex items-center gap-[0.6rem] rounded-ds-panel bg-ds-banner px-[0.6rem] py-[0.4rem] text-white" data-testid="dispatch-bar">
        {open && rec ? (
          <>
            <span className="flex h-[1.5rem] w-[1.5rem] shrink-0 items-center justify-center rounded-full bg-white/20">
              <Star className="h-[0.85rem] w-[0.85rem]" fill="currentColor" />
            </span>
            <span className="min-w-0 flex-1 text-[0.8rem] font-bold">
              {t("dsp.amb.recBar", { code: rec.code, eta: fmtNum(rec.eta_min, lang) })}
            </span>
            <button
              type="button"
              data-testid="confirm-dispatch"
              disabled={busy}
              onClick={() => setConfirmOpen(true)}
              className="flex items-center gap-[0.3rem] rounded-ds-panel bg-white px-[0.7rem] py-[0.35rem] text-[0.7rem] font-semibold text-ds-teal shadow-sm disabled:opacity-60"
            >
              <CircleCheck className="h-[0.85rem] w-[0.85rem]" strokeWidth={2.2} />
              {t("dsp.amb.confirm")}
            </button>
            <button
              type="button"
              data-testid="quick-dispatch"
              disabled={busy}
              onClick={() => onDispatch(rec.id, { quick: true })}
              className="flex items-center gap-[0.3rem] rounded-ds-panel border border-white/80 px-[0.7rem] py-[0.35rem] text-[0.7rem] font-semibold text-white disabled:opacity-60"
            >
              <Zap className="h-[0.85rem] w-[0.85rem]" fill="currentColor" />
              {t("dsp.amb.quick")}
            </button>
          </>
        ) : chosen ? (
          <>
            <CircleCheck className="h-[1.1rem] w-[1.1rem] shrink-0" strokeWidth={2.2} />
            <span className="min-w-0 flex-1 text-[0.8rem] font-bold">
              {t("dsp.amb.confirmedBar", { code: chosen.code, time: fmtClock(dispatchedAt, lang) })}
            </span>
            {lastDecision?.override_reason && (
              <span className="max-w-[45%] truncate text-[0.62rem] text-white/90" title={lastDecision.override_reason}>
                {t("dsp.amb.overrideNote", { reason: lastDecision.override_reason })}
              </span>
            )}
          </>
        ) : (
          <span className="text-[0.75rem] font-semibold">—</span>
        )}
      </div>

      {whyOpen && why && (
        <ul className="mt-[0.35rem] space-y-[0.15rem] rounded-ds-panel bg-ds-subtle px-[0.6rem] py-[0.4rem] text-[0.62rem] text-ds-body" data-testid="why-list">
          {why.reasons.map((r) => (
            <li key={r} className="flex gap-[0.3rem]">
              <Check className="mt-[0.1rem] h-[0.7rem] w-[0.7rem] shrink-0 text-ds-green" strokeWidth={3} />
              {ts(r)}
            </li>
          ))}
        </ul>
      )}

      {confirmOpen && rec && (
        <Modal title={t("dsp.amb.modal.title")} onClose={() => setConfirmOpen(false)} testId="confirm-modal">
          <p>{t("dsp.amb.modal.body", { code: rec.code, type: rec.type, eta: fmtNum(rec.eta_min, lang), km: fmt1(rec.distance_km, lang) })}</p>
          <ul className="mt-[0.5rem] space-y-[0.15rem] text-[0.66rem]">
            {rec.reasons.map((r) => (
              <li key={r} className="flex gap-[0.3rem]">
                <Check className="mt-[0.1rem] h-[0.7rem] w-[0.7rem] shrink-0 text-ds-green" strokeWidth={3} />
                {ts(r)}
              </li>
            ))}
          </ul>
          <div className="mt-[0.8rem] flex justify-end gap-[0.5rem]">
            <button type="button" onClick={() => setConfirmOpen(false)} className="rounded-ds-panel border border-ds-border px-[0.8rem] py-[0.35rem] font-semibold">
              {t("dsp.modal.cancel")}
            </button>
            <button
              type="button"
              data-testid="confirm-dispatch-final"
              disabled={busy}
              onClick={async () => {
                if (await onDispatch(rec.id, {})) setConfirmOpen(false);
              }}
              className="flex items-center gap-[0.3rem] rounded-ds-panel bg-ds-green-confirm px-[0.8rem] py-[0.35rem] font-semibold text-white shadow-ds-green disabled:opacity-60"
            >
              <Check className="h-[0.8rem] w-[0.8rem]" strokeWidth={3} /> {t("dsp.modal.confirm")}
            </button>
          </div>
        </Modal>
      )}

      {overrideOpen && (
        <Modal title={t("dsp.override.ambTitle")} onClose={() => setOverrideOpen(false)} testId="override-modal">
          <div className="space-y-[0.3rem]">
            {[...recs.candidates]
              .sort((a, b) => a.rank - b.rank)
              .filter((c) => c.id !== recommendedId)
              .map((c) => (
                <label
                  key={c.id}
                  className={`flex cursor-pointer items-center gap-[0.5rem] rounded-ds-panel border px-[0.5rem] py-[0.35rem] ${
                    overrideId === c.id ? "border-ds-ring bg-ds-green-100" : "border-ds-border"
                  } ${idle(c.id) ? "" : "cursor-not-allowed opacity-50"}`}
                >
                  <input
                    type="radio"
                    name="override"
                    disabled={!idle(c.id)}
                    checked={overrideId === c.id}
                    onChange={() => setOverrideId(c.id)}
                  />
                  <span className="w-[3rem] font-bold text-ds-ink">{c.code}</span>
                  <span className="w-[2.2rem] text-ds-muted">{c.type}</span>
                  <span className="tabular-nums">{fmtNum(c.eta_min, lang)} {t("dsp.min")}</span>
                  <span className="tabular-nums text-ds-muted">{fmt1(c.distance_km, lang)} km</span>
                  <span className="ml-auto tabular-nums text-ds-muted">{c.suitability_pct}%</span>
                </label>
              ))}
          </div>
          <label className="mt-[0.6rem] block font-semibold text-ds-ink">
            {t("dsp.override.reason")}
            <textarea
              data-testid="override-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={300}
              rows={2}
              placeholder={t("dsp.override.placeholder")}
              className="mt-[0.25rem] block w-full rounded-ds-panel border border-ds-border bg-ds-subtle px-[0.5rem] py-[0.35rem] font-normal text-ds-body outline-none focus:border-ds-ring"
            />
          </label>
          <p className="mt-[0.3rem] text-[0.62rem] text-ds-muted">{t("dsp.override.hint")}</p>
          <div className="mt-[0.7rem] flex justify-end gap-[0.5rem]">
            <button type="button" onClick={() => setOverrideOpen(false)} className="rounded-ds-panel border border-ds-border px-[0.8rem] py-[0.35rem] font-semibold">
              {t("dsp.modal.cancel")}
            </button>
            <button
              type="button"
              data-testid="override-submit"
              disabled={busy || overrideId == null || reason.trim().length < 2}
              onClick={submitOverride}
              className="rounded-ds-panel bg-ds-red-btn px-[0.8rem] py-[0.35rem] font-semibold text-white shadow-ds-red disabled:opacity-50"
            >
              {t("dsp.override.submit")}
            </button>
          </div>
        </Modal>
      )}
    </article>
  );
}
