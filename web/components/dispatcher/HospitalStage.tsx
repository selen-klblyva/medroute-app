"use client";

/* eslint-disable @next/next/no-img-element */
import { Check, ClipboardList, Clock, HeartPulse, Hospital, Info, Lock, Star, Stethoscope, TriangleExclamationPoint, UserPlus } from "lucide-react";
import { useState } from "react";
import {
  SPECIALTY_CAPS, capitalize, fmtNum,
  type HospitalCandidate, type IncidentDetail, type Recommendations, type Vitals,
} from "@/lib/dispatcher";
import { useI18n } from "@/lib/i18n";
import type { TKey } from "@/lib/i18n/az";
import Modal from "./Modal";

const FRESH_CLASS = {
  green: "bg-ds-green-50 text-ds-green-dark",
  yellow: "bg-ds-amber-bg text-ds-amber-fg",
  red: "bg-ds-red text-white font-semibold", // > 30 min (R4): unmistakably red
} as const;

type ChipTone = "plain" | "red" | "amber";
const CHIP: Record<ChipTone, string> = {
  plain: "bg-white text-ds-body border-ds-divider",
  red: "bg-white text-ds-red border-ds-divider",
  amber: "bg-ds-amber-chip text-ds-amber-fg border-[#F6E3B8]",
};

function vitalChips(v: Vitals, t: ReturnType<typeof useI18n>["t"], lang: ReturnType<typeof useI18n>["lang"]) {
  const out: { key: string; text: string; tone: ChipTone }[] = [];
  if (v.bp_sys != null && v.bp_dia != null)
    out.push({ key: "bp", text: `${t("dsp.vital.bp")}: ${v.bp_sys}/${v.bp_dia} mmHg`, tone: v.bp_sys >= 140 || v.bp_dia >= 90 ? "red" : "plain" });
  if (v.pulse != null)
    out.push({ key: "pulse", text: `${t("dsp.vital.pulse")}: ${v.pulse}${t("dsp.vital.perMin")}`, tone: v.pulse > 100 || v.pulse < 50 ? "red" : "plain" });
  if (v.spo2 != null)
    out.push({ key: "spo2", text: `${t("dsp.vital.spo2")}: ${v.spo2}%`, tone: v.spo2 < 90 ? "red" : v.spo2 < 95 ? "amber" : "plain" });
  if (v.temp != null)
    out.push({ key: "temp", text: `${t("dsp.vital.temp")}: ${fmtNum(v.temp, lang)}°C`, tone: v.temp >= 38 ? "red" : "plain" });
  return out;
}

/** Text whose last word stays on the same line as the trailing green check (03 table cells). */
function TextWithCheck({ text, ok }: { text: string; ok: boolean }) {
  const cut = text.lastIndexOf(" ");
  const head = cut > 0 ? text.slice(0, cut + 1) : "";
  const tail = cut > 0 ? text.slice(cut + 1) : text;
  return (
    <span className={ok ? "" : "text-ds-on-red"}>
      {head}
      <span className="whitespace-nowrap">
        {tail}
        {ok && <Check className="ml-[0.15rem] inline h-[0.7rem] w-[0.7rem] align-[-0.1rem] text-ds-green" strokeWidth={3} />}
      </span>
    </span>
  );
}

