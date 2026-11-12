"use client";

import { FlaskConical, RotateCcw, Scale } from "lucide-react";
import { useEffect, useState } from "react";
import { fmt1 } from "@/lib/dispatcher";
import { DEFAULT_ASSUMPTIONS, impactUrl, type Impact, type ImpactAssumptions } from "@/lib/city";
import { useI18n } from "@/lib/i18n";
import type { TKey } from "@/lib/i18n/az";
import { usePolling } from "@/lib/usePolling";

/** Categorical segment colours (validated with the dataviz palette script; values are always printed). */
const SEG = [
  { key: "call_to_dispatch_min", label: "impact.seg.dispatch", color: "#3D6CCB" },
  { key: "hospital_search_min", label: "impact.seg.search", color: "#C98A1E" },
  { key: "handover_min", label: "impact.seg.handover", color: "#0FA185" },
] as const;

const FIELDS = Object.keys(DEFAULT_ASSUMPTIONS) as (keyof ImpactAssumptions)[];

/** "Klassik rejim vs MedRoute" (SPEC 8.6) — simulated, editable assumptions, never presented as real. */
export default function ImpactCard() {
  const { t, lang } = useI18n();
  const [draft, setDraft] = useState<Record<keyof ImpactAssumptions, string>>(
    () => Object.fromEntries(FIELDS.map((k) => [k, String(DEFAULT_ASSUMPTIONS[k])])) as Record<keyof ImpactAssumptions, string>,
  );
  const [applied, setApplied] = useState<ImpactAssumptions>(DEFAULT_ASSUMPTIONS);

  // Debounce edits; ignore invalid values (backend bounds: 0–60 min, 1–10000 calls/day).
  useEffect(() => {
    const id = setTimeout(() => {
      const next = { ...DEFAULT_ASSUMPTIONS };
      for (const k of FIELDS) {
        const v = Number(draft[k].replace(",", "."));
        const ok = k === "incidents_per_day" ? Number.isInteger(v) && v >= 1 && v <= 10000 : Number.isFinite(v) && v >= 0 && v <= 60;
        next[k] = ok && draft[k].trim() !== "" ? v : applied[k];
      }
      if (FIELDS.some((k) => next[k] !== applied[k])) setApplied(next);
    }, 350);
    return () => clearTimeout(id);
  }, [draft, applied]);

  const { data } = usePolling<Impact>(impactUrl(applied));
  const max = data ? Math.max(data.classic.total_min, data.medroute.total_min, 1) : 1;

  const bar = (name: TKey, b: Impact["classic"]) => (
    <div className="grid grid-cols-[5.2rem_1fr_3.2rem] items-center gap-[0.5rem]">
      <span className="text-[0.66rem] font-semibold text-ds-ink">{t(name)}</span>
      <div className="flex h-[1.35rem] gap-[2px]" style={{ width: `${(b.total_min / max) * 100}%` }}>
        {SEG.map((s) =>
          b[s.key] > 0 ? (
            <span
              key={s.key}
              title={`${t(s.label)}: ${fmt1(b[s.key], lang)} ${t("dsp.min")}`}
              className="flex min-w-[1.2rem] items-center justify-center overflow-hidden rounded-[0.25rem] text-[0.54rem] font-semibold text-white"
              style={{ flexGrow: b[s.key], flexBasis: 0, background: s.color }}
            >
              {fmt1(b[s.key], lang)}
            </span>
          ) : null,
        )}
      </div>
      <span className="text-right text-[0.78rem] font-bold tabular-nums text-ds-ink">
        {fmt1(b.total_min, lang)} <span className="text-[0.56rem] font-medium text-ds-muted">{t("dsp.min")}</span>
      </span>
    </div>
  );

  return (
    <section className="flex flex-col rounded-ds-card border border-ds-border bg-white p-[0.75rem] shadow-ds-card" data-testid="impact-card">
      <header className="flex items-center gap-[0.5rem]">
        <span className="flex h-[1.7rem] w-[1.7rem] items-center justify-center rounded-ds-panel bg-ds-green-50 text-ds-teal">
          <Scale className="h-[1rem] w-[1rem]" strokeWidth={1.9} />
        </span>
        <h3 className="text-[0.81rem] font-bold text-ds-ink">{t("impact.title")}</h3>
        <span data-testid="impact-sim-label" className="ml-auto flex items-center gap-[0.25rem] rounded-full bg-ds-amber-bg px-[0.5rem] py-[0.12rem] text-[0.6rem] font-semibold text-ds-amber-fg">
          <FlaskConical className="h-[0.75rem] w-[0.75rem]" /> {t("impact.result")}
        </span>
      </header>

      <div className="mt-[0.6rem] grid grid-cols-[17rem_1fr] gap-[0.9rem]">
        {/* Assumptions */}
        <fieldset className="rounded-ds-panel border border-ds-border bg-ds-subtle p-[0.55rem]">
          <legend className="px-[0.2rem] text-[0.6rem] font-semibold text-ds-muted">{t("impact.assumptions")}</legend>
          <div className="space-y-[0.3rem]">
            {FIELDS.map((k) => (
              <label key={k} className="flex items-center justify-between gap-[0.5rem] text-[0.6rem] text-ds-body">
                <span>{t(`impact.a.${k}` as TKey)}</span>
                <input
                  data-testid={`assume-${k}`}
                  inputMode="decimal"
                  value={draft[k]}
                  onChange={(e) => setDraft((d) => ({ ...d, [k]: e.target.value }))}
                  className="w-[3.4rem] rounded-ds-chip border border-ds-border bg-white px-[0.35rem] py-[0.15rem] text-right text-[0.66rem] font-semibold tabular-nums text-ds-ink focus:border-ds-teal focus:outline-none"
                />
              </label>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setDraft(Object.fromEntries(FIELDS.map((k) => [k, String(DEFAULT_ASSUMPTIONS[k])])) as typeof draft)}
            className="mt-[0.45rem] flex items-center gap-[0.25rem] text-[0.56rem] font-medium text-ds-teal hover:underline"
          >
            <RotateCcw className="h-[0.7rem] w-[0.7rem]" /> {t("impact.reset")}
          </button>
        </fieldset>

        {/* Result */}
        <div className="flex min-w-0 flex-col justify-between gap-[0.5rem]">
          {!data ? (
            <p className="text-[0.66rem] text-ds-muted">{t("dispatcher.loading")}</p>
          ) : (
            <>
              <div className="space-y-[0.45rem]">
                {bar("impact.classic", data.classic)}
                {bar("impact.medroute", data.medroute)}
                <div className="flex flex-wrap gap-[0.7rem] pl-[5.7rem] text-[0.54rem] text-ds-muted">
                  {SEG.map((s) => (
                    <span key={s.key} className="flex items-center gap-[0.25rem]">
                      <span className="h-[0.55rem] w-[0.55rem] rounded-[0.15rem]" style={{ background: s.color }} />
                      {t(s.label)}
                    </span>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-[0.5rem]">
                {[
                  { label: "impact.saved" as TKey, value: fmt1(data.saved_min_per_incident, lang), unit: t("dsp.min"), testId: "impact-saved" },
                  { label: "impact.savedDay" as TKey, value: fmt1(data.saved_hours_per_day, lang), unit: t("impact.hours"), testId: "impact-saved-day" },
                ].map((s) => (
                  <div key={s.testId} className="rounded-ds-panel border border-ds-divider bg-ds-green-50 px-[0.6rem] py-[0.4rem]">
                    <div className="text-[0.56rem] font-medium text-ds-body">{s.label && t(s.label)}</div>
                    <div className="mt-[0.15rem] flex items-baseline gap-[0.25rem]">
                      <span data-testid={s.testId} className="text-[1.15rem] font-bold leading-none tabular-nums text-ds-ink">{s.value}</span>
                      <span className="text-[0.6rem] font-medium text-ds-muted">{s.unit}</span>
                      <span className="ml-auto rounded-full bg-ds-amber-bg px-[0.35rem] text-[0.5rem] font-semibold text-ds-amber-fg">{t("city.sim")}</span>
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-[0.54rem] leading-snug text-ds-muted">{t("impact.source", { n: data.sample_size })}</p>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
