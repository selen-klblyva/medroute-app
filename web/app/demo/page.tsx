"use client";

/* eslint-disable @next/next/no-img-element */
import {
  Ban, Check, Clock, ExternalLink, FlaskConical, Loader, Play, PhoneCall, RotateCcw, SkipForward, Square, TrafficCone,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { card, CardHeader } from "@/components/incident/ui";
import Footer from "@/components/ui/Footer";
import ConnectionBadge from "@/components/ui/ConnectionBadge";
import LanguageSwitch from "@/components/ui/LanguageSwitch";
import { ApiError, apiFetch, requestToken } from "@/lib/api";
import { DEMO_ACCOUNTS, POLL_MS } from "@/lib/config";
import { useI18n } from "@/lib/i18n";
import type { TKey } from "@/lib/i18n/az";

type StepState = "done" | "current" | "skipped" | "pending";
type DemoState = {
  incident: { id: number; code: string; status: string; ambulance_code: string | null } | null;
  auto_play: { running: boolean; step: string | null; error: string | null; incident_id: number | null };
  stale_hospitals: { id: number; name: string; level: "yellow" | "red"; minutes_ago: number }[];
  pending_reroute: boolean;
  steps: { key: string; owner: "demo" | "dispatcher" | "field"; state: StepState }[];
  current_step: string | null;
  next_field_action: string | null;
  waiting_for: "dispatcher" | null;
};

// Per-tab admin session: the presenter keeps /dispatcher logged in as the dispatcher in another tab.
const TOKEN_KEY = "medroute.demo.token";

type ActionKey = "reset" | "newCall" | "traffic" | "stale" | "decline" | "auto" | "autoStop" | "step";
const ACTIONS: Record<ActionKey, { path: string; method: "POST" | "DELETE" }> = {
  reset: { path: "/demo/reset", method: "POST" },
  newCall: { path: "/demo/new-incident", method: "POST" },
  traffic: { path: "/demo/traffic-jam", method: "POST" },
  stale: { path: "/demo/stale-hospital", method: "POST" },
  decline: { path: "/demo/hospital-decline", method: "POST" },
  auto: { path: "/demo/auto-play", method: "POST" },
  autoStop: { path: "/demo/auto-play", method: "DELETE" },
  step: { path: "/demo/step", method: "POST" },
};

const OWNER_PILL: Record<string, string> = {
  demo: "bg-ds-amber-bg text-ds-amber-fg",
  dispatcher: "bg-ds-red-100 text-ds-on-red",
  field: "bg-ds-green-50 text-ds-pill-fg",
};

/** Hidden /demo (admin): demo controls + the DEMO_SCRIPT.md step indicator. No dispatcher decisions here (R1). */
export default function DemoPage() {
  const { t, tx } = useI18n();
  const [authError, setAuthError] = useState<string | null>(null);
  const [state, setState] = useState<DemoState | null>(null);
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState<ActionKey | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const tokenRef = useRef<string | null>(null);

  /** Admin session for this tab. `silent`: a transient failure (e.g. mid-reset) just retries next tick. */
  const signIn = useCallback(async (silent: boolean) => {
    const acc = DEMO_ACCOUNTS.admin;
    if (!acc.password) {
      setAuthError(t("demo.noPassword"));
      return;
    }
    try {
      const { access_token } = await requestToken(acc.email, acc.password);
      sessionStorage.setItem(TOKEN_KEY, access_token);
      tokenRef.current = access_token;
      setAuthError(null);
    } catch (e) {
      if (!silent) setAuthError(t("login.error", { msg: e instanceof Error ? e.message : String(e) }));
    }
  }, [t]);

  const load = useCallback(async () => {
    if (!tokenRef.current) {
      await signIn(true);
      if (!tokenRef.current) return;
    }
    try {
      setState(await apiFetch<DemoState>("/demo/state", {}, tokenRef.current));
      setOffline(false);
    } catch (e) {
      setOffline(!(e instanceof ApiError)); // network down -> badge; polling keeps retrying
      // 401 also happens for a moment during Reset (users are re-seeded): drop the token, re-login next tick.
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
        sessionStorage.removeItem(TOKEN_KEY);
        tokenRef.current = null;
      }
    }
  }, [signIn]);

  useEffect(() => {
    let alive = true;
    (async () => {
      tokenRef.current = sessionStorage.getItem(TOKEN_KEY);
      if (!tokenRef.current) await signIn(false);
      if (alive) void load();
    })();
    const id = setInterval(load, POLL_MS); // R7: polling, no WebSocket
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [signIn, load]);

  const run = async (key: ActionKey) => {
    setBusy(key);
    setMsg(null);
    const label = t(key === "autoStop" ? "demo.autoStop" : (`demo.${key}` as TKey));
    try {
      await apiFetch(ACTIONS[key].path, { method: ACTIONS[key].method, body: "{}" }, tokenRef.current);
      setMsg({ ok: true, text: t("demo.ok", { action: label }) });
    } catch (e) {
      setMsg({ ok: false, text: t("demo.err", { action: label, msg: e instanceof Error ? e.message : String(e) }) });
    } finally {
      setBusy(null);
      void load();
    }
  };

  const inc = state?.incident ?? null;
  const status = inc?.status ?? "";
  const auto = state?.auto_play;
  const enabled: Record<ActionKey, boolean> = {
    reset: true,
    newCall: true,
    traffic: ["DISPATCHED", "EN_ROUTE"].includes(status) && !state?.pending_reroute,
    stale: true,
    decline: status === "HOSPITAL_PROPOSED",
    auto: !auto?.running,
    autoStop: Boolean(auto?.running),
    step: Boolean(state?.next_field_action),
  };

  const controls: { key: ActionKey; icon: typeof Play; tone: string }[] = [
    { key: "reset", icon: RotateCcw, tone: "border border-ds-border bg-white text-ds-ink" },
    { key: "newCall", icon: PhoneCall, tone: "bg-ds-red-btn text-white shadow-ds-red" },
    { key: "traffic", icon: TrafficCone, tone: "border border-[#EBCF8F] bg-ds-amber-bg text-ds-amber-fg" },
    { key: "stale", icon: Clock, tone: "border border-ds-red-200 bg-ds-red-100 text-ds-on-red" },
    { key: "decline", icon: Ban, tone: "border-[1.5px] border-ds-red bg-white text-ds-red" },
    { key: "auto", icon: Play, tone: "bg-ds-teal-pill text-white shadow-ds-green" },
  ];

  const screens = [
    { href: "/dispatcher", label: t("demo.open.dispatcher") },
    { href: "/hospital", label: t("demo.open.hospital") },
    { href: "/city", label: t("demo.open.city") },
    ...(inc ? [{ href: `/incidents/${inc.id}`, label: `${t("demo.open.audit")} · ${inc.code}` }] : []),
  ];

  return (
    <div className="flex min-h-screen flex-col bg-ds-page text-ds-body">
      <header className="flex h-[3.875rem] shrink-0 items-center border-b border-ds-border bg-white pr-[1rem] shadow-[0_1px_3px_rgba(11,21,35,.05)]">
        <div className="flex w-[8.75rem] shrink-0 items-center justify-center">
          <img src="/design/logo.png" alt="MedRoute" className="h-[1.6rem] w-auto" />
        </div>
        <span aria-hidden className="mx-[0.75rem] h-[1.75rem] w-px bg-ds-border" />
        <h1 className="text-[1.375rem] font-bold tracking-[-0.01em] text-ds-ink">{t("demo.title")}</h1>
        <span className="ml-[0.75rem] flex items-center gap-[0.3rem] rounded-full bg-ds-amber-bg px-[0.6rem] py-[0.2rem] text-[0.62rem] font-semibold text-ds-amber-fg">
          <FlaskConical className="h-[0.8rem] w-[0.8rem]" /> {t("demo.hidden")}
        </span>
        <div className="ml-auto flex items-center gap-[0.5rem]"><ConnectionBadge reconnecting={offline} /><LanguageSwitch /></div>
      </header>

      <main className="flex-1 bg-ds-dispatcher p-[0.75rem]" data-testid="demo-page">
        {authError ? (
          <p role="alert" className="rounded-ds-card border border-ds-red-200 bg-ds-red-100 p-[1rem] text-[0.75rem] text-ds-on-red">{authError}</p>
        ) : !state ? (
          <div className="grid grid-cols-[58fr_42fr] gap-[0.75rem]" aria-label={t("demo.signingIn")} data-testid="demo-loading">
            <div className="h-[22rem] animate-pulse rounded-ds-card bg-white/80 shadow-ds-card" />
            <div className="h-[22rem] animate-pulse rounded-ds-card bg-white/80 shadow-ds-card" />
          </div>
        ) : (
          <div className="grid grid-cols-[58fr_42fr] items-start gap-[0.75rem]">
            <div className="flex flex-col gap-[0.75rem]">
              {/* Live incident strip */}
              <section className={`${card} flex items-center gap-[0.75rem]`} data-testid="demo-incident">
                <span className="flex h-[2.2rem] w-[2.2rem] items-center justify-center rounded-ds-card bg-ds-red-icon text-ds-red">
                  <PhoneCall className="h-[1.1rem] w-[1.1rem]" strokeWidth={1.8} />
                </span>
                {inc ? (
                  <div className="min-w-0 leading-tight">
                    <div className="text-[0.56rem] font-medium text-ds-muted">{t("demo.incident")}</div>
                    <div className="flex items-center gap-[0.4rem]">
                      <span className="text-[0.95rem] font-bold text-ds-ink">{inc.code}</span>
                      <span className="rounded-full bg-ds-blue-bg px-[0.45rem] py-[0.05rem] text-[0.6rem] font-semibold text-ds-blue-fg" data-testid="demo-status">{tx("status", inc.status)}</span>
                      {inc.ambulance_code && <span className="rounded-ds-chip bg-ds-teal px-[0.35rem] text-[0.6rem] font-semibold text-white">{inc.ambulance_code}</span>}
                    </div>
                  </div>
                ) : (
                  <span className="text-[0.7rem] text-ds-muted">{t("demo.noIncident")}</span>
                )}
                {state.stale_hospitals.length > 0 && (
                  <div className="ml-auto flex flex-col items-end gap-[0.15rem]">
                    <span className="text-[0.5rem] font-medium text-ds-muted">{t("demo.staleList")}</span>
                    {state.stale_hospitals.map((h) => (
                      <span key={h.id} className={`rounded-full px-[0.4rem] text-[0.56rem] font-semibold ${h.level === "red" ? "bg-ds-red text-white" : "bg-ds-amber-bg text-ds-amber-fg"}`}>
                        {h.name}: {Math.round(h.minutes_ago)} {t("dsp.min")}
                      </span>
                    ))}
                  </div>
                )}
              </section>

              {/* Next field step (crew / hospital only) */}
              <section className={card}>
                <button
                  type="button"
                  data-testid="demo-step"
                  disabled={!enabled.step || busy !== null}
                  onClick={() => run("step")}
                  className="flex w-full items-center justify-center gap-[0.6rem] rounded-ds-card bg-ds-green-confirm py-[0.75rem] text-[1rem] font-semibold text-white shadow-ds-green transition enabled:hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busy === "step" ? <Loader className="h-[1.1rem] w-[1.1rem] animate-spin" /> : <SkipForward className="h-[1.2rem] w-[1.2rem]" strokeWidth={2.2} />}
                  {t("demo.step")}
                </button>
                <p className="mt-[0.4rem] text-center text-[0.62rem] font-medium" data-testid="demo-step-hint">
                  {state.next_field_action ? (
                    <span className="text-ds-body">{t("demo.step.desc", { action: t(`demo.field.${state.next_field_action}` as TKey) })}</span>
                  ) : state.waiting_for === "dispatcher" ? (
                    <span className="text-ds-on-red">{t("demo.step.wait")}</span>
                  ) : (
                    <span className="text-ds-muted">{t("demo.step.none")}</span>
                  )}
                </p>
              </section>

              {/* Controls */}
              <section className={card}>
                <CardHeader icon={FlaskConical} title={t("demo.controls")} sub={t("demo.controlsSub")} />
                <div className="grid grid-cols-3 gap-[0.5rem]">
                  {controls.map(({ key, icon: Icon, tone }) => {
                    const isAuto = key === "auto";
                    const k: ActionKey = isAuto && auto?.running ? "autoStop" : key;
                    return (
                      <button
                        key={key}
                        type="button"
                        data-testid={`demo-${key}`}
                        disabled={!enabled[k] || busy !== null}
                        onClick={() => run(k)}
                        className={`flex min-h-[4.6rem] flex-col items-start gap-[0.2rem] rounded-ds-card px-[0.6rem] py-[0.5rem] text-left transition enabled:hover:brightness-[1.03] disabled:cursor-not-allowed disabled:opacity-45 ${tone}`}
                      >
                        <span className="flex items-center gap-[0.35rem] text-[0.75rem] font-bold">
                          {busy === k ? <Loader className="h-[0.95rem] w-[0.95rem] animate-spin" /> : isAuto && auto?.running ? <Square className="h-[0.95rem] w-[0.95rem]" /> : <Icon className="h-[0.95rem] w-[0.95rem]" strokeWidth={2} />}
                          {isAuto && auto?.running ? t("demo.autoStop") : t(`demo.${key}` as TKey)}
                        </span>
                        <span className="text-[0.56rem] font-medium leading-snug opacity-85">
                          {isAuto && auto?.running ? t("demo.autoRunning", { step: auto.step ? tx("status", auto.step) : "…" }) : t(`demo.${key}.desc` as TKey)}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {msg && (
                  <p role="status" data-testid="demo-msg" className={`mt-[0.5rem] rounded-ds-panel px-[0.6rem] py-[0.3rem] text-[0.62rem] font-medium ${msg.ok ? "bg-ds-green-50 text-ds-pill-fg" : "bg-ds-red-100 text-ds-on-red"}`}>
                    {msg.text}
                  </p>
                )}
              </section>

              {/* Screens */}
              <section className={`${card} flex flex-wrap items-center gap-[0.4rem]`}>
                <span className="mr-[0.25rem] text-[0.66rem] font-bold text-ds-ink">{t("demo.screens")}</span>
                {screens.map((s) => (
                  <a key={s.href} href={s.href} target="_blank" rel="noreferrer" className="flex items-center gap-[0.25rem] rounded-full border border-ds-border bg-white px-[0.6rem] py-[0.2rem] text-[0.62rem] font-semibold text-ds-body hover:text-ds-ink">
                    {s.label} <ExternalLink className="h-[0.7rem] w-[0.7rem]" />
                  </a>
                ))}
              </section>
            </div>

            {/* Script step indicator (04 vertical timeline style) */}
            <section className={card} data-testid="demo-script">
              <CardHeader icon={Play} title={t("demo.script")} sub={t("demo.scriptSub")} />
              <ol>
                {state.steps.map((s, i) => (
                  <li key={s.key} className="relative flex gap-[0.55rem] pb-[0.45rem] last:pb-0" data-testid={`script-${s.key}`} data-state={s.state}>
                    {i < state.steps.length - 1 && <span aria-hidden className={`absolute left-[0.7rem] top-[1.5rem] h-[calc(100%-1.3rem)] w-[2px] ${s.state === "done" ? "bg-ds-pill-bg" : "bg-ds-divider"}`} />}
                    <span
                      className={`relative z-[1] flex h-[1.4rem] w-[1.4rem] shrink-0 items-center justify-center rounded-full text-[0.62rem] font-bold transition-colors ${
                        s.state === "done" ? "bg-ds-green text-white"
                        : s.state === "current" ? "border-[2.5px] border-ds-red bg-white text-ds-red"
                        : s.state === "skipped" ? "border border-dashed border-ds-faint bg-white text-ds-faint"
                        : "border-[1.5px] border-ds-faint bg-white text-ds-faint"
                      }`}
                    >
                      {s.state === "done" ? <Check className="h-[0.8rem] w-[0.8rem]" strokeWidth={3.2} /> : i + 1}
                    </span>
                    <div className={`flex min-w-0 flex-1 items-center gap-[0.4rem] rounded-ds-panel px-[0.5rem] py-[0.3rem] transition-colors ${s.state === "current" ? "border border-ds-red-200 bg-ds-red-50" : ""}`}>
                      <span className={`min-w-0 flex-1 text-[0.7rem] ${s.state === "current" ? "font-bold text-ds-ink" : s.state === "done" ? "font-medium text-ds-body" : "text-ds-muted"}`}>
                        {t(`demo.s.${s.key}` as TKey)}
                      </span>
                      <span className={`whitespace-nowrap rounded-full px-[0.35rem] text-[0.5rem] font-semibold ${OWNER_PILL[s.owner]}`}>{t(`demo.owner.${s.owner}` as TKey)}</span>
                      {s.state !== "pending" && (
                        <span className={`w-[4.2rem] text-right text-[0.52rem] font-semibold ${s.state === "current" ? "text-ds-red" : "text-ds-muted"}`}>
                          {t(`demo.state.${s.state}` as TKey)}
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
              {auto?.error && <p className="mt-[0.4rem] text-[0.56rem] text-ds-on-red">{auto.error}</p>}
            </section>
          </div>
        )}
      </main>
      <Footer compact />
    </div>
  );
}
