"use client";

/* eslint-disable @next/next/no-img-element */
import { ChevronDown, LogOut, User, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Footer from "@/components/ui/Footer";
import LanguageSwitch from "@/components/ui/LanguageSwitch";
import { clearSession, getUser } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import type { TKey } from "@/lib/i18n/az";

export type PortalNavItem = { key: TKey; icon: LucideIcon; href: string; badge?: number };

/**
 * Staff portal chrome per docs/design/04 (hospital portal): white top bar `logo | title`,
 * green status pill, user chip, language switch; navy sidebar with teal active item.
 * Mobile-first: below md the sidebar becomes a horizontal tab strip under the top bar.
 */
export default function PortalShell({
  role, titleKey, userKey, userSubKey, nav, active, onNavigate, pill, children,
}: {
  role: "hospital" | "crew";
  titleKey: TKey;
  userKey: TKey;
  userSubKey: TKey;
  nav: PortalNavItem[];
  active: string;
  onNavigate?: (href: string) => void;
  /** Right-hand status pill content (e.g. "● Onlayn", ambulance code). */
  pill: React.ReactNode;
  children: React.ReactNode;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [menu, setMenu] = useState(false);

  useEffect(() => {
    const u = getUser();
    if (!u || u.role !== role) router.replace("/login");
    else setReady(true);
  }, [role, router]);

  const logout = () => {
    clearSession();
    router.replace("/login");
  };

  if (!ready) return null;

  const navButton = (n: PortalNavItem, mobile: boolean) => {
    const on = n.href === active;
    const Icon = n.icon;
    return (
      <a
        key={n.href}
        href={n.href}
        onClick={() => onNavigate?.(n.href)}
        data-testid={`nav-${n.href.slice(1)}`}
        className={
          mobile
            ? `flex shrink-0 items-center gap-[0.35rem] rounded-full px-[0.75rem] py-[0.4rem] text-[0.8rem] font-medium ${
                on ? "bg-ds-teal-nav text-white" : "text-ds-on-navy/85"
              }`
            : `flex items-center gap-[0.6rem] rounded-ds-panel px-[0.7rem] py-[0.7rem] text-[0.8rem] font-medium leading-tight ${
                on ? "bg-ds-teal-nav text-white shadow-ds-green" : "text-ds-on-navy/85 hover:text-white"
              }`
        }
      >
        <Icon className={mobile ? "h-[1rem] w-[1rem]" : "h-[1.15rem] w-[1.15rem] shrink-0"} strokeWidth={1.9} />
        <span className="min-w-0 flex-1">{t(n.key)}</span>
        {n.badge ? (
          <span className="flex h-[1.05rem] min-w-[1.05rem] items-center justify-center rounded-full bg-ds-badge px-[0.25rem] text-[0.6rem] font-bold text-white">
            {n.badge}
          </span>
        ) : null}
      </a>
    );
  };

  return (
    <div className="flex min-h-screen flex-col bg-ds-page text-ds-body">
      <header className="sticky top-0 z-[1000] flex h-[3.875rem] shrink-0 items-center border-b border-ds-border bg-white pr-[0.75rem] shadow-[0_1px_3px_rgba(11,21,35,.05)] md:pr-[1rem]">
        <div className="flex shrink-0 items-center justify-center pl-[0.75rem] md:w-[12.5rem] md:pl-0">
          <img src="/design/logo.png" alt="MedRoute" className="h-[1.35rem] w-auto md:h-[1.6rem]" />
        </div>
        <span aria-hidden className="mx-[0.6rem] hidden h-[1.75rem] w-px bg-ds-border sm:block md:mx-[0.75rem]" />
        <h1 className="hidden min-w-0 truncate text-[1rem] sm:block font-bold tracking-[-0.01em] text-ds-ink md:text-[1.375rem]">{t(titleKey)}</h1>

        <div className="ml-auto flex shrink-0 items-center gap-[0.5rem] whitespace-nowrap md:gap-[0.875rem]">
          {pill}
          <div className="relative hidden sm:block">
            <button
              type="button"
              onClick={() => setMenu((m) => !m)}
              className="flex items-center gap-[0.5rem] rounded-ds-panel border border-ds-border bg-white px-[0.5rem] py-[0.3rem]"
            >
              <span className="flex h-[1.9rem] w-[1.9rem] items-center justify-center rounded-full bg-ds-navy text-white">
                <User className="h-[1rem] w-[1rem]" />
              </span>
              <span className="text-left leading-tight">
                <span className="block text-[0.72rem] font-semibold text-ds-ink">{t(userKey)}</span>
                <span className="block text-[0.6rem] text-ds-muted">{t(userSubKey)}</span>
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
          <button type="button" onClick={logout} title={t("nav.logout")} className="text-ds-muted sm:hidden">
            <LogOut className="h-[1.1rem] w-[1.1rem]" />
          </button>
        </div>
      </header>

      {/* Mobile: sidebar items as a scrollable strip (same navy + teal tokens). */}
      <nav className="flex gap-[0.35rem] overflow-x-auto bg-ds-hosp-navy px-[0.5rem] py-[0.45rem] md:hidden">
        {nav.map((n) => navButton(n, true))}
      </nav>

      <div className="flex flex-1">
        <aside className="hidden w-[12.5rem] shrink-0 bg-ds-hosp-navy px-[0.5rem] py-[0.9rem] md:block">
          <nav className="sticky top-[4.6rem] space-y-[0.35rem]">{nav.map((n) => navButton(n, false))}</nav>
        </aside>
        <main className="min-w-0 flex-1 p-[0.75rem] md:p-[0.9rem]">{children}</main>
      </div>
      <Footer compact />
    </div>
  );
}
