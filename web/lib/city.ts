/** Types + helpers for /city (GET /city/overview, GET /city/impact). All data is simulated (SPEC 8.5/8.6). */

export type Freshness = { updated_at: string; minutes_ago: number; level: "green" | "yellow" | "red" };

export type CityHospital = {
  id: number; name: string; district: string; lat: number; lng: number;
  beds_available: number; status: string; is_demo: boolean; freshness: Freshness;
};

export type CityPoint = { lat: number; lng: number; district: string; hour: number; priority: string };

export type DeploymentRec = {
  district: string; incidents: number; window: string; text_az: string; text_en: string;
};

export type CityOverview = {
  simulated: true;
  incident_count: number;
  by_hour: number[];
  by_district: Record<string, number>;
  points: CityPoint[];
  hospital_load_by_district: { district: string; beds_available: number; hospitals: CityHospital[] }[];
  deployment_recommendations: DeploymentRec[];
};

export type ImpactAssumptions = {
  classic_call_to_dispatch_min: number;
  classic_hospital_search_min: number;
  classic_handover_min: number;
  medroute_handover_min: number;
  incidents_per_day: number;
};

type Breakdown = { call_to_dispatch_min: number; hospital_search_min: number; handover_min: number; total_min: number };

export type Impact = {
  simulated: true;
  assumptions: ImpactAssumptions;
  classic: Breakdown;
  medroute: Breakdown;
  saved_min_per_incident: number;
  saved_hours_per_day: number;
  sample_size: number;
};

/** Backend defaults (backend/app/routers/city.py). */
export const DEFAULT_ASSUMPTIONS: ImpactAssumptions = {
  classic_call_to_dispatch_min: 5,
  classic_hospital_search_min: 8,
  classic_handover_min: 10,
  medroute_handover_min: 3,
  incidents_per_day: 100,
};

export function impactUrl(a: ImpactAssumptions): string {
  const q = new URLSearchParams(Object.entries(a).map(([k, v]) => [k, String(v)]));
  return `/city/impact?${q}`;
}

/** Free-bed load level of a district: few free beds = high load. */
export function loadLevel(beds: number): "low" | "mid" | "high" {
  return beds <= 2 ? "high" : beds <= 4 ? "mid" : "low";
}

/** Load colours = traffic tokens (DESIGN_SYSTEM §1.1): few free beds = red. Always shown with a beds label. */
export const LOAD_COLOR = { low: "#2F9D42", mid: "#E6AF36", high: "#D41D1D" } as const;

/** Sequential single-hue ramp (red tint → red-500), DESIGN_SYSTEM red tokens. Index = min(count, 3). */
export const HEAT_RAMP = ["#F3F8FE", "#FED4D6", "#F2878D", "#DA2833"];
export const heatColor = (n: number) => HEAT_RAMP[Math.min(n, HEAT_RAMP.length - 1)];

export const hh = (h: number) => `${String(h).padStart(2, "0")}:00`;
