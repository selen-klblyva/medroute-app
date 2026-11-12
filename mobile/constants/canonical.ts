/** Canonical scenario values (docs/SPEC.md §6): use exactly. */
export const CANONICAL_LOCATION = {
  address: "Bakı ş., Nəsimi r., Səməd Vurğun küç. 15",
  lat: 40.4093,
  lng: 49.8671,
};

/** Problem chips → symptom string stored on the incident (same strings as the seed). */
export const PROBLEMS = [
  { key: "chest", symptom: "sinə ağrısı", label: "sym.chest", lib: "ion", icon: "heart-outline", redFlag: true },
  { key: "breath", symptom: "nəfəs çətinliyi", label: "sym.breath", lib: "mci", icon: "lungs", redFlag: true },
  { key: "trauma", symptom: "travma", label: "sym.trauma", lib: "mci", icon: "bandage", redFlag: false },
  { key: "other", symptom: "digər", label: "sym.other", lib: "mci", icon: "dots-horizontal-circle-outline", redFlag: false },
] as const;

/** Red-flag answers → strings the backend triage understands (routers/incidents.py CRITICAL_FLAGS). */
export const RED_FLAG_NOT_CONSCIOUS = "huşun itirilməsi";
export const RED_FLAG_NOT_BREATHING = "nəfəs almır";
const CRITICAL = [RED_FLAG_NOT_CONSCIOUS, RED_FLAG_NOT_BREATHING];

/** Display-only preview of the server's rule-based triage (server value is authoritative). */
export function previewPriority(flags: string[]): "CRITICAL" | "HIGH" | "MEDIUM" {
  if (flags.some((f) => CRITICAL.includes(f))) return "CRITICAL";
  return flags.length ? "HIGH" : "MEDIUM";
}

export const ADDRESS_FIELDS = ["bina", "giriş", "mərtəbə", "mənzil", "domofon"] as const;
