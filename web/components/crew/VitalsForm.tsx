"use client";

import { CircleCheck, Send } from "lucide-react";
import { useEffect, useState } from "react";
import { capitalize, fmtClock } from "@/lib/dispatcher";
import { useI18n } from "@/lib/i18n";
import { CHIP_TONE, SYMPTOM_CHIPS, VITALS_STATUSES, vitalChips, type CrewIncident } from "@/lib/portal";

type Form = { bp_sys: string; bp_dia: string; pulse: string; spo2: string; temp: string; assessment: string };
const EMPTY: Form = { bp_sys: "", bp_dia: "", pulse: "", spo2: "", temp: "", assessment: "" };

/** "Həyati göstəricilər": symptom chips + AT, nəbz, SpO₂, temperatur, note → Smart Recommendation. */
export default function VitalsForm({
  inc, busy, onSubmit,
}: {
  inc: CrewIncident;
  busy: boolean;
  onSubmit: (body: Record<string, unknown>) => Promise<boolean>;
}) {
  const { t, tx, lang, ts } = useI18n();
  const [form, setForm] = useState<Form>(EMPTY);
  const [chips, setChips] = useState<string[]>([]);
  const [sent, setSent] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const open = VITALS_STATUSES.has(inc.status);

  // Pre-select the reported symptoms once per incident.
  useEffect(() => {
    setChips(inc.symptoms.filter((s) => SYMPTOM_CHIPS.includes(s)));
    setForm(EMPTY);
    setSent(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inc.id]);

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    setInvalid(false);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const body: Record<string, unknown> = {};
    for (const k of ["bp_sys", "bp_dia", "pulse", "spo2"] as const) if (form[k].trim()) body[k] = parseInt(form[k], 10);
    if (form.temp.trim()) body.temp = parseFloat(form.temp.replace(",", "."));
    if (form.assessment.trim()) body.assessment = form.assessment.trim();
    if (Object.keys(body).length === 0) {
      setInvalid(true);
      return;
    }
    if (chips.length) body.symptoms = chips;
    if (await onSubmit(body)) {
      setForm(EMPTY);
      setSent(true);
    }
  };

  const input = "w-full rounded-ds-panel border border-ds-border bg-white px-[0.6rem] py-[0.55rem] text-[1rem] tabular-nums text-ds-ink outline-none focus:border-ds-red disabled:bg-ds-subtle lg:text-[0.75rem]";
  const label = "mb-[0.2rem] block text-[0.78rem] font-medium text-ds-muted lg:text-[0.64rem]";

  return (
    <section id="vitals" className="scroll-mt-[7rem] rounded-ds-card border border-ds-border bg-white p-[0.85rem] shadow-ds-card" data-testid="vitals-form">
      <h2 className="mb-[0.55rem] text-[1.05rem] font-bold text-ds-ink lg:text-[0.88rem]">{t("cr.nav.vitals")}</h2>
      {!open && <p className="mb-[0.5rem] text-[0.8rem] text-ds-muted lg:text-[0.66rem]">{t("cr.vitalsLocked")}</p>}
      <form onSubmit={submit}>
        <fieldset disabled={!open || busy} className="space-y-[0.6rem]">
          <div>
            <span className={label}>{t("cr.symptoms")}</span>
            <div className="flex flex-wrap gap-[0.35rem]">
              {SYMPTOM_CHIPS.map((s) => {
                const on = chips.includes(s);
                return (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={on}
                    data-testid={`chip-${s}`}
                    onClick={() => setChips((c) => (on ? c.filter((x) => x !== s) : [...c, s]))}
                    className={`rounded-full border px-[0.7rem] py-[0.35rem] text-[0.82rem] font-medium lg:text-[0.66rem] ${
                      on ? "border-ds-red bg-ds-red-50 text-ds-on-red" : "border-ds-border bg-white text-ds-body"
                    }`}
                  >
                    {tx("sym", s)}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-[0.5rem] sm:grid-cols-4">
            <div className="col-span-2 sm:col-span-1">
              <label className={label} htmlFor="bp_sys">{t("cr.bp")}</label>
              <div className="flex items-center gap-[0.25rem]">
                <input id="bp_sys" data-testid="bp_sys" inputMode="numeric" placeholder="150" value={form.bp_sys} onChange={set("bp_sys")} className={input} />
                <span className="text-ds-muted">/</span>
                <input aria-label="bp_dia" data-testid="bp_dia" inputMode="numeric" placeholder="95" value={form.bp_dia} onChange={set("bp_dia")} className={input} />
              </div>
            </div>
            <div>
              <label className={label} htmlFor="pulse">{t("cr.pulse")}</label>
              <input id="pulse" data-testid="pulse" inputMode="numeric" placeholder="106" value={form.pulse} onChange={set("pulse")} className={input} />
            </div>
            <div>
              <label className={label} htmlFor="spo2">{t("cr.spo2")}</label>
              <input id="spo2" data-testid="spo2" inputMode="numeric" placeholder="94" value={form.spo2} onChange={set("spo2")} className={input} />
            </div>
            <div>
              <label className={label} htmlFor="temp">{t("cr.temp")}</label>
              <input id="temp" data-testid="temp" inputMode="decimal" placeholder="36,8" value={form.temp} onChange={set("temp")} className={input} />
            </div>
          </div>
          <div>
            <label className={label} htmlFor="assessment">{t("cr.note")}</label>
            <textarea id="assessment" data-testid="assessment" rows={2} placeholder={t("cr.notePlaceholder")} value={form.assessment}
              onChange={set("assessment")} className={`${input} resize-none`} />
          </div>
          {invalid && <p className="text-[0.78rem] text-ds-on-red lg:text-[0.64rem]">{t("cr.invalid")}</p>}
          <button
            type="submit"
            data-testid="send-vitals"
            className="flex w-full items-center justify-center gap-[0.45rem] rounded-ds-panel bg-ds-red-btn px-[1rem] py-[0.7rem] text-[1rem] font-semibold text-white shadow-ds-red disabled:opacity-50 lg:text-[0.8rem]"
          >
            <Send className="h-[1rem] w-[1rem]" /> {t("cr.send")}
          </button>
        </fieldset>
      </form>
      {sent && (
        <p className="mt-[0.5rem] flex items-start gap-[0.35rem] rounded-ds-panel bg-ds-green-50 px-[0.6rem] py-[0.45rem] text-[0.8rem] text-ds-pill-fg lg:text-[0.66rem]" data-testid="vitals-sent">
          <CircleCheck className="mt-[0.05rem] h-[0.95rem] w-[0.95rem] shrink-0" /> {t("cr.sent")}
          {inc.preliminary_assessment && <> · {capitalize(ts(inc.preliminary_assessment.assessment))}</>}
        </p>
      )}
      {inc.vitals.length > 0 && (
        <div className="mt-[0.7rem] border-t border-ds-divider pt-[0.55rem]">
          <h3 className="mb-[0.35rem] text-[0.8rem] font-semibold text-ds-ink lg:text-[0.68rem]">{t("cr.history")}</h3>
          <ul className="space-y-[0.35rem]">
            {[...inc.vitals].reverse().map((v) => (
              <li key={v.id} className="flex flex-wrap items-center gap-[0.3rem]">
                <span className="text-[0.72rem] tabular-nums text-ds-muted lg:text-[0.6rem]">{fmtClock(v.recorded_at, lang)}</span>
                {vitalChips(v, t, lang).map((c) => (
                  <span key={c.key} className={`rounded-ds-chip border px-[0.4rem] py-[0.1rem] text-[0.75rem] font-medium tabular-nums lg:text-[0.62rem] ${CHIP_TONE[c.tone]}`}>
                    {c.text}
                  </span>
                ))}
                {v.assessment && <span className="text-[0.75rem] text-ds-body lg:text-[0.62rem]">“{ts(v.assessment)}”</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
