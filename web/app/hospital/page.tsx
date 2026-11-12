"use client";

import AppShell from "@/components/ui/AppShell";
import { useI18n } from "@/lib/i18n";

/** Placeholder so the demo login lands somewhere; the full portal is a later task. */
export default function HospitalPage() {
  const { t } = useI18n();
  return (
    <AppShell titleKey="hospital.title" role="hospital" roleKey="login.as.hospital">
      <div className="rounded-card bg-white p-6 text-sm text-ink-muted shadow-card">{t("placeholder.soon")}</div>
    </AppShell>
  );
}
