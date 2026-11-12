"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Footer from "@/components/ui/Footer";
import LanguageSwitch from "@/components/ui/LanguageSwitch";
import { Logo } from "@/components/ui/Logo";
import { login } from "@/lib/api";
import { DEMO_ACCOUNTS, type DemoRole } from "@/lib/config";
import { useI18n } from "@/lib/i18n";

const ROLES: { role: DemoRole; icon: string }[] = [
  { role: "dispatcher", icon: "🎧" },
  { role: "hospital", icon: "🏥" },
  { role: "crew", icon: "🚑" },
  { role: "admin", icon: "🛡️" },
];

export default function LoginPage() {
  const { t } = useI18n();
  const router = useRouter();
  const [busy, setBusy] = useState<DemoRole | null>(null);
  const [error, setError] = useState<string | null>(null);

  const signIn = async (role: DemoRole) => {
    const acc = DEMO_ACCOUNTS[role];
    setError(null);
    if (!acc.password) {
      setError(t("login.noPassword"));
      return;
    }
    setBusy(role);
    try {
      await login(acc.email, acc.password);
      router.push(acc.home);
    } catch (e) {
      setError(t("login.error", { msg: e instanceof Error ? e.message : String(e) }));
      setBusy(null);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-b from-primary-soft via-white to-surface">
      <div className="flex justify-end p-4">
        <LanguageSwitch />
      </div>
      <main className="flex flex-1 items-center justify-center px-4 pb-10">
        <div className="w-full max-w-md rounded-card bg-white p-8 shadow-card">
          <div className="mb-6 flex flex-col items-center text-center">
            <Logo className="h-12" />
            <p className="mt-2 text-sm text-ink-muted">{t("app.tagline")}</p>
          </div>
          <h2 className="text-xl font-bold">{t("login.title")}</h2>
          <p className="mb-4 text-sm text-ink-muted">{t("login.subtitle")}</p>
          <div className="space-y-3">
            {ROLES.map(({ role, icon }) => (
              <button
                key={role}
                type="button"
                data-testid={`login-${role}`}
                disabled={busy !== null}
                onClick={() => signIn(role)}
                className="flex w-full items-center gap-3 rounded-card border border-line bg-white p-3 text-left transition hover:border-primary-line hover:bg-primary-soft disabled:opacity-60"
              >
                <span aria-hidden className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-soft text-xl">
                  {icon}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{t(`login.as.${role}`)}</span>
                  <span className="block text-xs text-ink-muted">{t(`login.desc.${role}`)}</span>
                </span>
                <span aria-hidden className="text-sm text-ink-faint">{busy === role ? t("login.loading") : "›"}</span>
              </button>
            ))}
          </div>
          {error && (
            <p role="alert" className="mt-4 rounded-btn bg-primary-soft px-3 py-2 text-sm text-primary">
              {error}
            </p>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
