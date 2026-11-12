"use client";

import { Check, TriangleExclamationPoint, X } from "lucide-react";
import { fmtNum, type RerouteSuggestion } from "@/lib/dispatcher";
import { useI18n } from "@/lib/i18n";

/** SPEC §8.1 reroute banner: a suggestion only; the dispatcher accepts or rejects (R1). */
export default function RerouteBanner({ reroute, busy, onAccept, onReject }: {
  reroute: RerouteSuggestion; busy: boolean; onAccept: () => void; onReject: () => void;
}) {
  const { t, lang } = useI18n();
  const alt = reroute.alternative;
  return (
    <div
      role="alert"
      data-testid="reroute-banner"
      className="flex items-center gap-[0.6rem] rounded-ds-card border border-[#EBCF8F] bg-ds-amber-bg px-[0.75rem] py-[0.4rem] shadow-ds-card"
    >
      <TriangleExclamationPoint className="h-[1.2rem] w-[1.2rem] shrink-0 text-ds-medium" strokeWidth={2.2} />
      <div className="min-w-0 flex-1">
        <div className="text-[0.8rem] font-bold text-ds-ink">
          {alt
            ? t("dsp.reroute.title", { code: alt.code, min: fmtNum(alt.saving_min, lang) })
            : t("dsp.reroute.noAlt", { code: reroute.ambulance_code, eta: fmtNum(reroute.eta_new_min, lang) })}
        </div>
        <div className="text-[0.62rem] text-ds-amber-fg">
          {t("dsp.reroute.detail", {
            code: reroute.ambulance_code,
            now: fmtNum(reroute.eta_new_min, lang),
            before: fmtNum(reroute.eta_before_min, lang),
          })}{" "}
          <span className="font-semibold" data-testid="reroute-citizen">{t("dsp.reroute.citizen")}</span>
        </div>
      </div>
      {alt && (
        <button
          type="button"
          data-testid="reroute-accept"
          disabled={busy}
          onClick={onAccept}
          className="flex items-center gap-[0.25rem] rounded-ds-panel bg-ds-green-confirm px-[0.75rem] py-[0.35rem] text-[0.7rem] font-semibold text-white shadow-ds-green disabled:opacity-60"
        >
          <Check className="h-[0.8rem] w-[0.8rem]" strokeWidth={3} /> {t("dsp.reroute.accept")}
        </button>
      )}
      <button
        type="button"
        data-testid="reroute-reject"
        disabled={busy}
        onClick={onReject}
        className="flex items-center gap-[0.25rem] rounded-ds-panel border border-ds-border bg-white px-[0.75rem] py-[0.35rem] text-[0.7rem] font-semibold text-ds-body disabled:opacity-60"
      >
        <X className="h-[0.8rem] w-[0.8rem]" strokeWidth={2.6} /> {t("dsp.reroute.reject")}
      </button>
    </div>
  );
}
