"use client";

import { Check, CircleCheck, ClipboardList, HeartPulse, Hospital, ListChecks, Scale, TriangleExclamationPoint } from "lucide-react";
import { capitalize, fmtNum, type Decision, type IncidentDetail, type IncidentEvent, type Vitals } from "@/lib/dispatcher";
import { useI18n } from "@/lib/i18n";
import type { TKey } from "@/lib/i18n/az";
import { card, CardHeader, DemoBadge, EmptyState, fmtTimeSec, RolePill } from "./ui";

const LIVE_END = new Set(["HANDED_OVER", "CLOSED", "CANCELLED"]);

/** One-line payload summary (codes, names, reasons) for a timeline row. */
function payloadSummary(e: IncidentEvent, t: ReturnType<typeof useI18n>["t"], lang: ReturnType<typeof useI18n>["lang"]): string[] {
  const p = (e.payload ?? {}) as Record<string, unknown>;
  const out: string[] = [];
  if (typeof p.from_code === "string" && typeof p.to_code === "string") out.push(`${p.from_code} → ${p.to_code}`);
  else if (typeof p.ambulance_code === "string" && e.type !== "REROUTE_SUGGESTED") out.push(p.ambulance_code);
  if (typeof p.hospital_name === "string") out.push(p.hospital_name);
  if (p.quick) out.push(t("dsp.amb.quick"));
  if (e.type === "REROUTE_SUGGESTED" && typeof p.eta_new_min === "number" && typeof p.eta_before_min === "number")
    out.push(`${p.ambulance_code ?? ""} ETA ${fmtNum(p.eta_before_min, lang)} → ${fmtNum(p.eta_new_min, lang)} ${t("dsp.min")}`.trim());
  if (typeof p.override_reason === "string") out.push(`${t("inc.dec.reason")}: ${p.override_reason}`);
  if (typeof p.reason === "string" && p.reason !== "reroute") out.push(`${t("inc.dec.reason")}: ${p.reason}`);
  return out;
}