function ClinRow({ icon: Icon, label, children }: { icon: typeof Info; label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[1rem_4.6rem_1fr] items-center gap-[0.3rem] rounded-ds-panel border border-ds-divider bg-ds-subtle/60 px-[0.35rem] py-[0.25rem]">
      <Icon className="h-[0.9rem] w-[0.9rem] text-ds-teal" strokeWidth={1.8} />
      <span className="text-[0.56rem] font-semibold leading-tight text-ds-ink">{label}</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export type ConfirmHospitalFn = (hospitalId: number, overrideReason?: string) => Promise<boolean>;

export default function HospitalStage({ incident, recs, busy, onConfirm }: {
  incident: IncidentDetail;
  recs: Recommendations["hospital"];
  busy: boolean;
  onConfirm: ConfirmHospitalFn;
}) {
  const { t, lang, ts } = useI18n();
  const candidates = recs.candidates ?? [];
  const [picked, setPicked] = useState<number | null>(null);
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [reason, setReason] = useState("");

  const confirmedId =
    incident.hospital_assignments.find((a) => a.status === "CONFIRMED")?.hospital_id ?? null;
  const declined = new Set(incident.hospital_assignments.filter((a) => a.status === "DECLINED").map((a) => a.hospital_id));
  const selectedId = confirmedId ?? picked ?? recs.recommended_id ?? null;
  const selected = candidates.find((c) => c.id === selectedId) ?? null;
  const locked = recs.locked;
  const latest = incident.vitals[incident.vitals.length - 1] ?? null;
  const assess = recs.preliminary_assessment;
  const assessment = latest?.assessment || (assess.has_vitals || !locked ? assess.assessment : null);
  const required = recs.required_capabilities ?? assess.required_capabilities ?? [];
  const short = (cap: string) => t(`dsp.capShort.${cap}` as TKey);

  const fastest = candidates.find((c) => c.id === recs.fastest_id);
  const special = candidates.find((c) => c.id === recs.most_specialized_id);
  const diff =
    fastest && special
      ? fastest.id === special.id
        ? t("dsp.hosp.diffSame")
        : t("dsp.hosp.oneLine", {
            fast: fastest.name,
            spec: special.name,
            extra: special.capabilities.filter((c) => !fastest.capabilities.includes(c)).map(short).join(", ") || "—",
            min: fmtNum(Math.max(0, special.eta_min - fastest.eta_min), lang),
          })
      : null;

  // (d) decline -> next suggestion; the dispatcher still confirms (R1).
  const lastDecline = confirmedId == null
    ? [...incident.hospital_assignments].filter((a) => a.status === "DECLINED")
        .sort((a, b) => (a.updated_at ?? "").localeCompare(b.updated_at ?? "")).pop() ?? null
    : null;
  const nextRec = candidates.find((c) => c.id === recs.recommended_id) ?? null;
  // (c) stale data that cost a hospital its rank.
  const stale = confirmedId == null
    ? candidates.filter((c) => c.eligible && !c.recommended && c.freshness.level !== "green")
    : [];

  const specialty = (h: HospitalCandidate) => {
    if (h.missing_capabilities.length) return { text: t("dsp.hosp.spec.missing", { caps: h.missing_capabilities.map(short).join(", ") }), ok: false };
    const spec = required.find((c) => SPECIALTY_CAPS.has(c));
    if (!spec) return { text: t("dsp.hosp.spec.general"), ok: true };
    return { text: t(h.id === recs.most_specialized_id ? "dsp.hosp.spec.top" : "dsp.hosp.spec.high", { spec: short(spec) }), ok: true };
  };

  const confirm = async () => {
    if (!selected) return;
    if (selected.id !== recs.recommended_id) {
      setOverrideOpen(true);
      return;
    }
    await onConfirm(selected.id);
  };

  const th = "whitespace-nowrap px-[0.3rem] py-[0.3rem] text-[0.54rem] font-semibold leading-tight text-ds-ink";
  const td = "px-[0.3rem] py-[0.2rem] text-[0.56rem] leading-tight text-ds-body";

  return (
    <>
      <section className="relative grid grid-cols-[37fr_74.7fr] gap-[0.6rem]" data-testid="stage2" data-locked={locked ? "true" : "false"}>
        {/* G1. Clinical card */}
        <article className="rounded-ds-card border border-ds-border bg-white px-[0.6rem] py-[0.45rem] shadow-ds-card">
          <header className="mb-[0.3rem] flex items-center gap-[0.45rem]">
            <span className="flex h-[1.5rem] w-[1.5rem] items-center justify-center rounded-ds-chip bg-ds-teal-pill text-white">
              <UserPlus className="h-[0.85rem] w-[0.85rem]" strokeWidth={2} />
            </span>
            <h3 className="text-[0.81rem] font-bold text-ds-ink">
              {t("dsp.clin.title")} <span className="font-normal text-ds-body">{t("dsp.clin.sub")}</span>
            </h3>
          </header>
          <div className="space-y-[0.25rem]">
            <ClinRow icon={ClipboardList} label={t("dsp.clin.assessment")}>
              {assessment ? (
                <>
                  <div className="text-[0.66rem] font-semibold text-ds-ink" data-testid="assessment">{capitalize(ts(assessment))}</div>
                  <div className="text-[0.56rem] italic text-ds-muted">{t("dsp.clin.final")}</div>
                </>
              ) : (
                <span className="text-[0.62rem] text-ds-muted">{t("dsp.clin.pending")}</span>
              )}
            </ClinRow>
            <ClinRow icon={HeartPulse} label={t("dsp.clin.vitals")}>
              {latest ? (
                <div className="flex flex-wrap gap-[0.2rem]" data-testid="vitals">
                  {vitalChips(latest, t, lang).map((c) => (
                    <span key={c.key} className={`whitespace-nowrap rounded-ds-chip border px-[0.2rem] py-[0.06rem] text-[0.49rem] font-semibold tabular-nums ${CHIP[c.tone]}`}>
                      {c.text}
                    </span>
                  ))}
                </div>
              ) : (
                <span className="text-[0.62rem] text-ds-muted">{t("dsp.clin.pending")}</span>
              )}
            </ClinRow>
            <ClinRow icon={Stethoscope} label={t("dsp.clin.equipment")}>
              <div className="flex flex-wrap gap-[0.2rem]" data-testid="required-equipment">
                {required.map((c) => (
                  <span key={c} className="flex items-center gap-[0.15rem] rounded-full border border-ds-divider bg-white px-[0.25rem] py-[0.06rem] text-[0.49rem] leading-tight text-ds-body">
                    <span className="flex h-[0.7rem] w-[0.7rem] items-center justify-center rounded-full bg-ds-green text-white">
                      <Check className="h-[0.5rem] w-[0.5rem]" strokeWidth={3.5} />
                    </span>
                    {t(`dsp.cap.${c}` as TKey)}
                  </span>
                ))}
              </div>
            </ClinRow>
          </div>
        </article>

        {/* G2. Hospital ranking */}
        <article className="rounded-ds-card border border-ds-border bg-white px-[0.6rem] py-[0.45rem] shadow-ds-card" data-testid="hospital-ranking">
          <header className="mb-[0.35rem] flex items-center gap-[0.45rem]">
            <span className="flex h-[1.5rem] w-[1.5rem] shrink-0 items-center justify-center rounded-ds-chip bg-ds-teal-pill text-white">
              <Hospital className="h-[0.85rem] w-[0.85rem]" strokeWidth={2} />
            </span>
            <h3 className="shrink-0 text-[0.81rem] font-bold text-ds-ink">
              {t("dsp.hosp.title")} <span className="font-normal text-ds-body">{t("dsp.hosp.sub")}</span>
            </h3>
            {diff && (
              <p className="ml-auto flex max-w-[24rem] items-start gap-[0.25rem] text-[0.54rem] font-medium leading-snug text-ds-body" data-testid="labels-diff">
                <Info className="mt-[0.05rem] h-[0.7rem] w-[0.7rem] shrink-0 text-ds-teal" strokeWidth={2} />
                {diff}
              </p>
            )}
          </header>
          <table className="w-full table-fixed border-separate border-spacing-0 text-center" data-testid="hospital-table">
            <colgroup>
              <col className="w-[3.5%]" />
              <col className="w-[29.5%]" />
              <col className="w-[12.5%]" />
              <col className="w-[17.5%]" />
              <col className="w-[7%]" />
              <col className="w-[9%]" />
              <col className="w-[7.5%]" />
              <col className="w-[13.5%]" />
            </colgroup>
            <thead>
              <tr className="bg-ds-subtle">
                <th className={`${th} w-[1.4rem] rounded-l-ds-panel`}>{t("dsp.hosp.col.rank")}</th>
                <th className={`${th} text-left`}>{t("dsp.hosp.col.name")}</th>
                <th className={`${th} text-left`}>{t("dsp.hosp.col.spec")}</th>
                <th className={`${th} text-left`}>{t("dsp.hosp.col.equipment")}</th>
                <th className={th}>{t("dsp.hosp.col.beds")}</th>
                <th className={th}>{t("dsp.hosp.col.acceptance")}</th>
                <th className={th}>{t("dsp.hosp.col.eta")}</th>
                <th className={`${th} rounded-r-ds-panel`}>{t("dsp.hosp.col.status")}</th>
              </tr>
            </thead>
            <tbody>
              {candidates.map((h) => {
                const sel = h.id === selectedId;
                const sp = specialty(h);
                const equipment = h.capabilities.filter((c) => !SPECIALTY_CAPS.has(c));
                const cell = sel
                  ? "bg-ds-green-100 border-y-[1.5px] border-ds-ring first:border-l-[1.5px] last:border-r-[1.5px] first:rounded-l-ds-panel last:rounded-r-ds-panel"
                  : "border-t border-ds-divider";
                const canPick = recs.stage_open && h.eligible && !declined.has(h.id);
                return (
                  <tr
                    key={h.id}
                    data-testid={`hosp-row-${h.rank}`}
                    data-selected={sel ? "true" : "false"}
                    onClick={() => canPick && setPicked(h.id)}
                    className={canPick ? "cursor-pointer" : ""}
                  >
                    <td className={`${td} ${cell} text-[0.7rem] font-bold text-ds-ink`}>{h.rank}</td>
                    <td className={`${td} ${cell} text-left`}>
                      <div className="flex items-center gap-[0.35rem]">
                        <span className="relative shrink-0">
                          <img src="/design/hospital-thumb.png" alt="" className="h-[1.4rem] w-[2.1rem] rounded-[0.25rem] object-cover" />
                          {h.is_demo && (
                            <span className="absolute -bottom-[0.2rem] left-1/2 -translate-x-1/2 rounded-[0.2rem] bg-ds-red px-[0.2rem] text-[0.4rem] font-bold leading-[0.65rem] text-white">
                              {t("dsp.demo")}
                            </span>
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="text-[0.62rem] font-semibold leading-tight text-ds-ink">{h.name}</div>
                          <div className="mt-[0.12rem] flex flex-wrap items-center gap-[0.15rem] whitespace-nowrap">
                            {h.id === recs.fastest_id && (
                              <span className="rounded-full bg-ds-green-confirm px-[0.25rem] text-[0.46rem] font-semibold leading-[0.75rem] text-white" data-testid="label-fastest">
                                {t("dsp.hosp.label.fastest")}
                              </span>
                            )}
                            {h.id === recs.most_specialized_id && (
                              <span className="rounded-full bg-ds-blue-bg px-[0.25rem] text-[0.46rem] font-semibold leading-[0.75rem] text-ds-blue-fg" data-testid="label-specialized">
                                {t("dsp.hosp.label.specialized")}
                              </span>
                            )}
                            <span
                              data-testid={`freshness-${h.id}`}
                              data-level={h.freshness.level}
                              className={`rounded-full px-[0.25rem] text-[0.46rem] font-medium leading-[0.75rem] ${FRESH_CLASS[h.freshness.level]}`}
                            >
                              {t("dsp.hosp.fresh", { n: Math.round(h.freshness.minutes_ago) })}
                            </span>
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className={`${td} ${cell} text-left`}>
                      <TextWithCheck text={sp.text} ok={sp.ok} />
                    </td>
                    <td className={`${td} ${cell} text-left`}>
                      <TextWithCheck text={equipment.map(short).join(", ")} ok={!h.missing_capabilities.length} />
                    </td>
                    <td className={`${td} ${cell} whitespace-nowrap text-[0.68rem] font-bold text-ds-ink`}>{t("dsp.hosp.beds", { n: h.beds_available })}</td>
                    <td className={`${td} ${cell}`}>
                      {/* "Dərhal" / "(≤ 5 dəq)" on two lines as in 03 */}
                      {t(`dsp.hosp.acc.${h.acceptance.status}` as TKey).split(/ (?=\()/).map((part) => (
                        <span key={part} className="block whitespace-nowrap">{part}</span>
                      ))}
                    </td>
                    <td className={`${td} ${cell} whitespace-nowrap text-[0.7rem] font-bold tabular-nums text-ds-ink`}>
                      {fmtNum(h.eta_min, lang)} {t("dsp.min")}
                    </td>
                    <td className={`${td} ${cell}`}>
                      {h.id === confirmedId ? (
                        <span className="inline-flex items-center gap-[0.2rem] whitespace-nowrap rounded-ds-chip bg-ds-green-confirm px-[0.35rem] py-[0.2rem] text-[0.56rem] font-semibold text-white">
                          <Check className="h-[0.7rem] w-[0.7rem]" strokeWidth={3} /> {t("dsp.hosp.status.confirmed")}
                        </span>
                      ) : declined.has(h.id) ? (
                        <span className="rounded-ds-chip bg-ds-red-100 px-[0.35rem] py-[0.2rem] text-[0.56rem] font-semibold text-ds-on-red">{t("dsp.hosp.status.declined")}</span>
                      ) : h.recommended ? (
                        <span className="inline-flex items-center gap-[0.2rem] whitespace-nowrap rounded-ds-chip bg-ds-green-confirm px-[0.35rem] py-[0.2rem] text-[0.56rem] font-semibold text-white shadow-ds-green">
                          <Star className="h-[0.7rem] w-[0.7rem]" fill="currentColor" /> {t("dsp.recommended")}
                        </span>
                      ) : (
                        <span className={`inline-block min-w-[4rem] rounded-ds-chip px-[0.35rem] py-[0.2rem] text-[0.56rem] font-semibold ${h.eligible ? "bg-ds-green-50 text-ds-pill-fg" : "bg-ds-red-100 text-ds-on-red"}`}>
                          {t(h.eligible ? "dsp.hosp.status.ok" : "dsp.hosp.status.no")}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {(lastDecline || stale.length > 0) && (
            <div className="mt-[0.3rem] space-y-[0.2rem]">
              {lastDecline && (
                <p
                  role="status"
                  data-testid="decline-banner"
                  className="flex items-center gap-[0.3rem] rounded-ds-chip border border-ds-red-200 bg-ds-red-100 px-[0.45rem] py-[0.2rem] text-[0.56rem] font-semibold text-ds-on-red transition-opacity"
                >
                  <TriangleExclamationPoint className="h-[0.75rem] w-[0.75rem] shrink-0" strokeWidth={2.2} />
                  {nextRec
                    ? t("dsp.hosp.declineBanner", { name: lastDecline.hospital_name ?? "—", reason: lastDecline.decline_reason ?? "—", next: nextRec.name })
                    : t("dsp.hosp.declineNoNext", { name: lastDecline.hospital_name ?? "—", reason: lastDecline.decline_reason ?? "—" })}
                </p>
              )}
              {stale.map((h) => (
                <p
                  key={h.id}
                  data-testid={`stale-note-${h.id}`}
                  data-level={h.freshness.level}
                  className={`flex items-center gap-[0.3rem] rounded-ds-chip border px-[0.45rem] py-[0.2rem] text-[0.54rem] font-medium ${
                    h.freshness.level === "red" ? "border-ds-red-200 bg-white text-ds-on-red" : "border-[#F1DFB5] bg-white text-ds-amber-fg"
                  }`}
                >
                  <Clock className="h-[0.7rem] w-[0.7rem] shrink-0" strokeWidth={2.2} />
                  {t("dsp.hosp.staleNote", { name: h.name, n: Math.round(h.freshness.minutes_ago) })}
                </p>
              ))}
            </div>
          )}
        </article>

        {locked && (
          <div className="absolute inset-0 z-[5] flex items-center justify-center rounded-ds-card bg-white/70 backdrop-blur-[1px]" data-testid="stage2-locked">
            <span className="flex items-center gap-[0.4rem] rounded-ds-panel border border-ds-border bg-white px-[0.8rem] py-[0.45rem] text-[0.75rem] font-semibold text-ds-body shadow-ds-card">
              <Lock className="h-[0.9rem] w-[0.9rem] text-ds-muted" />
              {incident.status === "CREATED" ? t("dsp.hosp.waitStage1") : t("dsp.hosp.locked")}
            </span>
          </div>
        )}
      </section>

      {/* H. Bottom bar */}
      <section className="grid grid-cols-[1fr_15.6rem] gap-[0.75rem]">
        <p className="flex items-center gap-[0.6rem] rounded-ds-card border border-ds-border bg-white px-[0.8rem] py-[0.45rem] text-[0.66rem] leading-snug text-ds-body shadow-ds-card">
          <Info className="h-[1.3rem] w-[1.3rem] shrink-0 text-ds-ink" strokeWidth={1.7} />
          <span>
            <b className="text-ds-ink">{t("dsp.hosp.notePrefix")}</b> {t("dsp.hosp.note")}
          </span>
        </p>
        <button
          type="button"
          data-testid="confirm-hospital"
          disabled={busy || !recs.stage_open || !selected || confirmedId != null}
          onClick={confirm}
          className="flex items-center justify-center gap-[0.6rem] rounded-ds-card bg-ds-green-confirm text-[1.06rem] font-semibold text-white shadow-ds-green transition enabled:hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-55"
        >
          <Check className="h-[1.4rem] w-[1.4rem]" strokeWidth={3} />
          {confirmedId != null ? t("dsp.hosp.confirmed") : t("dsp.hosp.confirm")}
        </button>
      </section>

      {overrideOpen && selected && (
        <Modal title={t("dsp.override.hospTitle")} onClose={() => setOverrideOpen(false)} testId="hospital-override-modal">
          <p className="font-semibold text-ds-ink">
            {selected.name} — {fmtNum(selected.eta_min, lang)} {t("dsp.min")}
          </p>
          <label className="mt-[0.5rem] block font-semibold text-ds-ink">
            {t("dsp.override.reason")}
            <textarea
              data-testid="hospital-override-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={300}
              rows={2}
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
              data-testid="hospital-override-submit"
              disabled={busy || reason.trim().length < 2}
              onClick={async () => {
                if (await onConfirm(selected.id, reason.trim())) {
                  setOverrideOpen(false);
                  setReason("");
                }
              }}
              className="rounded-ds-panel bg-ds-green-confirm px-[0.8rem] py-[0.35rem] font-semibold text-white shadow-ds-green disabled:opacity-50"
            >
              {t("dsp.override.submit")}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
