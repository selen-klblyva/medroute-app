/**
 * English rendering of the Azerbaijani free-text the backend produces (Smart Recommendation
 * reasons, preliminary assessments, acceptance labels). The backend stays the single source of
 * the rules; this file only translates its fixed templates so English mode never mixes
 * languages. Unknown text (e.g. a crew's own note) is returned unchanged.
 * Mirror of web/lib/i18n/server.ts (keep both in sync; tests/test_i18n.py checks). Templates: backend/app/engine.py.
 */
import type { Lang } from "./index";

const CAPS: Record<string, string> = {
  Oksigen: "Oxygen", Monitorinq: "Monitoring", EKQ: "ECG", Reanimasiya: "Resuscitation",
  Kardiologiya: "Cardiology", Angioqrafiya: "Angiography",
};
const TRAFFIC: Record<string, string> = { "sıx": "heavy", orta: "medium", rahat: "light" };
const EXACT: Record<string, string> = {
  "şübhəli koronar sindrom": "suspected coronary syndrome",
  "tənəffüs çatışmazlığı şübhəsi": "suspected respiratory failure",
  "huşun pozulması — reanimasiya hazırlığı": "impaired consciousness — resuscitation readiness",
  "qeyri-spesifik hal — müşahidə": "non-specific condition — observation",
  "travma": "trauma",
  // Seeded history crew notes (backend/app/seed.py)
  "nəfəs çatışmazlığı, stabil": "breathing insufficiency, stable",
  "ayaq travması, stabil": "leg trauma, stable",
  "Briqada hazırdır, bazada boşdur": "Crew ready, idle at base",
  "Briqada hazır deyil": "Crew not ready",
  "BLS — bu hal üçün ALS/ICU üstünlük təşkil edir": "BLS — ALS/ICU is preferred for this case",
  "BLS — HIGH prioritet üçün ALS/ICU daha uyğundur": "BLS — ALS/ICU is better suited to HIGH priority",
  "Xəstəxana qəbulu bağlıdır": "Hospital admission closed",
  "Boş yer yoxdur": "No free beds",
  "Bu hadisə üçün qəbuldan imtina edib": "Declined admission for this incident",
  "Dərhal (≤ 5 dəq)": "Immediate (≤ 5 min)",
  "Məhdud (≈ 10 dəq)": "Limited (≈ 10 min)",
  "Qəbul yoxdur": "No admission",
  "Travma profili üzrə qəbul (dispetçer qərarı)": "Admitted on trauma profile (dispatcher decision)",
  "Briqadanın həyati göstəriciləri gözlənilir": "Waiting for crew vitals",
  "Sistem yalnız tövsiyə edir. Ambulansı dispetçer təsdiqləyir.":
    "The system only recommends. The dispatcher confirms the ambulance.",
};

const num = (s: string) => s.replace(",", ".");
const caps = (s: string) => s.split(", ").map((c) => CAPS[c] ?? c).join(", ");

const RULES: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^Təxmini çatma vaxtı (\d+) dəq, məsafə ([\d,]+) km(?: \((\S+) trafik\))?$/,
    (m) => `Estimated arrival ${m[1]} min, distance ${num(m[2])} km${m[3] ? ` (${TRAFFIC[m[3]] ?? m[3]} traffic)` : ""}`],
  [/^(\w+) tipi — kardial simptomlu HIGH prioritet üçün üstünlük verilir$/,
    (m) => `${m[1]} type — preferred for HIGH priority with cardiac symptoms`],
  [/^(\w+) tipi — (\w+) prioritet üçün üstünlük verilir$/, (m) => `${m[1]} type — preferred for ${m[2]} priority`],
  [/^(\w+) tipi — HIGH prioritet üçün uyğundur$/, (m) => `${m[1]} type — suitable for HIGH priority`],
  [/^(\w+) tipi — (\w+) prioritet üçün kifayətdir$/, (m) => `${m[1]} type — sufficient for ${m[2]} priority`],
  [/^Növbəti variantdan \(([^)]+)\) (\d+) dəq tez çatır$/, (m) => `Arrives ${m[2]} min sooner than the next option (${m[1]})`],
  [/^(\S+) (\d+) dəq tez çatır, lakin tip uyğunluğu daha zəifdir$/,
    (m) => `${m[1]} arrives ${m[2]} min sooner, but its type fit is weaker`],
  [/^Tələb olunan bütün imkanlar var: (.+)$/, (m) => `All required capabilities available: ${caps(m[1])}`],
  [/^Tələb olunan imkan yoxdur: (.+)$/, (m) => `Required capability missing: ${caps(m[1])}`],
  [/^Çatma vaxtı (\d+) dəq \(([\d,]+) km\)$/, (m) => `Arrival time ${m[1]} min (${num(m[2])} km)`],
  [/^Boş yer: (\d+)$/, (m) => `Free beds: ${m[1]}`],
  [/^Qəbul imkanı: (.+)$/, (m) => `Admission: ${EXACT[m[1]] ?? m[1]}`],
  [/^Əlavə imkan: (.+)$/, (m) => `Extra capability: ${caps(m[1])}`],
  [/^Məlumat təzədir \(son yenilənmə (\d+) dəq əvvəl\)$/, (m) => `Data is fresh (last updated ${m[1]} min ago)`],
  [/^Məlumat köhnədir \(son yenilənmə (\d+) dəq əvvəl\) — reytinq cəzası −(\d+)$/,
    (m) => `Data is stale (last updated ${m[1]} min ago) — ranking penalty −${m[2]}`],
];

/** Translate one backend-generated string for display; az (default) returns it unchanged. */
export function trServer(text: string, lang: Lang): string {
  if (lang === "az" || !text) return text;
  if (EXACT[text]) return EXACT[text];
  for (const [re, fn] of RULES) {
    const m = text.match(re);
    if (m) return fn(m);
  }
  return text;
}
