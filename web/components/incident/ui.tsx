"use client";

import type { Info } from "lucide-react";
import type { Lang } from "@/lib/i18n";
import { BAKU_TZ } from "@/lib/config";

/** Card + header anatomy shared by the audit pages (same tokens as 03 cards / city cards). */
export const card = "rounded-ds-card border border-ds-border bg-white p-[0.75rem] shadow-ds-card";

export function CardHeader({ icon: Icon, title, sub, right }: {
  icon: typeof Info; title: string; sub?: string; right?: React.ReactNode;
}) {
  return (
    <header className="mb-[0.5rem] flex items-center gap-[0.5rem]">
      <span className="flex h-[1.5rem] w-[1.5rem] shrink-0 items-center justify-center rounded-ds-chip bg-ds-teal-pill text-white">
        <Icon className="h-[0.85rem] w-[0.85rem]" strokeWidth={2} />
      </span>
      <h3 className="min-w-0 text-[0.81rem] font-bold text-ds-ink">
        {title} {sub && <span className="text-[0.62rem] font-normal text-ds-body">{sub}</span>}
      </h3>
      {right && <div className="ml-auto shrink-0">{right}</div>}
    </header>
  );
}

/** KPI tile with tinted icon square (03 KPI row anatomy). */
export function Tile({ label, icon: Icon, tone = "green", value, sub, testId }: {
  label: string; icon: typeof Info; tone?: "red" | "green" | "amber"; value: React.ReactNode; sub?: string; testId?: string;
}) {
  const tile = { red: "bg-ds-red-icon text-ds-red", green: "bg-ds-green-50 text-ds-green", amber: "bg-ds-amber-bg text-ds-amber-fg" }[tone];
  return (
    <div className="flex min-w-0 items-center gap-[0.5rem] rounded-ds-card border border-ds-divider bg-white px-[0.55rem] py-[0.45rem] shadow-ds-card">
      <span className={`flex h-[2.2rem] w-[2.2rem] shrink-0 items-center justify-center rounded-ds-card ${tile}`}>
        <Icon className="h-[1.2rem] w-[1.2rem]" strokeWidth={1.8} />
      </span>
      <div className="min-w-0">
        <div className="truncate text-[0.56rem] font-medium leading-tight text-ds-body" title={label}>{label}</div>
        <div className="mt-[0.25rem] flex items-baseline gap-[0.35rem] whitespace-nowrap">
          <span data-testid={testId} className="text-[1.25rem] font-bold leading-none tabular-nums text-ds-ink">{value}</span>
          {sub && <span className="truncate text-[0.56rem] font-medium text-ds-muted">{sub}</span>}
        </div>
      </div>
    </div>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-ds-card bg-white/80 shadow-ds-card ${className}`} />;
}

export function EmptyState({ icon: Icon, text, testId }: { icon: typeof Info; text: string; testId?: string }) {
  return (
    <div className="flex flex-col items-center gap-[0.4rem] py-[1.5rem] text-center" data-testid={testId}>
      <Icon className="h-[1.6rem] w-[1.6rem] text-ds-faint" strokeWidth={1.6} />
      <p className="text-[0.66rem] font-medium text-ds-muted">{text}</p>
    </div>
  );
}

export function DemoBadge() {
  return <span className="rounded-[0.2rem] bg-ds-red px-[0.2rem] text-[0.45rem] font-bold leading-[0.7rem] text-white">DEMO</span>;
}

export function fmtDateTime(iso: string | null | undefined, lang: Lang): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString(lang === "az" ? "az-Latn-AZ" : "en-GB", {
    day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: BAKU_TZ,
  });
}

export function fmtTimeSec(iso: string | null | undefined, lang: Lang): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString(lang === "az" ? "az-Latn-AZ" : "en-GB", {
    hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: BAKU_TZ,
  });
}

const ROLE_PILL: Record<string, string> = {
  dispatcher: "bg-ds-red-100 text-ds-on-red",
  crew: "bg-ds-green-50 text-ds-pill-fg",
  hospital: "bg-ds-blue-bg text-ds-blue-fg",
  citizen: "bg-ds-amber-bg text-ds-amber-fg",
  admin: "bg-ds-navy text-white",
  system: "bg-ds-band text-ds-teal",
};

export function RolePill({ role, label }: { role: string; label: string }) {
  return (
    <span className={`whitespace-nowrap rounded-full px-[0.35rem] py-[0.05rem] text-[0.5rem] font-semibold ${ROLE_PILL[role] ?? "bg-ds-subtle text-ds-body"}`}>
      {label}
    </span>
  );
}