/** Full timeline (docs/design/04 vertical timeline): green check = done, red ring = current. */
export function Timeline({ incident }: { incident: IncidentDetail }) {
  const { t, tx, lang, ts } = useI18n();
  const events = incident.timeline;
  const live = !incident.is_seeded && !LIVE_END.has(incident.status);
  return (
    <article className={card} data-testid="incident-timeline">
      <CardHeader
        icon={ListChecks}
        title={t("inc.timeline.title")}
        sub={t("inc.timeline.sub")}
        right={<span className="text-[0.56rem] font-medium text-ds-muted">{t("inc.timeline.count", { n: events.length })}</span>}
      />
      {events.length === 0 ? (
        <EmptyState icon={ListChecks} text={t("inc.timeline.empty")} />
      ) : (
        <ol className="relative">
          {events.map((e, i) => {
            const current = live && i === events.length - 1;
            const isStatus = e.type === "STATUS_CHANGE";
            const title = isStatus && e.status ? tx("status", e.status) : tx("evt", e.type);
            const role = e.actor_role || "system";
            const summary = payloadSummary(e, t, lang);
            const demo = Boolean((e.payload as Record<string, unknown> | null)?.demo);
            const alert = e.type === "REROUTE_SUGGESTED" || e.type === "HOSPITAL_DECLINED" || e.status === "CANCELLED";
            return (
              <li key={e.id} className="relative flex gap-[0.55rem] pb-[0.55rem] last:pb-0" data-testid="timeline-row">
                {i < events.length - 1 && <span aria-hidden className="absolute left-[0.6rem] top-[1.3rem] h-[calc(100%-1.1rem)] w-[2px] bg-ds-pill-bg" />}
                <span
                  className={`relative z-[1] mt-[0.1rem] flex h-[1.2rem] w-[1.2rem] shrink-0 items-center justify-center rounded-full ${
                    current ? "border-[2.5px] border-ds-red bg-white" : alert ? "bg-ds-medium text-white" : "bg-ds-green text-white"
                  }`}
                >
                  {!current && (alert ? <TriangleExclamationPoint className="h-[0.65rem] w-[0.65rem]" strokeWidth={2.6} /> : <Check className="h-[0.7rem] w-[0.7rem]" strokeWidth={3.2} />)}
                </span>
                <div className={`min-w-0 flex-1 rounded-ds-panel px-[0.45rem] py-[0.25rem] ${current ? "bg-ds-red-50" : "bg-ds-subtle"}`}>
                  <div className="flex items-center gap-[0.4rem]">
                    <span className="text-[0.66rem] font-semibold text-ds-ink">{title}</span>
                    {demo && <span className="rounded-full bg-ds-amber-bg px-[0.3rem] text-[0.46rem] font-semibold text-ds-amber-fg">{t("inc.demoFlag")}</span>}
                    <span className="ml-auto whitespace-nowrap text-[0.6rem] font-semibold tabular-nums text-ds-body" data-testid="timeline-time">
                      {fmtTimeSec(e.timestamp, lang)}
                    </span>
                  </div>
                  <div className="mt-[0.1rem] flex flex-wrap items-center gap-[0.3rem] text-[0.56rem] text-ds-muted">
                    <RolePill role={role} label={tx("role", role)} />
                    <span className="font-medium text-ds-body" data-testid="timeline-actor">
                      {e.actor_name ?? (role === "system" && (e.status === "HOSPITAL_PROPOSED" || e.type === "REROUTE_SUGGESTED") ? t("inc.actor.system") : "—")}
                    </span>
                    {summary.length > 0 && <span className="min-w-0 truncate">· {summary.join(" · ")}</span>}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </article>
  );
}

function DecisionCard({ d }: { d: Decision }) {
  const { t, lang, ts } = useI18n();
  const reroute = (d.scores ?? []).some((s) => s.reroute);
  const followed = d.followed ?? d.recommended_id === d.chosen_id;
  const ranking = [...(d.scores ?? [])].filter((s) => !s.reroute).sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99)).slice(0, 3);
  return (
    <div className="rounded-ds-panel border border-ds-divider bg-ds-subtle p-[0.5rem]" data-testid={`decision-${d.kind}`}>
      <div className="mb-[0.35rem] flex items-center gap-[0.35rem]">
        <span className="rounded-ds-chip bg-ds-navy px-[0.35rem] py-[0.05rem] text-[0.54rem] font-semibold text-white">{t(`inc.dec.${d.kind}` as TKey)}</span>
        {reroute ? (
          <span className="rounded-full bg-ds-amber-bg px-[0.35rem] text-[0.52rem] font-semibold text-ds-amber-fg">{t("inc.dec.reroute")}</span>
        ) : followed ? (
          <span className="flex items-center gap-[0.15rem] rounded-full bg-ds-pill-bg px-[0.35rem] text-[0.52rem] font-semibold text-ds-pill-fg" data-testid="decision-followed">
            <CircleCheck className="h-[0.6rem] w-[0.6rem]" strokeWidth={2.4} /> {t("inc.dec.followed")}
          </span>
        ) : (
          <span className="rounded-full bg-ds-red-100 px-[0.35rem] text-[0.52rem] font-semibold text-ds-on-red" data-testid="decision-override">{t("inc.dec.override")}</span>
        )}
        <span className="ml-auto text-[0.56rem] tabular-nums text-ds-muted">{fmtTimeSec(d.created_at, lang)}</span>
      </div>
      <div className="grid grid-cols-2 gap-[0.35rem]">
        <div className="rounded-ds-chip border border-ds-divider bg-white px-[0.4rem] py-[0.25rem]">
          <div className="text-[0.5rem] font-medium text-ds-muted">{t("inc.dec.recommended")}</div>
          <div className="text-[0.7rem] font-bold text-ds-ink" data-testid="decision-recommended">{d.recommended_label ?? "—"}</div>
        </div>
        <div className={`rounded-ds-chip border px-[0.4rem] py-[0.25rem] ${followed ? "border-ds-ring bg-ds-green-100" : "border-ds-red-200 bg-ds-red-50"}`}>
          <div className="text-[0.5rem] font-medium text-ds-muted">{t("inc.dec.chosen")}</div>
          <div className="text-[0.7rem] font-bold text-ds-ink" data-testid="decision-chosen">{d.chosen_label ?? "—"}</div>
        </div>
      </div>
      {d.override_reason && (
        <p className="mt-[0.3rem] text-[0.58rem] text-ds-on-red"><b>{t("inc.dec.reason")}:</b> {ts(d.override_reason)}</p>
      )}
      {d.chosen_reasons && d.chosen_reasons.length > 0 && (
        <div className="mt-[0.3rem]">
          <div className="text-[0.54rem] font-semibold text-ds-ink">{t("inc.dec.why")}</div>
          <ul className="mt-[0.1rem] space-y-[0.05rem]">
            {d.chosen_reasons.slice(0, 4).map((r) => (
              <li key={r} className="flex items-start gap-[0.2rem] text-[0.54rem] leading-snug text-ds-body">
                <Check className="mt-[0.08rem] h-[0.55rem] w-[0.55rem] shrink-0 text-ds-green" strokeWidth={3} /> {ts(r)}
              </li>
            ))}
          </ul>
        </div>
      )}
      {ranking.length > 1 && (
        <div className="mt-[0.3rem]">
          <div className="text-[0.54rem] font-semibold text-ds-ink">{t("inc.dec.ranking")}</div>
          <table className="mt-[0.1rem] w-full text-[0.54rem] tabular-nums text-ds-body">
            <tbody>
              {ranking.map((s) => (
                <tr key={s.id} className={s.id === d.chosen_id ? "font-semibold text-ds-ink" : ""}>
                  <td className="w-[1rem] py-[0.05rem]">{s.rank ?? "—"}</td>
                  <td className="py-[0.05rem]">{s.code ?? s.name}</td>
                  <td className="py-[0.05rem] text-right">{s.eta_min != null ? `${fmtNum(s.eta_min, lang)} ${t("dsp.min")}` : "—"}</td>
                  <td className="w-[2.6rem] py-[0.05rem] text-right">{s.suitability_pct}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {d.actor_name && (
        <p className="mt-[0.25rem] text-[0.52rem] text-ds-muted">{t("inc.dec.by")}: <span className="font-medium text-ds-body">{d.actor_name}</span></p>
      )}
    </div>
  );
}

export function Decisions({ incident }: { incident: IncidentDetail }) {
  const { t } = useI18n();
  const list = incident.dispatch_decisions ?? [];
  return (
    <article className={card} data-testid="incident-decisions">
      <CardHeader icon={Scale} title={t("inc.dec.title")} sub={t("inc.dec.sub")} />
      {list.length === 0 ? (
        <EmptyState icon={Scale} text={t("inc.dec.none")} />
      ) : (
        <div className="space-y-[0.4rem]">{list.map((d) => <DecisionCard key={d.id} d={d} />)}</div>
      )}
    </article>
  );
}

function vitalTone(v: Vitals) {
  return {
    bp: v.bp_sys != null && (v.bp_sys >= 140 || (v.bp_dia ?? 0) >= 90),
    pulse: v.pulse != null && (v.pulse > 100 || v.pulse < 50),
    spo2: v.spo2 != null && v.spo2 < 95,
    temp: v.temp != null && v.temp >= 38,
  };
}

export function VitalsTable({ incident }: { incident: IncidentDetail }) {
  const { t, lang, ts } = useI18n();
  const th = "px-[0.35rem] py-[0.3rem] text-left text-[0.54rem] font-semibold text-ds-ink";
  const td = "border-t border-ds-divider px-[0.35rem] py-[0.3rem] text-[0.6rem] tabular-nums text-ds-body";
  return (
    <article className={card} data-testid="incident-vitals">
      <CardHeader icon={HeartPulse} title={t("inc.vitals.title")} />
      {incident.vitals.length === 0 ? (
        <EmptyState icon={HeartPulse} text={t("inc.vitals.empty")} />
      ) : (
        <table className="w-full border-separate border-spacing-0">
          <thead>
            <tr className="bg-ds-subtle">
              <th className={`${th} rounded-l-ds-panel`}>{t("inc.vitals.time")}</th>
              <th className={th}>{t("inc.vitals.bp")}</th>
              <th className={th}>{t("inc.vitals.pulse")}</th>
              <th className={th}>{t("inc.vitals.spo2")}</th>
              <th className={th}>{t("inc.vitals.temp")}</th>
              <th className={`${th} rounded-r-ds-panel`}>{t("inc.vitals.assessment")}</th>
            </tr>
          </thead>
          <tbody>
            {incident.vitals.map((v) => {
              const tone = vitalTone(v);
              const hi = (b: boolean) => (b ? "font-semibold text-ds-red" : "");
              return (
                <tr key={v.id} data-testid="vitals-row">
                  <td className={td}>{fmtTimeSec(v.recorded_at, lang)}</td>
                  <td className={`${td} ${hi(tone.bp)}`}>{v.bp_sys ?? "—"}/{v.bp_dia ?? "—"}</td>
                  <td className={`${td} ${hi(tone.pulse)}`}>{v.pulse ?? "—"}{v.pulse != null && t("dsp.vital.perMin")}</td>
                  <td className={`${td} ${tone.spo2 ? "font-semibold text-ds-amber-fg" : ""}`}>{v.spo2 != null ? `${v.spo2}%` : "—"}</td>
                  <td className={`${td} ${hi(tone.temp)}`}>{v.temp != null ? `${fmtNum(v.temp, lang)}°C` : "—"}</td>
                  <td className={td}>{v.assessment ? capitalize(ts(v.assessment)) : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </article>
  );
}

const ASG_PILL: Record<string, string> = {
  PROPOSED: "bg-ds-blue-bg text-ds-blue-fg",
  ACCEPTED: "bg-ds-green-50 text-ds-pill-fg",
  CONFIRMED: "bg-ds-green-confirm text-white",
  DECLINED: "bg-ds-red-100 text-ds-on-red",
};

export function HospitalAssignment({ incident }: { incident: IncidentDetail }) {
  const { t, tx, lang, ts } = useI18n();
  const decision = [...(incident.dispatch_decisions ?? [])].reverse().find((d) => d.kind === "HOSPITAL");
  const assessment = incident.vitals[incident.vitals.length - 1]?.assessment || incident.preliminary_assessment?.assessment;
  const required = incident.preliminary_assessment?.required_capabilities ?? [];
  const rows = [...incident.hospital_assignments].sort((a, b) => (a.created_at ?? "").localeCompare(b.created_at ?? ""));
  return (
    <article className={card} data-testid="incident-hospital">
      <CardHeader icon={Hospital} title={t("inc.hosp.title")} />
      {!incident.hospital && rows.length === 0 ? (
        <EmptyState icon={Hospital} text={t("inc.hosp.none")} />
      ) : (
        <div className="space-y-[0.4rem]">
          {incident.hospital && (
            <div className="flex items-center gap-[0.4rem] rounded-ds-panel border border-ds-ring bg-ds-green-100 px-[0.5rem] py-[0.35rem]">
              <Hospital className="h-[1rem] w-[1rem] shrink-0 text-ds-teal" strokeWidth={1.9} />
              <span className="text-[0.72rem] font-bold text-ds-ink" data-testid="incident-hospital-name">{incident.hospital.name}</span>
              {incident.hospital.is_demo && <DemoBadge />}
              {decision && (
                <span className="ml-auto text-[0.56rem] text-ds-body">
                  {t("inc.dec.recommended")}: <b>{decision.recommended_label ?? "—"}</b>
                </span>
              )}
            </div>
          )}
          {assessment && (
            <p className="flex items-start gap-[0.3rem] text-[0.6rem] text-ds-body">
              <ClipboardList className="mt-[0.05rem] h-[0.75rem] w-[0.75rem] shrink-0 text-ds-ink" strokeWidth={1.8} />
              <span><b className="text-ds-ink">{t("inc.hosp.assessment")}:</b> {capitalize(ts(assessment))}</span>
            </p>
          )}
          {required.length > 0 && (
            <div className="flex flex-wrap gap-[0.2rem]">
              {required.map((c) => (
                <span key={c} className="flex items-center gap-[0.15rem] rounded-full border border-ds-divider bg-white px-[0.3rem] py-[0.05rem] text-[0.52rem] text-ds-body">
                  <Check className="h-[0.55rem] w-[0.55rem] text-ds-green" strokeWidth={3} /> {t(`dsp.cap.${c}` as TKey)}
                </span>
              ))}
            </div>
          )}
          {decision?.chosen_reasons && decision.chosen_reasons.length > 0 && (
            <ul className="space-y-[0.05rem]">
              {decision.chosen_reasons.slice(0, 4).map((r) => (
                <li key={r} className="flex items-start gap-[0.2rem] text-[0.56rem] leading-snug text-ds-body">
                  <Check className="mt-[0.08rem] h-[0.55rem] w-[0.55rem] shrink-0 text-ds-green" strokeWidth={3} /> {ts(r)}
                </li>
              ))}
            </ul>
          )}
          {rows.length > 0 && (
            <div>
              <div className="mb-[0.15rem] text-[0.56rem] font-semibold text-ds-ink">{t("inc.hosp.history")}</div>
              <ul className="divide-y divide-ds-divider rounded-ds-panel border border-ds-divider">
                {rows.map((a) => (
                  <li key={a.id} className="flex items-center gap-[0.4rem] px-[0.45rem] py-[0.25rem] text-[0.58rem]" data-testid={`assignment-${a.status}`}>
                    <span className="min-w-0 flex-1 truncate font-medium text-ds-ink">{a.hospital_name ?? `#${a.hospital_id}`}</span>
                    {a.decline_reason && <span className="truncate text-ds-on-red">{a.decline_reason}</span>}
                    <span className={`whitespace-nowrap rounded-full px-[0.35rem] text-[0.5rem] font-semibold ${ASG_PILL[a.status] ?? "bg-ds-subtle text-ds-body"}`}>
                      {tx("asg", a.status)}
                    </span>
                    <span className="whitespace-nowrap tabular-nums text-ds-muted">{fmtTimeSec(a.updated_at ?? a.created_at, lang)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </article>
  );
}
