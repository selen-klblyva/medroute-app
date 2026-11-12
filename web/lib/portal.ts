/** Types + helpers shared by the hospital portal and the crew panel (shapes mirror backend). */
import { fmtNum, type Assessment, type IncidentDetail, type Vitals } from "./dispatcher";
import type { Lang } from "./i18n";
import type { TKey } from "./i18n/az";

export const CAPABILITIES = ["oxygen", "monitoring", "ECG", "resuscitation", "cardiology", "angiography"] as const;
export type Capability = (typeof CAPABILITIES)[number];
export const CHECKLIST_ITEMS = ["bed_reserved", "cardiology_notified", "equipment_ready"] as const;
export type ChecklistItem = (typeof CHECKLIST_ITEMS)[number];
export const HOSPITAL_STATUSES = ["OPEN", "LIMITED", "CLOSED"] as const;
export type HospitalStatus = (typeof HOSPITAL_STATUSES)[number];

/** Crew field steps in order. HANDED_OVER is hospital-side (shown only if the role may set it). */
export const CREW_STEPS = ["EN_ROUTE", "ON_SCENE", "TRANSPORTING", "ARRIVED", "HANDED_OVER"] as const;
export const STATUS_ORDER = [
  "CREATED", "DISPATCHED", "EN_ROUTE", "ON_SCENE", "HOSPITAL_PROPOSED", "HOSPITAL_CONFIRMED",
  "TRANSPORTING", "ARRIVED", "HANDED_OVER", "CLOSED",
];
/** Statuses in which the crew records vitals (backend VITALS_STATUSES). */
export const VITALS_STATUSES = new Set(["ON_SCENE", "HOSPITAL_PROPOSED", "HOSPITAL_CONFIRMED", "TRANSPORTING", "ARRIVED"]);
/** Canonical symptom chips (SPEC §6 + engine rules). Keys are the stored values. */
export const SYMPTOM_CHIPS = ["sinə ağrısı", "nəfəs çətinliyi", "ümumi halsızlıq", "huşun itirilməsi", "travma", "ürəkdöyünmə"];

export type Freshness = { updated_at: string; minutes_ago: number; level: "green" | "yellow" | "red" };

export type HospitalInfo = {
  id: number;
  name: string;
  district: string;
  capabilities: Capability[];
  beds_available: number;
  resus_beds: number;
  status: HospitalStatus;
  is_demo: boolean;
  freshness: Freshness;
};

export type ChecklistEntry = { done: boolean; at: string | null };

export type PortalCase = IncidentDetail & {
  patient_sex: "male" | "female" | null;
  patient_age: number | null;
  preliminary_assessment: Assessment | null;
  eta_to_hospital: { minutes: number; live: boolean; arrived: boolean } | null;
  portal: {
    state: "incoming" | "accepted" | "declined" | "handed_over";
    accepted_at: string | null;
    assignment_status: string | null;
    decline_reason: string | null;
    checklist: Partial<Record<ChecklistItem, ChecklistEntry>>;
    can_decline: boolean;
    can_hand_over: boolean;
  };
};

export type HospitalDashboard = {
  hospital: HospitalInfo;
  stats: { avg_arrival_to_handover_min: number | null; sample_count: number };
  incoming_count: number;
  cases: PortalCase[];
  handed_over: { id: number; code: string; status: string }[];
};

export type CrewIncident = IncidentDetail & {
  patient_sex: "male" | "female" | null;
  patient_age: number | null;
  address_details: Record<string, string>;
  allowed_transitions: string[];
  settable_statuses: string[];
  medical_profile_consent?: boolean;
  preliminary_assessment: Assessment | null;
};

export type MedicalProfile = {
  blood_type: string | null;
  allergies: string | null;
  chronic_conditions: string | null;
  emergency_contact: string | null;
};

export type ChipTone = "plain" | "red" | "amber";

/** Vital sign chips with abnormal-value tones (same thresholds as the dispatcher chips). */
export function vitalChips(v: Vitals, tt: (k: TKey) => string, lang: Lang): { key: string; text: string; tone: ChipTone }[] {
  const out: { key: string; text: string; tone: ChipTone }[] = [];
  if (v.bp_sys != null && v.bp_dia != null)
    out.push({ key: "bp", text: `${tt("dsp.vital.bp")}: ${v.bp_sys}/${v.bp_dia} mmHg`, tone: v.bp_sys >= 140 || v.bp_dia >= 90 ? "red" : "plain" });
  if (v.pulse != null)
    out.push({ key: "pulse", text: `${tt("dsp.vital.pulse")}: ${v.pulse}${tt("dsp.vital.perMin")}`, tone: v.pulse > 100 || v.pulse < 50 ? "red" : "plain" });
  if (v.spo2 != null)
    out.push({ key: "spo2", text: `${tt("dsp.vital.spo2")}: ${v.spo2}%`, tone: v.spo2 < 90 ? "red" : v.spo2 < 95 ? "amber" : "plain" });
  if (v.temp != null)
    out.push({ key: "temp", text: `${tt("dsp.vital.temp")}: ${fmtNum(v.temp, lang)}°C`, tone: v.temp >= 38 ? "red" : "plain" });
  return out;
}

export const CHIP_TONE: Record<ChipTone, string> = {
  plain: "bg-ds-subtle text-ds-body border-ds-border",
  red: "bg-ds-red-50 text-ds-on-red border-ds-red-200",
  amber: "bg-ds-amber-chip text-ds-amber-fg border-ds-amber-bg",
};

/** "mm:ss" for a minutes value (ETA countdown). */
export function fmtCountdown(minutes: number): string {
  const total = Math.max(0, Math.round(minutes * 60));
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export const FRESH_TONE: Record<Freshness["level"], string> = {
  green: "text-ds-pill-fg",
  yellow: "text-ds-amber-fg",
  red: "text-ds-heavy",
};
