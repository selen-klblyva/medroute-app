/** Types + pure helpers for the dispatcher dashboard (shapes mirror backend serializers). */
import type { Lang } from "./i18n";
import { BAKU_TZ } from "./config";

export type LatLng = { lat: number; lng: number };
export type Traffic = "light" | "medium" | "heavy" | null;

export type Route = {
  points: [number, number][];
  distance_km: number;
  eta_min: number;
  traffic: Traffic;
  to: "scene" | "hospital" | "parked" | string;
};

export type Position = LatLng & {
  progress: number;
  eta_remaining_min: number | null;
  phase: "idle" | "base" | "to_scene" | "to_hospital" | "parked" | string;
};

export type Ambulance = {
  id: number;
  code: string;
  type: string;
  status: "IDLE" | "BUSY" | "OFFLINE" | string;
  base: LatLng;
  route: Route | null;
  route_started_at: string | null;
  position: Position;
};

export type IncidentSummary = {
  id: number;
  code: string;
  status: string;
  priority: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  patient_name: string | null;
  symptoms: string[];
  address: string;
  lat: number;
  lng: number;
  ambulance: { id: number; code: string; type: string } | null;
  hospital: { id: number; name: string; is_demo: boolean } | null;
  created_at: string;
};

export type IncidentEvent = {
  id: number;
  type: string;
  status: string | null;
  actor_role: string;
  /** Staff name (dispatcher/admin viewers only). */
  actor_name?: string | null;
  timestamp: string;
  payload: Record<string, unknown> | null;
};

export type Sla = {
  name: "call_to_dispatch" | "dispatch_to_scene" | "scene_to_hospital";
  minutes: number | null;
  level: "green" | "yellow" | "red" | null;
  running: boolean;
  yellow_min: number;
  red_min: number;
};

export type Vitals = {
  id: number;
  bp_sys: number | null;
  bp_dia: number | null;
  pulse: number | null;
  spo2: number | null;
  temp: number | null;
  assessment: string | null;
  recorded_at: string;
};

export type RerouteSuggestion = {
  event_id: number;
  ambulance_code: string;
  eta_before_min: number;
  eta_new_min: number;
  alternative: { ambulance_id: number; code: string; eta_min: number; saving_min: number } | null;
};

export type IncidentDetail = IncidentSummary & {
  timeline: IncidentEvent[];
  sla: Sla[];
  vitals: Vitals[];
  hospital_assignments: {
    id: number; hospital_id: number; status: string; hospital_name?: string | null;
    decline_reason?: string | null; created_at?: string; updated_at?: string;
  }[];
  dispatch_decisions?: Decision[];
  durations?: { response_min: number | null; transport_min: number | null; total_min: number | null };
  is_seeded?: boolean;
  district?: string | null;
  patient_sex?: string | null;
  patient_age?: number | null;
  cancelled_reason?: string | null;
  preliminary_assessment?: Assessment | null;
  ambulance: (IncidentSummary["ambulance"] & { position?: Position; route?: Route | null }) | null;
  pending_reroute: RerouteSuggestion | null;
};

export type Decision = {
  id: number; kind: "AMBULANCE" | "HOSPITAL"; recommended_id: number | null; chosen_id: number;
  recommended_label?: string | null; chosen_label?: string | null; followed?: boolean;
  override_reason: string | null; created_at: string; actor_name?: string | null;
  chosen_reasons?: string[]; incident_id?: number; incident_code?: string | null;
  /** Ranking snapshot at decision time. */
  scores: (Partial<AmbulanceCandidate> & { id: number; suitability_pct: number; rank?: number; name?: string; reroute?: boolean })[] | null;
};

export type AmbulanceCandidate = {
  id: number;
  code: string;
  type: string;
  distance_km: number;
  eta_min: number;
  traffic: Traffic;
  crew_ready: boolean;
  suitability_pct: number;
  reasons: string[];
  rank: number;
  recommended: boolean;
};

export type Assessment = {
  assessment: string;
  label: string;
  required_capabilities: string[];
  flags: string[];
  has_vitals: boolean;
};

export type HospitalCandidate = {
  id: number;
  name: string;
  is_demo: boolean;
  capabilities: string[];
  beds_available: number;
  status: "OPEN" | "LIMITED" | "CLOSED";
  eta_min: number;
  distance_km: number;
  acceptance: { status: string; label: string };
  freshness: { minutes_ago: number; level: "green" | "yellow" | "red" };
  missing_capabilities: string[];
  extra_capabilities: string[];
  eligible: boolean;
  suitability_pct: number;
  reasons: string[];
  rank: number;
  recommended: boolean;
};

export type Recommendations = {
  incident_id: number;
  status: string;
  ambulance: {
    recommended_id: number | null;
    recommended_code: string | null;
    candidates: AmbulanceCandidate[];
    stage_open: boolean;
  };
  hospital: {
    locked: boolean;
    stage_open: boolean;
    preliminary_assessment: Assessment;
    required_capabilities?: string[];
    recommended_id?: number | null;
    fastest_id?: number | null;
    most_specialized_id?: number | null;
    candidates?: HospitalCandidate[];
  };
};

export type Stats = {
  active_calls: number;
  active_calls_delta: number;
  ambulances_en_route: number;
  ambulances_en_route_delta: number;
  waiting_patients: number;
  avg_eta_min: number | null;
  avg_eta_delta_min: number | null;
  window_min: number;
};

export const FINISHED = new Set(["HANDED_OVER", "CLOSED", "CANCELLED"]);
/** Capability that defines the specialty column (the rest are "equipment"). */
export const SPECIALTY_CAPS = new Set(["cardiology"]);

/** Number with the locale decimal separator (az: "8,4"; en: "8.4"). Integers stay integers. */
export function fmtNum(n: number, lang: Lang, digits = 1): string {
  const fixed = Number.isInteger(n) ? String(n) : n.toFixed(digits);
  return lang === "az" ? fixed.replace(".", ",") : fixed;
}

/** Always one decimal ("2,0 km", "8,4 dəq"), as in the mockup. */
export function fmt1(n: number, lang: Lang): string {
  const s = n.toFixed(1);
  return lang === "az" ? s.replace(".", ",") : s;
}

export function fmtClock(iso: string | null | undefined, lang: Lang): string {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString(lang === "az" ? "az-Latn-AZ" : "en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: BAKU_TZ,
  });
}

export function firstEvent(events: IncidentEvent[], status: string): IncidentEvent | undefined {
  return events.find((e) => e.type === "STATUS_CHANGE" && e.status === status);
}

export function capitalize(s: string): string {
  return s ? s.charAt(0).toLocaleUpperCase("az") + s.slice(1) : s;
}

export type FitLevel = "high" | "mid" | "low";
export function fitLevel(pct: number): FitLevel {
  return pct >= 80 ? "high" : pct >= 60 ? "mid" : "low";
}
