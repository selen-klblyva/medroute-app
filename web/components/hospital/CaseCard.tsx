"use client";

import {
  Ambulance, Check, ChevronDown, ChevronRight, Circle, CircleCheck, ClipboardCheck, HeartPulse, MapPin,
  Stethoscope, Timer, User, X,
} from "lucide-react";
import { useState } from "react";
import Modal from "@/components/dispatcher/Modal";
import { capitalize, fmtClock } from "@/lib/dispatcher";
import { useI18n } from "@/lib/i18n";
import type { TKey } from "@/lib/i18n/az";
import {
  CHECKLIST_ITEMS, CHIP_TONE, fmtCountdown, vitalChips, type ChecklistItem, type PortalCase,
} from "@/lib/portal";
import { useCountdown } from "@/lib/useCountdown";

const DECLINE_REASONS: TKey[] = ["hp.reason.beds", "hp.reason.team", "hp.reason.equipment"];

/**
 * Case card: 04 "Qəbul sorğuları" card (icon, MR code, urgency pill, complaint, ETA, chevron,
 * Qəbul et / İmtina et) + 01 body (details left, "Hazırlıq statusu" checklist right).
 * R5: renders no patient name / phone (the API never sends them to hospitals).
 */
export default function CaseCard({
  c, busy, onAccept, onDecline, onCheck, onHandOver,
}: {
  c: PortalCase;
  busy: boolean;
  onAccept: () => void;
  onDecline: (reason: string) => void;
  onCheck: (item: ChecklistItem, done: boolean) => void;
  onHandOver: () => void;
}) {
  const { t, tx, lang, ts } = useI18n();
  const [open, setOpen] = useState(true);
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState("");
  const p = c.portal;
  const declined = p.state === "declined";
  const accepted = p.state === "accepted";
  const eta = c.eta_to_hospital;
  const countdown = useCountdown(eta?.minutes ?? null, !!eta?.live);
  const vitals = c.vitals.at(-1);
  const symptoms = c.symptoms.map((s) => tx("sym", s)).join(", ");
  const assessment = c.preliminary_assessment;
  const confirmed = ["HOSPITAL_CONFIRMED", "TRANSPORTING", "ARRIVED"].includes(c.status);

  const etaText = !eta
    ? null
    : eta.arrived
      ? t("hp.etaArrived")
      : eta.live && countdown != null
        ? `ETA: ${fmtCountdown(countdown)}`
        : `${t("hp.eta", { n: Math.round(eta.minutes) })} · ${t("hp.etaNotStarted")}`;

  return (
    <article
      data-testid={`case-${c.code}`}
      className={`rounded-ds-card border bg-white shadow-ds-card ${declined ? "border-ds-border opacity-80" : "border-ds-border"}`}
    >
      {/* 04 header row */}
      <div className="flex items-start gap-[0.75rem] p-[0.75rem]">
        <span className="flex h-[3rem] w-[3rem] shrink-0 items-center justify-center rounded-full bg-ds-red-icon text-ds-red">
          <Ambulance className="h-[1.3rem] w-[1.3rem]" strokeWidth={1.9} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-[0.6rem] gap-y-[0.2rem]">
            <h3 className="text-[1.06rem] font-bold tabular-nums text-ds-ink">{c.code}</h3>
            <span className="rounded-full bg-ds-red-200/70 px-[0.55rem] py-[0.12rem] text-[0.7rem] font-semibold text-ds-on-red">
              {tx("hp.priority", c.priority)}
            </span>
            {!declined && (
              <span
                className={`rounded-full px-[0.55rem] py-[0.12rem] text-[0.6rem] font-semibold ${
                  confirmed ? "bg-ds-pill-bg text-ds-pill-fg" : "bg-ds-blue-bg text-ds-blue-fg"
                }`}
              >
                {confirmed ? t("hp.dispatcherConfirmed") : t("hp.awaitingDispatcher")}
              </span>
            )}
          </div>
          <p className="mt-[0.3rem] flex items-center gap-[0.3rem] text-[0.8rem] text-ds-body">
            <MapPin className="h-[0.8rem] w-[0.8rem] shrink-0 text-ds-red" strokeWidth={2.2} />
            <span className="min-w-0">
              {capitalize(symptoms)}
              {assessment && <span className="text-ds-muted"> ({ts(assessment.assessment)})</span>}
            </span>
          </p>
          {etaText && (
            <p className="mt-[0.15rem] flex items-center gap-[0.3rem] text-[0.8rem] font-medium tabular-nums text-ds-body" data-testid="case-eta">
              <Timer className="h-[0.8rem] w-[0.8rem] shrink-0 text-ds-navy" strokeWidth={2.2} />
              {etaText}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="self-center rounded-full p-[0.25rem] text-ds-ink hover:bg-ds-subtle"
        >
          {open ? <ChevronDown className="h-[1.1rem] w-[1.1rem]" /> : <ChevronRight className="h-[1.1rem] w-[1.1rem]" />}
        </button>
      </div>

      {/* 04 action row */}
      <div className="flex flex-wrap items-center gap-[0.6rem] px-[0.75rem] pb-[0.75rem] pl-[4.5rem]">
        {declined ? (
          <span className="inline-flex items-center gap-[0.35rem] rounded-full bg-ds-red-50 px-[0.7rem] py-[0.3rem] text-[0.68rem] font-semibold text-ds-on-red" data-testid="declined-chip">
            <X className="h-[0.8rem] w-[0.8rem]" strokeWidth={2.6} />
            {t("hp.declined")}: {p.decline_reason}
          </span>
        ) : accepted ? (
          <span className="inline-flex items-center gap-[0.35rem] rounded-ds-panel bg-ds-pill-bg px-[0.9rem] py-[0.42rem] text-[0.72rem] font-semibold text-ds-pill-fg" data-testid="accepted-chip">
            <Check className="h-[0.9rem] w-[0.9rem]" strokeWidth={2.6} /> {t("hp.accepted")}
          </span>
        ) : (
          <button
            type="button"
            data-testid="accept"
            disabled={busy}
            onClick={onAccept}
            className="inline-flex min-w-[9.5rem] items-center justify-center gap-[0.4rem] rounded-ds-card bg-ds-green-accept px-[1.1rem] py-[0.55rem] text-[0.85rem] font-semibold text-white shadow-ds-green disabled:opacity-60"
          >
            <Check className="h-[0.95rem] w-[0.95rem]" strokeWidth={2.6} /> {t("hp.accept")}
          </button>
        )}
        {p.can_decline && (
          <button
            type="button"
            data-testid="decline"
            disabled={busy}
            onClick={() => setDeclining(true)}
            className="inline-flex min-w-[9.5rem] items-center justify-center gap-[0.4rem] rounded-ds-card border border-ds-red/50 bg-white px-[1.1rem] py-[0.52rem] text-[0.85rem] font-semibold text-ds-red disabled:opacity-60"
          >
            <X className="h-[0.95rem] w-[0.95rem]" strokeWidth={2.6} /> {t("hp.decline")}
          </button>
        )}
      </div>

      {/* 01 body: details left, preparation status right */}
      {open && !declined && (
        <div className="grid gap-[0.6rem] border-t border-ds-divider p-[0.75rem] lg:grid-cols-[1.25fr_1fr]">
          <div className="space-y-[0.1rem] rounded-ds-panel bg-ds-subtle p-[0.35rem]" data-testid="case-details">
            <Row icon={User} label={t("hp.patient")}>
              {c.patient_sex ? tx("pt.sex", c.patient_sex) : "—"}
              {c.patient_age != null && `, ${t("pt.age", { n: c.patient_age })}`}
            </Row>
            <Row icon={HeartPulse} label={t("hp.symptoms")}>{capitalize(symptoms)}</Row>
            <Row icon={Stethoscope} label={t("hp.vitals")}>
              {vitals ? (
                <span className="flex flex-wrap gap-[0.3rem]">
                  {vitalChips(vitals, t, lang).map((v) => (
                    <span key={v.key} className={`rounded-ds-chip border px-[0.4rem] py-[0.1rem] text-[0.64rem] font-medium tabular-nums ${CHIP_TONE[v.tone]}`}>
                      {v.text}
                    </span>
                  ))}
                </span>
              ) : (
                <span className="text-ds-muted">{t("hp.noVitals")}</span>
              )}
            </Row>
            <Row icon={ClipboardCheck} label={t("hp.assessment")}>
              {assessment ? (
                <>
                  <span className="font-semibold text-ds-ink">{capitalize(ts(assessment.assessment))}</span>
                  <span className="text-ds-muted"> · {t("hp.assessmentNote")}</span>
                </>
              ) : (
                "—"
              )}
            </Row>
            <Row icon={Ambulance} label={t("col.ambulance")}>
              {c.ambulance ? t("hp.ambulance", { code: c.ambulance.code }) : "—"}
            </Row>
          </div>

          <div className="rounded-ds-panel border border-ds-border bg-white p-[0.7rem]" data-testid="prep-status">
            <div className="mb-[0.45rem] flex items-center justify-between gap-[0.5rem]">
              <h4 className="text-[0.81rem] font-bold text-ds-ink">{t("hp.prep")}</h4>
              <span className="rounded-full bg-ds-pill-bg px-[0.55rem] py-[0.15rem] text-[0.6rem] font-semibold text-ds-pill-fg">{t("hp.prepPill")}</span>
            </div>
            {!accepted && <p className="mb-[0.35rem] text-[0.62rem] text-ds-muted">{t("hp.prepLocked")}</p>}
            <ul className="space-y-[0.3rem]">
              {CHECKLIST_ITEMS.map((item) => {
                const entry = p.checklist[item];
                const done = !!entry?.done;
                return (
                  <li key={item}>
                    <button
                      type="button"
                      data-testid={`check-${item}`}
                      disabled={!accepted || busy}
                      onClick={() => onCheck(item, !done)}
                      aria-pressed={done}
                      className="flex w-full items-center gap-[0.5rem] rounded-ds-chip px-[0.2rem] py-[0.15rem] text-left text-[0.7rem] text-ds-body hover:bg-ds-subtle disabled:cursor-not-allowed disabled:hover:bg-transparent"
                    >
                      {done ? (
                        <CircleCheck className="h-[1.05rem] w-[1.05rem] shrink-0 fill-ds-green text-white" strokeWidth={2.5} />
                      ) : (
                        <Circle className="h-[1.05rem] w-[1.05rem] shrink-0 text-ds-faint" strokeWidth={1.8} />
                      )}
                      <span className={`flex-1 ${accepted ? "" : "text-ds-muted"}`}>{t(`hp.check.${item}` as TKey)}</span>
                      {done && entry?.at && <span className="text-[0.58rem] tabular-nums text-ds-muted">{fmtClock(entry.at, lang)}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
            <button
              type="button"
              data-testid="handover"
              disabled={!p.can_hand_over || busy}
              onClick={onHandOver}
              title={p.can_hand_over ? undefined : t("hp.handoverHint")}
              className="mt-[0.6rem] flex w-full items-center justify-center gap-[0.4rem] rounded-ds-panel bg-ds-green-confirm px-[0.8rem] py-[0.5rem] text-[0.75rem] font-semibold text-white shadow-ds-green disabled:bg-none disabled:bg-ds-divider disabled:text-ds-faint disabled:shadow-none"
            >
              <CircleCheck className="h-[0.95rem] w-[0.95rem]" /> {t("hp.handover")}
            </button>
            {!p.can_hand_over && <p className="mt-[0.25rem] text-center text-[0.58rem] text-ds-muted">{t("hp.handoverHint")}</p>}
          </div>
        </div>
      )}

      {declining && (
        <Modal title={t("hp.declineTitle")} onClose={() => setDeclining(false)} testId="decline-modal">
          <p className="mb-[0.5rem] text-ds-muted">{t("hp.declineHint")}</p>
          <div className="mb-[0.5rem] flex flex-wrap gap-[0.3rem]">
            {DECLINE_REASONS.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setReason(t(k))}
                className={`rounded-full border px-[0.55rem] py-[0.15rem] text-[0.64rem] ${
                  reason === t(k) ? "border-ds-red bg-ds-red-50 text-ds-on-red" : "border-ds-border text-ds-body"
                }`}
              >
                {t(k)}
              </button>
            ))}
          </div>
          <textarea
            data-testid="decline-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t("hp.declinePlaceholder")}
            rows={3}
            className="w-full rounded-ds-panel border border-ds-border bg-ds-subtle p-[0.5rem] text-[0.72rem] outline-none focus:border-ds-red"
          />
          <div className="mt-[0.6rem] flex justify-end gap-[0.5rem]">
            <button type="button" onClick={() => setDeclining(false)} className="rounded-ds-panel border border-ds-border px-[0.8rem] py-[0.35rem]">
              {t("pt.cancel")}
            </button>
            <button
              type="button"
              data-testid="decline-send"
              disabled={reason.trim().length < 2 || busy}
              onClick={() => {
                onDecline(reason.trim());
                setDeclining(false);
              }}
              className="rounded-ds-panel bg-ds-red-btn px-[0.9rem] py-[0.35rem] font-semibold text-white shadow-ds-red disabled:opacity-50"
            >
              {t("hp.declineSend")}
            </button>
          </div>
        </Modal>
      )}
    </article>
  );
}

function Row({ icon: Icon, label, children }: { icon: typeof User; label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-[0.6rem] rounded-ds-chip bg-white/70 px-[0.55rem] py-[0.4rem]">
      <Icon className="h-[1.05rem] w-[1.05rem] shrink-0 text-ds-navy" strokeWidth={1.9} />
      <div className="min-w-0 flex-1 text-[0.7rem] leading-snug">
        <div className="text-[0.6rem] font-medium text-ds-muted">{label}</div>
        <div className="text-ds-body">{children}</div>
      </div>
    </div>
  );
}
