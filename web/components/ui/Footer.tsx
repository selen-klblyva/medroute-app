"use client";

import { useI18n } from "@/lib/i18n";

/** Mandatory demo disclaimer (SPEC §1.1) — rendered on every screen. */
export default function Footer({ dark = false }: { dark?: boolean }) {
  const { t } = useI18n();
  return (
    <footer
      data-testid="demo-footer"
      className={`px-4 py-3 text-center text-xs ${dark ? "bg-navy text-white/70" : "border-t border-line bg-white text-ink-muted"}`}
    >
      <span className="mr-2 rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
        DEMO
      </span>
      {t("footer.disclaimer")}
    </footer>
  );
}
