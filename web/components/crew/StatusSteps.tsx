"use client";

import { Check, Info } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import type { TKey } from "@/lib/i18n/az";
import { CREW_STEPS, STATUS_ORDER, type CrewIncident } from "@/lib/portal";

/**
 * Field status buttons in order. Done = green outline + check, the next valid step = red CTA,
 * everything else disabled. Steps the crew role may never set (HANDED_OVER is hospital-side)
 * are not rendered at all.
 */
export default function StatusSteps({ inc, busy, onStep }: { inc: CrewIncident; busy: boolean; onStep: (s: string) => void }) {
  const { t } = useI18n();
  const pos = STATUS_ORDER.indexOf(inc.status);
  const steps = CREW_STEPS.filter((s) => inc.settable_statuses.includes(s));
  const hint: TKey | null =
    inc.status === "ON_SCENE" || inc.status === "HOSPITAL_PROPOSED" ? "cr.waitHospital"
      : inc.status === "ARRIVED" ? "cr.waitHandover"
        : inc.status === "HANDED_OVER" || inc.status === "CLOSED" ? "cr.done" : null;

  return (
    <section className="rounded-ds-card border border-ds-border bg-white p-[0.85rem] shadow-ds-card" data-testid="crew-steps">
      <div className="grid gap-[0.45rem] sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((s, i) => {
          const done = pos >= 0 && STATUS_ORDER.indexOf(s) <= pos;
          const enabled = inc.allowed_transitions.includes(s);
          return (
            <button
              key={s}
              type="button"
              data-testid={`step-${s}`}
              disabled={!enabled || busy}
              onClick={() => onStep(s)}
              className={`flex min-h-[3rem] items-center gap-[0.55rem] rounded-ds-panel px-[0.75rem] py-[0.6rem] text-left text-[0.9rem] font-semibold lg:text-[0.75rem] ${
                done
                  ? "border-[1.5px] border-ds-green bg-ds-green-50 text-ds-green-dark"
                  : enabled
                    ? "bg-ds-red-btn text-white shadow-ds-red"
                    : "border border-ds-border bg-ds-subtle text-ds-faint"
              } disabled:cursor-not-allowed`}
            >
              <span
                className={`flex h-[1.5rem] w-[1.5rem] shrink-0 items-center justify-center rounded-full text-[0.72rem] font-bold ${
                  done ? "bg-ds-green text-white" : enabled ? "bg-white/25 text-white" : "bg-ds-border text-ds-muted"
                }`}
              >
                {done ? <Check className="h-[0.9rem] w-[0.9rem]" strokeWidth={3} /> : i + 1}
              </span>
              {t(`cr.step.${s}` as TKey)}
            </button>
          );
        })}
      </div>
      {hint && (
        <p className="mt-[0.55rem] flex items-start gap-[0.35rem] rounded-ds-panel bg-ds-info px-[0.6rem] py-[0.45rem] text-[0.8rem] text-ds-body lg:text-[0.66rem]" data-testid="crew-hint">
          <Info className="mt-[0.1rem] h-[0.9rem] w-[0.9rem] shrink-0 text-ds-teal" /> {t(hint)}
        </p>
      )}
    </section>
  );
}
