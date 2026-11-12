/** Canonical scenario values (docs/SPEC.md §6) — use exactly. */
export const CANONICAL_LOCATION = {
  address: "Bakı ş., Nəsimi r., Səməd Vurğun küç. 15",
  lat: 40.4093,
  lng: 49.8671,
};

/** One-tap request payload for the skeleton (full report flow comes later). */
export const QUICK_REQUEST = {
  patient_sex: "male" as const,
  patient_age: 58,
  symptoms: ["sinə ağrısı", "nəfəs çətinliyi", "ümumi halsızlıq"],
  red_flags: ["sinə ağrısı"],
  ...CANONICAL_LOCATION,
};
