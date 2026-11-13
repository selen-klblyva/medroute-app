"use client";

import { Ambulance, Building2, ClipboardList, FileHeart, HeartPulse, Lock, MapPin, ShieldCheck, User } from "lucide-react";
import { useEffect, useState } from "react";
import StatusSteps from "@/components/crew/StatusSteps";
import VitalsForm from "@/components/crew/VitalsForm";
import PortalShell, { type PortalNavItem } from "@/components/portal/PortalShell";
import { ApiError, apiFetch } from "@/lib/api";
import { capitalize, FINISHED, type IncidentSummary } from "@/lib/dispatcher";
import { useI18n } from "@/lib/i18n";
import type { TKey } from "@/lib/i18n/az";
import type { CrewIncident, MedicalProfile } from "@/lib/portal";
import { usePolling, useSessionExpiredRedirect } from "@/lib/usePolling";
import ConnectionBadge from "@/components/ui/ConnectionBadge";

const ADDRESS_KEYS = ["bina", "giriş", "mərtəbə", "mənzil", "domofon", "orientir"];

/** /crew — crew panel (no mockup: reuses 04 tokens, mobile-first). Polls 1.5 s. */
export default function CrewPage() {
  const { t, tx } = useI18n();
  const list = usePolling<IncidentSummary[]>("/incidents");
  const [pinned, setPinned] = useState<number | null>(null);
  const [active, setActive] = useState("#assignment");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Current assignment = the active incident of this ambulance; a just-finished one stays visible.
  const current = list.data?.find((i) => !FINISHED.has(i.status)) ?? list.data?.find((i) => i.id === pinned) ?? null;
  useEffect(() => {
    if (current && current.id !== pinned) setPinned(current.id);
  }, [current, pinned]);

  // profile=false: polling never reads the medical profile; it is fetched explicitly (logged once).
  const detail = usePolling<CrewIncident>(current ? `/incidents/${current.id}?profile=false` : null);
  useSessionExpiredRedirect(list.errorStatus, detail.errorStatus);
  const inc = detail.data && current && detail.data.id === current.id ? detail.data : null;

  const act = async (path: string, body: unknown) => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(path, { method: "POST", body: JSON.stringify(body) });
      detail.refresh();
      list.refresh();
      return true;
    } catch (e) {
      setError(t("pt.error", { msg: e instanceof ApiError ? e.message : String(e) }));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const nav: PortalNavItem[] = [
    { key: "cr.nav.assignment", icon: ClipboardList, href: "#assignment" },
    { key: "cr.nav.vitals", icon: HeartPulse, href: "#vitals" },
    { key: "cr.nav.profile", icon: FileHeart, href: "#profile" },
  ];

  const offline = list.reconnecting || detail.reconnecting;
  const pill = (
    <>
    <ConnectionBadge reconnecting={offline} expired={list.errorStatus === 401} />
    <span className="flex items-center gap-[0.3rem] rounded-full bg-ds-red-50 px-[0.6rem] py-[0.22rem] text-[0.72rem] font-bold tabular-nums text-ds-red lg:text-[0.656rem]" data-testid="crew-ambulance">
      <Ambulance className="h-[0.9rem] w-[0.9rem]" /> {inc?.ambulance?.code ?? current?.ambulance?.code ?? "—"}
    </span>
    </>
  );

  return (
    <PortalShell role="crew" titleKey="cr.title" userKey="cr.user" userSubKey="app.name" nav={nav} active={active} onNavigate={setActive} pill={pill}>
      <div className="mx-auto max-w-[64rem] space-y-[0.75rem]">
        {error && (
          <div role="alert" className="rounded-ds-panel border border-ds-red-200 bg-ds-red-50 px-[0.75rem] py-[0.45rem] text-[0.85rem] text-ds-on-red lg:text-[0.7rem]">
            {error}
          </div>
        )}
        {!list.data ? (
          <div className="h-[10rem] animate-pulse rounded-ds-card bg-white shadow-ds-card" />
        ) : !current ? (
          <div className="rounded-ds-card border border-dashed border-ds-border bg-white px-[1rem] py-[1.5rem] text-center" data-testid="no-assignment">
            <div className="text-[1rem] font-semibold text-ds-ink lg:text-[0.85rem]">{t("cr.noAssignment")}</div>
            <div className="mt-[0.25rem] text-[0.82rem] text-ds-muted lg:text-[0.66rem]">{t("cr.noAssignmentHint")}</div>
          </div>
        ) : !inc ? (
          <div className="h-[10rem] animate-pulse rounded-ds-card bg-white shadow-ds-card" />
        ) : (
          <>
            {/* (1) assigned incident card (03 incident card style) */}
            <section id="assignment" className="scroll-mt-[7rem] overflow-hidden rounded-ds-card border border-ds-border bg-white shadow-ds-card" data-testid="assignment">
              <div className="flex flex-wrap items-center gap-x-[0.6rem] gap-y-[0.25rem] bg-ds-red-100 px-[0.85rem] py-[0.55rem]">
                <h2 className="text-[1.05rem] font-bold tabular-nums text-ds-ink lg:text-[0.88rem]">{inc.code}</h2>
                <span className="rounded-full bg-ds-red-200 px-[0.55rem] py-[0.12rem] text-[0.72rem] font-semibold text-ds-on-red lg:text-[0.62rem]">
                  {tx("hp.priority", inc.priority)}
                </span>
                <span className="ml-auto rounded-full bg-ds-blue-bg px-[0.55rem] py-[0.12rem] text-[0.72rem] font-semibold text-ds-blue-fg lg:text-[0.62rem]" data-testid="crew-status">
                  {tx("status", inc.status)}
                </span>
              </div>
              <div className="grid gap-[0.55rem] p-[0.85rem] text-[0.92rem] lg:grid-cols-2 lg:text-[0.72rem]">
                <Field icon={MapPin} label={t("cr.address")}>
                  <div className="font-semibold text-ds-ink">{inc.address}</div>
                  {ADDRESS_KEYS.some((k) => inc.address_details?.[k]) && (
                    <div className="mt-[0.25rem] flex flex-wrap gap-[0.3rem]">
                      {ADDRESS_KEYS.filter((k) => inc.address_details?.[k]).map((k) => (
                        <span key={k} className="rounded-ds-chip bg-ds-subtle px-[0.4rem] py-[0.1rem] text-[0.78rem] lg:text-[0.62rem]">
                          <span className="text-ds-muted">{t(`cr.addr.${k}` as TKey)}:</span> {inc.address_details[k]}
                        </span>
                      ))}
                    </div>
                  )}
                </Field>
                <Field icon={User} label={t("hp.patient")}>
                  <span className="font-semibold text-ds-ink" data-testid="crew-patient">
                    {inc.patient_sex ? capitalize(tx("pt.sex", inc.patient_sex)) : "—"}
                    {inc.patient_age != null && `, ${t("pt.age", { n: inc.patient_age })}`}
                  </span>
                  <div className="text-ds-body">{capitalize(inc.symptoms.map((s) => tx("sym", s)).join(", "))}</div>
                </Field>
                <Field icon={Building2} label={t("cr.hospital")}>
                  {inc.hospital && ["HOSPITAL_CONFIRMED", "TRANSPORTING", "ARRIVED", "HANDED_OVER", "CLOSED"].includes(inc.status) ? (
                    <span className="font-semibold text-ds-ink">
                      {inc.hospital.name} <span className="ml-[0.2rem] rounded-[0.25rem] bg-ds-red px-[0.25rem] text-[0.6rem] font-bold text-white">DEMO</span>
                    </span>
                  ) : (
                    <span className="text-ds-muted">{t("cr.hospitalPending")}</span>
                  )}
                </Field>
              </div>
            </section>

            {/* (2) status buttons */}
            <StatusSteps inc={inc} busy={busy} onStep={(s) => act(`/incidents/${inc.id}/status`, { status: s })} />

            <div className="grid gap-[0.75rem] lg:grid-cols-[1.4fr_1fr]">
              {/* (3) vitals form */}
              <VitalsForm inc={inc} busy={busy} onSubmit={(body) => act(`/incidents/${inc.id}/vitals`, body)} />
              <ProfileCard inc={inc} />
            </div>
          </>
        )}
      </div>
    </PortalShell>
  );
}

