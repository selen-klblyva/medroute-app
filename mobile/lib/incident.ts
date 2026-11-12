/** Incident types + pure helpers shared by the citizen request screens. */
export type Route = { points: [number, number][]; distance_km: number; eta_min: number; traffic?: string; to?: string; jam?: boolean };
export type Position = { lat: number; lng: number; progress: number; eta_remaining_min: number | null; phase: string; arrived?: boolean };
export type Candidate = { id: number; code?: string; name?: string; distance_km?: number; eta_min?: number; reasons?: string[] };

export type Incident = {
  id: number;
  code: string;
  status: string;
  priority: string;
  symptoms: string[];
  address: string;
  lat: number;
  lng: number;
  created_at: string;
  is_seeded: boolean;
  cancelled_reason: string | null;
  ambulance: { id: number; code: string; type: string; position?: Position; route?: Route | null } | null;
  hospital: { id: number; name: string; district?: string; is_demo: boolean } | null;
  timeline: { id: number; status: string; type: string; timestamp: string }[];
  vitals?: Vitals[];
  preliminary_assessment?: { assessment: string; label: string } | null;
  hospital_assignments?: { hospital_id: number; status: string }[];
  dispatch_decisions?: { kind: string; chosen_id: number; recommended_id?: number | null; override_reason?: string | null; scores: Candidate[] }[];
  eta_to_hospital: { minutes: number; live: boolean; arrived: boolean } | null;
  allowed_transitions: string[];
};

export type Vitals = {
  id: number; bp_sys: number | null; bp_dia: number | null; pulse: number | null;
  spo2: number | null; temp: number | null; assessment: string | null; recorded_at: string;
};

export const FLOW = [
  "CREATED", "DISPATCHED", "EN_ROUTE", "ON_SCENE", "HOSPITAL_PROPOSED",
  "HOSPITAL_CONFIRMED", "TRANSPORTING", "ARRIVED", "HANDED_OVER", "CLOSED",
] as const;

/** Index in the main flow (-1 for CANCELLED). */
export const stageOf = (status: string) => FLOW.indexOf(status as (typeof FLOW)[number]);
export const reached = (inc: Incident, status: string) => stageOf(inc.status) >= stageOf(status);
/** SPEC §4: cancel allowed from CREATED, DISPATCHED, EN_ROUTE. */
export const canCancel = (inc: Incident) => ["CREATED", "DISPATCHED", "EN_ROUTE"].includes(inc.status);

const pad = (n: number) => String(n).padStart(2, "0");
/** Baku time (UTC+4, no DST since 2016) whatever the phone's timezone: canonical 09:41 stays 09:41.
 *  Fixed offset + UTC getters because Hermes' Intl timeZone support is not guaranteed. */
const BAKU_OFFSET_MS = 4 * 60 * 60 * 1000;
const baku = (iso: string) => new Date(new Date(iso).getTime() + BAKU_OFFSET_MS);
export const hhmm = (iso: string) => {
  const d = baku(iso);
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
};
/** Mockup format "10 noyabr 2026, 09:41" (manual: Intl "az" data is not guaranteed on Hermes). */
export const longDate = (iso: string, months: string[], sep = ", ") => {
  const d = baku(iso);
  return `${d.getUTCDate()} ${months[d.getUTCMonth()]} ${d.getUTCFullYear()}${sep}${hhmm(iso)}`;
};
/** AZ decimal comma: 4.0 → "4,0". */
export const dec = (n: number, digits = 1) => n.toFixed(digits).replace(".", ",");

/** First event that reached `status` (live incidents only carry real timestamps). */
export const eventAt = (inc: Incident, status: string) => inc.timeline.find((e) => e.status === status)?.timestamp;

/** Five citizen-facing steps (DESIGN_SYSTEM §4.3). */
export const STEPS = [
  { key: "step.received", status: "CREATED" },
  { key: "step.assigned", status: "DISPATCHED" },
  { key: "step.enroute", status: "EN_ROUTE" },
  { key: "step.onscene", status: "ON_SCENE" },
  { key: "step.hospital", status: "ARRIVED" },
] as const;

export function chosen(inc: Incident, kind: "AMBULANCE" | "HOSPITAL"): Candidate | undefined {
  const decisions = (inc.dispatch_decisions ?? []).filter((d) => d.kind === kind);
  const d = decisions[decisions.length - 1];
  return d?.scores?.find((c) => c.id === d.chosen_id);
}

/** Whole minutes between the first STATUS_CHANGE events reaching `from` and `to` (computed from events). */
export function legMinutes(inc: Incident, from: string, to: string): number | null {
  const first = (st: string) => inc.timeline.find((e) => e.type === "STATUS_CHANGE" && e.status === st)?.timestamp;
  const a = first(from), b = first(to);
  return a && b ? Math.round((Date.parse(b) - Date.parse(a)) / 60000) : null;
}

/** Hospital card is shown only once the dispatcher confirmed it (HOSPITAL_CONFIRMED and later). */
export const hospitalConfirmed = (inc: Incident) => !!inc.hospital && reached(inc, "HOSPITAL_CONFIRMED");
