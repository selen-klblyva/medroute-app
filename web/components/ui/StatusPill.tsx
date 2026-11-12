"use client";

import { useI18n } from "@/lib/i18n";

const STATUS_STYLE: Record<string, string> = {
  CREATED: "bg-primary-soft text-primary",
  CANCELLED: "bg-surface text-ink-muted",
  CLOSED: "bg-success-soft text-success",
  HANDED_OVER: "bg-success-soft text-success",
};

const PRIORITY_STYLE: Record<string, string> = {
  CRITICAL: "bg-primary text-white",
  HIGH: "bg-primary-soft text-primary",
  MEDIUM: "bg-warning-soft text-warning",
  LOW: "bg-success-soft text-success",
};

export function StatusPill({ status }: { status: string }) {
  const { tx } = useI18n();
  return (
    <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_STYLE[status] ?? "bg-info-soft text-info"}`}>
      {tx("status", status)}
    </span>
  );
}

export function PriorityPill({ priority }: { priority: string }) {
  const { tx } = useI18n();
  return (
    <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${PRIORITY_STYLE[priority] ?? "bg-surface text-ink-muted"}`}>
      {tx("priority", priority)}
    </span>
  );
}