function Field({ icon: Icon, label, children }: { icon: typeof User; label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-[0.55rem]">
      <span className="flex h-[2rem] w-[2rem] shrink-0 items-center justify-center rounded-full bg-ds-red-icon text-ds-red">
        <Icon className="h-[1rem] w-[1rem]" strokeWidth={2} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-[0.72rem] font-medium uppercase tracking-wide text-ds-muted lg:text-[0.58rem]">{label}</div>
        {children}
      </div>
    </div>
  );
}

/** R8: medical profile only with consent; fetched on demand so each view writes one access_log row. */
function ProfileCard({ inc }: { inc: CrewIncident }) {
  const { t } = useI18n();
  const [profile, setProfile] = useState<MedicalProfile | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setProfile(undefined);
    setError(null);
  }, [inc.id, inc.medical_profile_consent]);

  const load = async () => {
    try {
      const r = await apiFetch<{ profile: MedicalProfile | null }>(`/incidents/${inc.id}/medical-profile`);
      setProfile(r.profile);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
    }
  };

  const rows: [TKey, string | null][] = profile
    ? [["cr.blood", profile.blood_type], ["cr.allergies", profile.allergies], ["cr.chronic", profile.chronic_conditions], ["cr.contact", profile.emergency_contact]]
    : [];

  return (
    <section id="profile" className="scroll-mt-[7rem] rounded-ds-card border border-ds-border bg-white p-[0.85rem] shadow-ds-card" data-testid="profile-card">
      <h2 className="mb-[0.5rem] text-[1.05rem] font-bold text-ds-ink lg:text-[0.88rem]">{t("cr.nav.profile")}</h2>
      {!inc.medical_profile_consent ? (
        <p className="flex items-start gap-[0.4rem] text-[0.85rem] text-ds-muted lg:text-[0.68rem]" data-testid="profile-no-consent">
          <Lock className="mt-[0.1rem] h-[0.9rem] w-[0.9rem] shrink-0" /> {t("cr.profileNoConsent")}
        </p>
      ) : profile === undefined ? (
        <>
          <button
            type="button"
            data-testid="profile-show"
            onClick={load}
            className="flex w-full items-center justify-center gap-[0.4rem] rounded-ds-panel border-[1.5px] border-ds-teal bg-white px-[0.8rem] py-[0.6rem] text-[0.92rem] font-semibold text-ds-teal lg:text-[0.75rem]"
          >
            <FileHeart className="h-[1rem] w-[1rem]" /> {t("cr.profileShow")}
          </button>
          <p className="mt-[0.35rem] flex items-center gap-[0.3rem] text-[0.75rem] text-ds-muted lg:text-[0.6rem]">
            <ShieldCheck className="h-[0.8rem] w-[0.8rem]" /> {t("cr.profileLogged")}
          </p>
          {error && <p className="mt-[0.3rem] text-[0.78rem] text-ds-on-red lg:text-[0.62rem]">{error}</p>}
        </>
      ) : profile === null ? (
        <p className="text-[0.85rem] text-ds-muted lg:text-[0.68rem]">{t("cr.profileEmpty")}</p>
      ) : (
        <dl className="space-y-[0.3rem] text-[0.9rem] lg:text-[0.72rem]" data-testid="profile-data">
          {rows.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-[0.6rem] border-b border-ds-divider pb-[0.25rem]">
              <dt className="text-ds-muted">{t(k)}</dt>
              <dd className="text-right font-medium text-ds-ink">{v || "—"}</dd>
            </div>
          ))}
          <p className="flex items-center gap-[0.3rem] pt-[0.15rem] text-[0.75rem] text-ds-muted lg:text-[0.6rem]">
            <ShieldCheck className="h-[0.8rem] w-[0.8rem]" /> {t("cr.profileLogged")}
          </p>
        </dl>
      )}
    </section>
  );
}
