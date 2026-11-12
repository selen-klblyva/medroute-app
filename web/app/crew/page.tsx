"use client";

import AppShell from "@/components/ui/AppShell";
import { useI18n } from "@/lib/i18n";

/** Placeholder so the demo login lands somewhere; the full crew panel is a later task. */
export default function CrewPage() {
  const { t } = useI18n();
  return (
    <AppShell titleKey="crew.title" role="crew" roleKey="login.as.crew">
      <div className="rounded-card bg-white p-6 text-sm text-ink-muted shadow-card">{t("placeholder.soon")}</div>
    </AppShell>
  );
}
