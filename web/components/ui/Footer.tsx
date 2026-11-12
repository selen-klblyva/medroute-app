"use client";

import { useI18n } from "@/lib/i18n";

/** Mandatory demo disclaimer (SPEC §1.1) — rendered on every screen. */
export default function Footer({ dark = false, compact = false }: { dark?: boolean; compact?: boolean }) {
  const { t } = useI18n();
  // compact: viewport-scaled (rem) dashboards such as /dispatcher.
  const size = compact ? "px-[0.75rem] py-[0.3rem] text-[0.6rem]" : "px-4 py-3 text-xs";
  return (
    <footer
      data-testid="demo-footer"
      className={`${size} text-center ${dark ? "bg-navy text-white/70" : "border-t border-line bg-white text-ink-muted"}`}
    >
      <span className="mr-2 rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
        DEMO
      </span>
      {t("footer.disclaimer")}
    </footer>
  );
}
