"use client";

import { useI18n } from "@/lib/i18n";

/** Shown while polling is failing and auto-retrying. */
export default function ConnectionBadge({ reconnecting, expired = false }: { reconnecting: boolean; expired?: boolean }) {
  const { t } = useI18n();
  if (!reconnecting) return null;
  return (
    <span
      role="status"
      data-testid="reconnecting-badge"
      className="inline-flex items-center gap-2 rounded-full bg-warning-soft px-3 py-1 text-xs font-semibold text-warning"
    >
      <span className="h-2 w-2 animate-pulse rounded-full bg-warning" />
      {expired ? t("conn.sessionExpired") : t("conn.reconnecting")}
    </span>
  );
}
