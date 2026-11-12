"use client";

/* eslint-disable @next/next/no-img-element */
import {
  Ambulance, Bell, Building, ChartColumn, ChevronDown, LayoutDashboard, LogOut, PhoneCall, Plus, Settings, User,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Footer from "@/components/ui/Footer";
import LanguageSwitch from "@/components/ui/LanguageSwitch";
import { clearSession, getUser } from "@/lib/api";
import { FINISHED, type IncidentSummary } from "@/lib/dispatcher";
import { useI18n } from "@/lib/i18n";
import type { TKey } from "@/lib/i18n/az";

export type DispatcherNav = "ops" | "city" | "history";

const NAV: { key: TKey; icon: typeof Ambulance; href?: string; id?: DispatcherNav }[] = [
  { key: "nav.opsPanel", icon: LayoutDashboard, href: "/dispatcher", id: "ops" },
  { key: "nav.activeCalls", icon: PhoneCall },
  { key: "dsp.nav.transports", icon: Ambulance, href: "/history", id: "history" },
  { key: "dsp.nav.ambulances", icon: Ambulance },
  { key: "dsp.nav.hospitals", icon: Building },
  { key: "dsp.nav.reports", icon: ChartColumn, href: "/city", id: "city" },
  { key: "dsp.nav.settings", icon: Settings },
];

const STATUS_DOT: Record<string, string> = {
  CREATED: "bg-ds-badge",
  CANCELLED: "bg-ds-navy-muted",
  CLOSED: "bg-ds-navy-muted",
  HANDED_OVER: "bg-ds-navy-muted",
};

/** Dispatcher chrome: white top bar + navy sidebar (docs/design/04), content per 03. */
export default function DispatcherShell({
  incidents, selectedId, onSelect, onCreateDemo, creating = false, alerts, activeNav = "ops",
  roles = ["dispatcher"], children,
}: {
  incidents: IncidentSummary[] | null;
  selectedId: number | null;
  onSelect: (id: number) => void;
  /** Omitted on pages that cannot create incidents (e.g. /city). */
  onCreateDemo?: () => void;
  creating?: boolean;
  /** Highlighted sidebar item. */
  activeNav?: DispatcherNav;
  alerts: number;
  /** Roles allowed on this page (audit pages also admit the admin). */
  roles?: string[];
  children: React.ReactNode;
}) {
  const { t, tx } = useI18n();
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [menu, setMenu] = useState(false);
  const [role, setRole] = useState("dispatcher");
  const rolesKey = roles.join(",");

  useEffect(() => {
    const u = getUser();
    if (!u || !rolesKey.split(",").includes(u.role)) router.replace("/login");
    else {
      setRole(u.role);
      setReady(true);
    }
  }, [router, rolesKey]);

  const active = (incidents ?? []).filter((i) => !FINISHED.has(i.status));
  const done = (incidents ?? []).filter((i) => FINISHED.has(i.status)).slice(0, 3);

  const logout = () => {
    clearSession();
    router.replace("/login");
  };

  if (!ready) return null;

  return (
    <div className="flex min-h-screen flex-col bg-ds-page text-ds-body">
      {/* B. Top bar */}
      <header className="relative z-[1000] flex h-[3.875rem] shrink-0 items-center border-b border-ds-border bg-white pr-[1rem] shadow-[0_1px_3px_rgba(11,21,35,.05)]">
        <div className="flex w-[8.75rem] shrink-0 items-center justify-center">
          <img src="/design/logo.png" alt="MedRoute" className="h-[1.6rem] w-auto" />
        </div>
        <span aria-hidden className="mx-[0.75rem] h-[1.75rem] w-px bg-ds-border" />
        <h1 className="text-[1.375rem] font-bold tracking-[-0.01em] text-ds-ink">{t("dsp.title")}</h1>

        <div className="ml-auto flex items-center gap-[0.875rem]">
          <span className="flex items-center gap-[0.375rem] rounded-full bg-ds-pill-bg px-[0.625rem] py-[0.25rem] text-[0.656rem] font-semibold text-ds-pill-fg">
            <span className="h-[0.45rem] w-[0.45rem] rounded-full bg-ds-green" />
            {t("dsp.systemActive")}
          </span>
          <button
            type="button"
            title={t("dsp.notifications")}
            className="relative flex h-[2.1rem] w-[2.1rem] items-center justify-center rounded-full border border-ds-border bg-white text-ds-ink"
          >
            <Bell className="h-[1.05rem] w-[1.05rem]" strokeWidth={1.9} />
            {alerts > 0 && (
              <span className="absolute -right-[0.2rem] -top-[0.2rem] flex h-[0.95rem] min-w-[0.95rem] items-center justify-center rounded-full bg-ds-badge px-[0.2rem] text-[0.55rem] font-bold text-white">
                {alerts}
              </span>
            )}
          </button>
          <div className="relative">
            <button
              type="button"
              onClick={() => setMenu((m) => !m)}
              className="flex items-center gap-[0.5rem] rounded-ds-panel border border-ds-border bg-white px-[0.5rem] py-[0.3rem]"
            >
              <span className="flex h-[1.9rem] w-[1.9rem] items-center justify-center rounded-full bg-ds-navy text-white">
                <User className="h-[1rem] w-[1rem]" />
              </span>
              <span className="text-left leading-tight">
                <span className="block text-[0.72rem] font-semibold text-ds-ink">{role === "admin" ? t("login.as.admin") : t("login.as.dispatcher")}</span>
                <span className="block text-[0.6rem] text-ds-muted">{t("dispatcher.role")}</span>
              </span>
              <ChevronDown className="h-[0.9rem] w-[0.9rem] text-ds-muted" />
            </button>
            {menu && (
              <div className="absolute right-0 top-full mt-[0.25rem] w-full rounded-ds-panel border border-ds-border bg-white p-[0.25rem] shadow-ds-card">
                <button
                  type="button"
                  onClick={logout}
                  className="flex w-full items-center gap-[0.4rem] rounded-ds-chip px-[0.5rem] py-[0.35rem] text-[0.69rem] text-ds-body hover:bg-ds-subtle"
                >
                  <LogOut className="h-[0.85rem] w-[0.85rem]" /> {t("nav.logout")}
                </button>
              </div>
            )}
          </div>
          <LanguageSwitch />
        </div>
      </header>

      <div className="flex flex-1">
        {/* A. Sidebar */}
        <aside className="w-[8.75rem] shrink-0 bg-ds-navy px-[0.4rem] py-[0.75rem]">
          <nav className="space-y-[0.3rem]">
            {NAV.map(({ key, icon: Icon, href, id }) => {
              const cls = `flex items-center gap-[0.45rem] rounded-ds-panel px-[0.45rem] py-[0.55rem] text-[0.66rem] font-medium leading-tight ${
                id === activeNav ? "bg-ds-red text-white shadow-ds-red" : "text-ds-on-navy/85"
              } ${href && id !== activeNav ? "hover:bg-white/10 hover:text-white" : ""}`;
              const inner = (
                <>
                  <Icon className="h-[0.95rem] w-[0.95rem] shrink-0" strokeWidth={1.9} />
                  <span className="min-w-0 flex-1">{t(key)}</span>
                  {key === "nav.activeCalls" && active.length > 0 && (
                    <span className="rounded-[0.3rem] bg-ds-badge px-[0.3rem] text-[0.6rem] font-bold text-white">{active.length}</span>
                  )}
                </>
              );
              return (
              <div key={key}>
                {href ? (
                  <Link href={href} data-testid={`nav-${id}`} aria-current={id === activeNav ? "page" : undefined} className={cls}>
                    {inner}
                  </Link>
                ) : (
                  <div className={cls}>{inner}</div>
                )}
                {key === "nav.activeCalls" && (
                  <ul className="mb-[0.3rem] ml-[0.9rem] mt-[0.2rem] space-y-[0.15rem] border-l border-white/10 pl-[0.4rem]" data-testid="incident-list">
                    {[...active, ...done].map((inc) => (
                      <li key={inc.id}>
                        <button
                          type="button"
                          onClick={() => onSelect(inc.id)}
                          title={tx("status", inc.status)}
                          className={`flex w-full items-center gap-[0.35rem] rounded-ds-chip px-[0.35rem] py-[0.2rem] text-left text-[0.6rem] tabular-nums ${
                            inc.id === selectedId ? "bg-white/15 font-semibold text-white" : "text-ds-navy-muted hover:text-white"
                          }`}
                        >
                          <span className={`h-[0.4rem] w-[0.4rem] shrink-0 rounded-full ${STATUS_DOT[inc.status] ?? "bg-ds-green"}`} />
                          {inc.code}
                        </button>
                      </li>
                    ))}
                    {incidents && active.length === 0 && (
                      <li className="px-[0.35rem] text-[0.58rem] text-ds-navy-muted">{t("dsp.queue.empty")}</li>
                    )}
                    {onCreateDemo && (
                    <li>
                      <button
                        type="button"
                        data-testid="create-demo"
                        onClick={onCreateDemo}
                        disabled={creating}
                        className="mt-[0.15rem] flex items-start gap-[0.25rem] rounded-ds-chip px-[0.35rem] py-[0.2rem] text-left text-[0.56rem] leading-tight text-ds-navy-muted hover:text-white disabled:opacity-50"
                      >
                        <Plus className="h-[0.7rem] w-[0.7rem] shrink-0" />
                        {creating ? t("dispatcher.creating") : t("dispatcher.createDemo")}
                      </button>
                    </li>
                    )}
                  </ul>
                )}
              </div>
              );
            })}
          </nav>
        </aside>

        <main className="min-w-0 flex-1 bg-ds-dispatcher p-[0.5rem]">{children}</main>
      </div>
      <Footer compact />
    </div>
  );
}
