"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { clearSession, getUser, type SessionUser } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import type { TKey } from "@/lib/i18n/az";
import Footer from "./Footer";
import LanguageSwitch from "./LanguageSwitch";
import { LogoIcon } from "./Logo";

type NavItem = { key: TKey; active?: boolean; badge?: number };

/** Dark-navy header + sidebar chrome for the staff web panels (SPEC §12). */
export default function AppShell({
  titleKey, role, roleKey, subtitleKey = "app.name", nav = [], actions, children,
}: {
  titleKey: TKey;
  /** Label shown in the header user card, e.g. "Dispetçer". */
  roleKey: TKey;
  subtitleKey?: TKey;
  role: string;
  nav?: NavItem[];
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);

  useEffect(() => {
    const u = getUser();
    if (!u || u.role !== role) router.replace("/login");
    else setUser(u);
  }, [role, router]);

  const logout = () => {
    clearSession();
    router.replace("/login");
  };

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex items-center gap-4 bg-navy px-5 py-3 text-white">
        <div className="flex items-center gap-2 rounded-btn bg-white px-2.5 py-1.5">
          <LogoIcon className="h-7" />
        </div>
        <div className="min-w-0">
          <h1 className="text-lg font-bold leading-tight">
            {t("app.name")} <span className="font-semibold text-white/80">{t(titleKey)}</span>
          </h1>
          <p className="truncate text-xs text-white/60">{t("app.tagline")}</p>
        </div>
        <div className="ml-auto flex items-center gap-3">
          {actions}
          <LanguageSwitch dark />
          {user && (
            <div className="flex items-center gap-2 rounded-btn bg-white/10 px-2.5 py-1.5">
              <span aria-hidden className="flex h-8 w-8 items-center justify-center rounded-full bg-success text-sm">👤</span>
              <div className="hidden text-xs leading-tight sm:block">
                <div className="font-semibold">{t(roleKey)}</div>
                <div className="text-white/60">{t(subtitleKey)}</div>
              </div>
              <button onClick={logout} className="ml-1 text-xs text-white/60 hover:text-white">{t("nav.logout")}</button>
            </div>
          )}
        </div>
      </header>
      <div className="flex flex-1">
        {nav.length > 0 && (
          <aside className="hidden w-56 shrink-0 bg-navy-800 p-3 md:block">
            <nav className="space-y-1">
              {nav.map((n) => (
                <div
                  key={n.key}
                  className={`flex items-center justify-between rounded-btn px-3 py-2.5 text-sm font-medium ${
                    n.active ? "bg-success text-white" : "text-white/75"
                  }`}
                >
                  {t(n.key)}
                  {n.badge ? (
                    <span className="rounded-md bg-primary px-1.5 text-xs font-bold text-white">{n.badge}</span>
                  ) : null}
                </div>
              ))}
            </nav>
          </aside>
        )}
        <main className="min-w-0 flex-1 p-5">{children}</main>
      </div>
      <Footer />
    </div>
  );
}
