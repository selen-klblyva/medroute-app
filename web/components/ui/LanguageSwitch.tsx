"use client";

import { LANGS, useI18n } from "@/lib/i18n";

export default function LanguageSwitch({ dark = false }: { dark?: boolean }) {
  const { lang, setLang, t } = useI18n();
  return (
    <div
      role="group"
      aria-label={t("lang.label")}
      className={`inline-flex rounded-full border p-0.5 text-xs font-semibold ${dark ? "border-white/20 bg-navy-800" : "border-line bg-white shadow-card"}`}
    >
      {LANGS.map((l) => (
        <button
          key={l}
          type="button"
          onClick={() => setLang(l)}
          aria-pressed={lang === l}
          title={t(l === "az" ? "lang.az" : "lang.en")}
          className={`rounded-full px-3 py-1 uppercase transition ${
            lang === l ? "bg-primary text-white" : dark ? "text-white/70 hover:text-white" : "text-ink-muted hover:text-ink"
          }`}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
