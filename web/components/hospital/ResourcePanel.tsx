"use client";

import {
  Activity, BedDouble, BriefcaseMedical, Check, Heart, HeartPulse, Minus, MonitorDot, Plus, Save, Scan, Wind,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { fmtClock } from "@/lib/dispatcher";
import { useI18n } from "@/lib/i18n";
import type { TKey } from "@/lib/i18n/az";
import {
  CAPABILITIES, FRESH_TONE, HOSPITAL_STATUSES, type Capability, type HospitalInfo, type HospitalStatus,
} from "@/lib/portal";

export type CapacityDraft = { beds_available: number; resus_beds: number; status: HospitalStatus; capabilities: Capability[] };

const CAP_ICON: Record<Capability, LucideIcon> = {
  oxygen: Wind, monitoring: MonitorDot, ECG: Activity, resuscitation: HeartPulse, cardiology: Heart, angiography: Scan,
};
const STATUS_TONE: Record<HospitalStatus, string> = {
  OPEN: "bg-ds-green text-white",
  LIMITED: "bg-ds-medium text-white",
  CLOSED: "bg-ds-heavy text-white",
};

const fromHospital = (h: HospitalInfo): CapacityDraft => ({
  beds_available: h.beds_available, resus_beds: h.resus_beds, status: h.status, capabilities: [...h.capabilities],
});

/** 04 "Resursların mövcudluğu (real vaxt)" tile grid, editable (capacity editor, SPEC 8.4). */
export default function ResourcePanel({
  hospital, busy, onSave,
}: {
  hospital: HospitalInfo;
  busy: boolean;
  onSave: (d: CapacityDraft) => Promise<boolean>;
}) {
  const { t, lang } = useI18n();
  const [draft, setDraft] = useState<CapacityDraft>(() => fromHospital(hospital));
  const [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useState(false);

  // Follow server data while the user is not editing.
  useEffect(() => {
    if (!dirty) setDraft(fromHospital(hospital));
  }, [hospital, dirty]);

  const edit = (patch: Partial<CapacityDraft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setDirty(true);
    setSaved(false);
  };
  const toggleCap = (c: Capability) =>
    edit({ capabilities: draft.capabilities.includes(c) ? draft.capabilities.filter((x) => x !== c) : [...draft.capabilities, c] });

  const save = async () => {
    if (await onSave(draft)) {
      setDirty(false);
      setSaved(true);
    }
  };

  return (
    <section id="resources" className="scroll-mt-[5rem] rounded-ds-card border border-ds-border bg-white p-[0.75rem] shadow-ds-card" data-testid="resources">
      <div className="mb-[0.6rem] flex flex-wrap items-center gap-x-[0.75rem] gap-y-[0.35rem]">
        <h2 className="text-[1.1rem] font-bold text-ds-ink">{t("hp.resources")}</h2>
        <span className={`text-[0.64rem] font-medium tabular-nums ${FRESH_TONE[hospital.freshness.level]}`} data-testid="resources-updated">
          {t("pt.lastUpdated", { t: fmtClock(hospital.freshness.updated_at, lang) })}
        </span>
        <div className="ml-auto flex items-center gap-[0.5rem]">
          {dirty && <span className="text-[0.62rem] text-ds-amber-fg">{t("hp.unsaved")}</span>}
          {saved && !dirty && (
            <span className="inline-flex items-center gap-[0.2rem] text-[0.62rem] font-medium text-ds-pill-fg">
              <Check className="h-[0.75rem] w-[0.75rem]" strokeWidth={2.6} /> {t("hp.saved")}
            </span>
          )}
          <button
            type="button"
            data-testid="save-capacity"
            disabled={busy}
            onClick={save}
            className="inline-flex items-center gap-[0.35rem] rounded-ds-panel bg-ds-red-btn px-[0.85rem] py-[0.4rem] text-[0.7rem] font-semibold text-white shadow-ds-red disabled:opacity-60"
          >
            <Save className="h-[0.85rem] w-[0.85rem]" /> {t("hp.save")}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-[0.5rem] sm:grid-cols-2 xl:grid-cols-3">
        <CountTile icon={BedDouble} tone="teal" label={t("hp.beds")} value={draft.beds_available} testId="beds"
          onChange={(n) => edit({ beds_available: n })} />
        <CountTile icon={BriefcaseMedical} tone="red" label={t("hp.resusBeds")} value={draft.resus_beds} testId="resus"
          onChange={(n) => edit({ resus_beds: n })} />
        <div className="rounded-ds-panel border border-ds-divider bg-white px-[0.65rem] py-[0.55rem] shadow-[0_1px_2px_rgba(11,21,35,.04)]">
          <div className="mb-[0.35rem] text-[0.7rem] font-medium text-ds-ink">{t("hp.admission")}</div>
          <div role="radiogroup" className="grid grid-cols-3 gap-[0.25rem]" data-testid="hospital-status">
            {HOSPITAL_STATUSES.map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={draft.status === s}
                onClick={() => edit({ status: s })}
                className={`rounded-ds-chip px-[0.3rem] py-[0.35rem] text-[0.62rem] font-semibold leading-tight ${
                  draft.status === s ? STATUS_TONE[s] : "bg-ds-subtle text-ds-muted hover:text-ds-ink"
                }`}
              >
                {t(`hp.status.${s}` as TKey)}
              </button>
            ))}
          </div>
        </div>
        {CAPABILITIES.map((c) => {
          const on = draft.capabilities.includes(c);
          const Icon = CAP_ICON[c];
          return (
            <button
              key={c}
              type="button"
              role="switch"
              aria-checked={on}
              data-testid={`cap-${c}`}
              onClick={() => toggleCap(c)}
              className="flex items-center gap-[0.6rem] rounded-ds-panel border border-ds-divider bg-white px-[0.65rem] py-[0.55rem] text-left shadow-[0_1px_2px_rgba(11,21,35,.04)] hover:border-ds-ring"
            >
              <span className={`flex h-[2.6rem] w-[2.6rem] shrink-0 items-center justify-center rounded-full ${on ? "bg-ds-green-50 text-ds-teal" : "bg-ds-subtle text-ds-faint"}`}>
                <Icon className="h-[1.3rem] w-[1.3rem]" strokeWidth={1.9} />
              </span>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block text-[0.78rem] font-medium text-ds-ink">{t(`hp.cap.${c}` as TKey)}</span>
                <span className={`mt-[0.1rem] flex items-center gap-[0.2rem] text-[0.95rem] font-bold ${on ? "text-ds-green-dark" : "text-ds-faint"}`}>
                  {on ? <Check className="h-[0.9rem] w-[0.9rem]" strokeWidth={3} /> : <Minus className="h-[0.9rem] w-[0.9rem]" strokeWidth={3} />}
                  {on ? t("hp.ready") : t("hp.notReady")}
                </span>
              </span>
              <span aria-hidden className={`relative h-[1rem] w-[1.8rem] shrink-0 rounded-full transition ${on ? "bg-ds-green" : "bg-ds-border"}`}>
                <span className={`absolute top-[0.125rem] h-[0.75rem] w-[0.75rem] rounded-full bg-white shadow transition-all ${on ? "left-[0.925rem]" : "left-[0.125rem]"}`} />
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function CountTile({ icon: Icon, tone, label, value, onChange, testId }: {
  icon: LucideIcon; tone: "teal" | "red"; label: string; value: number; onChange: (n: number) => void; testId: string;
}) {
  return (
    <div className="flex items-center gap-[0.6rem] rounded-ds-panel border border-ds-divider bg-white px-[0.65rem] py-[0.55rem] shadow-[0_1px_2px_rgba(11,21,35,.04)]">
      <span className={`flex h-[2.6rem] w-[2.6rem] shrink-0 items-center justify-center rounded-full ${tone === "teal" ? "bg-ds-green-50 text-ds-teal" : "bg-ds-red-icon text-ds-red"}`}>
        <Icon className="h-[1.3rem] w-[1.3rem]" strokeWidth={1.9} />
      </span>
      <div className="min-w-0 flex-1 leading-tight">
        <div className="text-[0.78rem] font-medium text-ds-ink">{label}</div>
        <div className="text-[1.3rem] font-bold tabular-nums text-ds-ink" data-testid={`${testId}-value`}>{value}</div>
      </div>
      <div className="flex items-center gap-[0.25rem]">
        <button type="button" aria-label="−" data-testid={`${testId}-dec`} disabled={value <= 0} onClick={() => onChange(Math.max(0, value - 1))}
          className="flex h-[1.6rem] w-[1.6rem] items-center justify-center rounded-ds-chip border border-ds-border text-ds-body hover:bg-ds-subtle disabled:opacity-40">
          <Minus className="h-[0.8rem] w-[0.8rem]" />
        </button>
        <button type="button" aria-label="+" data-testid={`${testId}-inc`} onClick={() => onChange(value + 1)}
          className="flex h-[1.6rem] w-[1.6rem] items-center justify-center rounded-ds-chip border border-ds-border text-ds-body hover:bg-ds-subtle">
          <Plus className="h-[0.8rem] w-[0.8rem]" />
        </button>
      </div>
    </div>
  );
}
