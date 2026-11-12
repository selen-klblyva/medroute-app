"""Smart Recommendation engine (SPEC §7, R6): transparent, rule-based, deterministic.

Pure functions only: plain dicts in, plain dicts out. No DB, no clock (pass `now`).
The UI calls this "Smart Recommendation" — never "AI". The system only RECOMMENDS;
the dispatcher confirms (R1).

Ambulance score (0..1):
    0.55 * eta_score + 0.25 * type_match + 0.20 * crew_ready
    eta_score  = clamp(1 - (eta_min - 5) / 20)           (<= 5 min -> 1, >= 25 min -> 0)
    type_match = ALS/ICU 1.0, BLS 0.3 when CRITICAL or (HIGH + cardiac symptoms);
                 ALS/ICU 1.0, BLS 0.6 for other HIGH;  BLS 1.0, ALS 0.9, ICU 0.8 otherwise
                 (keep advanced units free for severe calls).
    crew_ready = 1.0 when the crew is at base and ready, else 0.5.
Hospital score (0..1), only for hospitals passing the hard capability filter:
    0.55 * eta_score + 0.15 * beds_score + 0.15 * specialization + 0.15 * acceptance
    - freshness penalty (0.08 when data > 15 min old "yellow", 0.20 when > 30 min "red")
    eta_score      = clamp(1 - (eta_min - 5) / 25)
    beds_score     = min(beds, 4) / 4
    specialization = share of the condition's relevant capabilities the hospital has
    acceptance     = OPEN 1.0, LIMITED 0.6 (CLOSED / 0 beds are filtered out)
suitability % = pct(score) = round-half-up(score * 100) — always derived, never hard-coded.
"""
from __future__ import annotations

import math
from datetime import datetime
from typing import Iterable, Optional

from app import canonical as C

LABEL = "Smart Recommendation"
METHOD = "rule-based"

# ---------------------------------------------------------------- shared helpers
CAP_AZ = {"oxygen": "Oksigen", "monitoring": "Monitorinq", "ECG": "EKQ",
          "resuscitation": "Reanimasiya", "cardiology": "Kardiologiya",
          "angiography": "Angioqrafiya"}
TYPE_AZ = {"BLS": "BLS (əsas həyat dəstəyi)", "ALS": "ALS (genişləndirilmiş həyat dəstəyi)",
           "ICU": "ICU (reanimobil)"}
CARDIAC_SYMPTOMS = {"sinə ağrısı", "ürək ağrısı", "ürəkdöyünmə", "ürək dayanması"}
ADVANCED_TYPES = {"ALS", "ICU"}

AMB_WEIGHTS = {"eta": 0.55, "type_match": 0.25, "crew_ready": 0.20}
HOSP_WEIGHTS = {"eta": 0.55, "beds": 0.15, "specialization": 0.15, "acceptance": 0.15}
FRESH_YELLOW_MIN, FRESH_RED_MIN = 15, 30
FRESH_PENALTY = {"green": 0.0, "yellow": 0.08, "red": 0.20}
ACCEPTANCE = {"OPEN": (1.0, "Dərhal (≤ 5 dəq)"), "LIMITED": (0.6, "Məhdud (≈ 10 dəq)")}

AVG_CITY_SPEED_KMH = 30.0
ROAD_FACTOR = 1.3
ASSESSMENT_DISCLAIMER = "ilkin qiymətləndirmə, yekun qərar tibbi heyətindir"


def clamp(x: float, lo: float = 0.0, hi: float = 1.0) -> float:
    return max(lo, min(hi, x))


def pct(score: float) -> int:
    """Suitability % from a 0..1 score, rounded half-up (0.945 -> 95)."""
    return math.floor(round(score * 100, 6) + 0.5)


def fmt_num(x: float) -> str:
    """Azerbaijani decimal comma: 4.0 -> '4,0'."""
    return f"{x:.1f}".replace(".", ",")


def fmt_min(x: float) -> str:
    return str(int(round(x)))


def is_cardiac(symptoms: Iterable[str]) -> bool:
    return any(s.strip().lower() in CARDIAC_SYMPTOMS for s in symptoms or [])


def estimate_route(start: tuple[float, float], end: tuple[float, float], to: str) -> dict:
    """Precomputed straight-ish route when no canonical route exists (no external routing)."""
    km = round(C.haversine_km(start, end) * ROAD_FACTOR, 1)
    return {"points": C.polyline(start, end), "distance_km": km,
            "eta_min": max(1, round(km / AVG_CITY_SPEED_KMH * 60)), "traffic": None, "to": to}


def freshness_level(minutes_ago: float) -> str:
    if minutes_ago > FRESH_RED_MIN:
        return "red"
    return "yellow" if minutes_ago > FRESH_YELLOW_MIN else "green"


# ---------------------------------------------------------------- ambulances
def _type_match(amb_type: str, priority: str, cardiac: bool) -> tuple[float, str]:
    severe = priority == "CRITICAL" or (priority == "HIGH" and cardiac)
    if severe:
        if amb_type in ADVANCED_TYPES:
            why = "kardial simptomlu HIGH prioritet" if cardiac else f"{priority} prioritet"
            return 1.0, f"{amb_type} tipi — {why} üçün üstünlük verilir"
        return 0.3, "BLS — bu hal üçün ALS/ICU üstünlük təşkil edir"
    if priority == "HIGH":
        if amb_type in ADVANCED_TYPES:
            return 1.0, f"{amb_type} tipi — HIGH prioritet üçün uyğundur"
        return 0.6, "BLS — HIGH prioritet üçün ALS/ICU daha uyğundur"
    score = {"BLS": 1.0, "ALS": 0.9, "ICU": 0.8}.get(amb_type, 0.8)
    return score, f"{amb_type} tipi — {priority} prioritet üçün kifayətdir"


def score_ambulance(amb: dict, priority: str, cardiac: bool) -> dict:
    """amb: {id, code, type, distance_km, eta_min, traffic, crew_ready?}."""
    eta = float(amb["eta_min"])
    eta_score = clamp(1 - (eta - 5) / 20)
    type_match, type_reason = _type_match(amb["type"], priority, cardiac)
    crew_ready = 1.0 if amb.get("crew_ready", True) else 0.5
    score = (AMB_WEIGHTS["eta"] * eta_score + AMB_WEIGHTS["type_match"] * type_match
             + AMB_WEIGHTS["crew_ready"] * crew_ready)
    traffic = amb.get("traffic")
    traffic_az = C.TRAFFIC_LABELS.get(traffic) if traffic else None
    eta_reason = f"Təxmini çatma vaxtı {fmt_min(eta)} dəq, məsafə {fmt_num(amb['distance_km'])} km"
    if traffic_az:
        eta_reason += f" ({traffic_az} trafik)"
    reasons = [eta_reason, type_reason,
               "Briqada hazırdır, bazada boşdur" if crew_ready == 1.0 else "Briqada hazır deyil"]
    return {
        "id": amb["id"], "code": amb["code"], "type": amb["type"],
        "distance_km": amb["distance_km"], "eta_min": eta, "traffic": traffic,
        "traffic_label": traffic_az, "crew_ready": crew_ready == 1.0,
        "score": round(score, 4), "suitability_pct": pct(score),
        "components": {"eta_score": round(eta_score, 3), "type_match": type_match,
                       "crew_ready": crew_ready},
        "reasons": reasons,
    }


def recommend_ambulances(incident: dict, ambulances: list[dict]) -> dict:
    """Rank AVAILABLE ambulances (status IDLE) for an incident.

    incident: {priority, symptoms}; ambulances: [{id, code, type, status, distance_km,
    eta_min, traffic, crew_ready?}] with ETA/distance already computed for this incident.
    """
    priority = incident.get("priority") or "MEDIUM"
    cardiac = is_cardiac(incident.get("symptoms") or [])
    scored = [score_ambulance(a, priority, cardiac)
              for a in ambulances if a.get("status", "IDLE") == "IDLE"]
    scored.sort(key=lambda s: (-s["score"], s["eta_min"], s["code"]))
    for i, s in enumerate(scored, 1):
        s["rank"] = i
        s["recommended"] = i == 1
        s["status_label"] = "Tövsiyə olunur" if i == 1 else "Alternativ"
    if len(scored) > 1:
        top, nxt = scored[0], scored[1]
        diff = nxt["eta_min"] - top["eta_min"]
        if diff > 0:
            top["reasons"].append(f"Növbəti variantdan ({nxt['code']}) {fmt_min(diff)} dəq tez çatır")
        elif diff < 0:
            top["reasons"].append(
                f"{nxt['code']} {fmt_min(-diff)} dəq tez çatır, lakin tip uyğunluğu daha zəifdir")
    top = scored[0] if scored else None
    return {
        "kind": "ambulance", "label": LABEL, "method": METHOD, "weights": AMB_WEIGHTS,
        "priority": priority, "cardiac": cardiac,
        "recommended_id": top["id"] if top else None,
        "recommended_code": top["code"] if top else None,
        "candidates": scored,
        "note": "Sistem yalnız tövsiyə edir. Ambulansı dispetçer təsdiqləyir.",
    }


# ---------------------------------------------------------------- assessment
# Rules are evaluated top-down; the first matching condition wins.
CONDITIONS = {
    "suspected_acs": {
        "assessment": "şübhəli koronar sindrom",
        "required": ["oxygen", "monitoring", "ECG", "cardiology"],
        "relevant": ["oxygen", "monitoring", "ECG", "cardiology", "resuscitation", "angiography"],
    },
    "respiratory": {
        "assessment": "tənəffüs çatışmazlığı şübhəsi",
        "required": ["oxygen", "monitoring"],
        "relevant": ["oxygen", "monitoring", "resuscitation"],
    },
    "unconscious": {
        "assessment": "huşun pozulması — reanimasiya hazırlığı",
        "required": ["oxygen", "monitoring", "resuscitation"],
        "relevant": ["oxygen", "monitoring", "resuscitation", "ECG"],
    },
    "trauma": {
        "assessment": "travma",
        "required": ["monitoring"],
        "relevant": ["monitoring", "oxygen", "resuscitation"],
    },
    "nonspecific": {
        "assessment": "qeyri-spesifik hal — müşahidə",
        "required": ["monitoring"],
        "relevant": ["monitoring", "oxygen"],
    },
}


def _vital_flags(v: dict) -> list[str]:
    flags = []
    sys_, dia = v.get("bp_sys"), v.get("bp_dia")
    if (sys_ and sys_ >= 140) or (dia and dia >= 90):
        flags.append(f"Yüksək arterial təzyiq ({sys_ or '?'}/{dia or '?'})")
    if sys_ and sys_ < 90:
        flags.append(f"Aşağı arterial təzyiq ({sys_}/{dia or '?'})")
    if v.get("pulse") and v["pulse"] > 100:
        flags.append(f"Taxikardiya (nəbz {v['pulse']})")
    if v.get("pulse") and v["pulse"] < 50:
        flags.append(f"Bradikardiya (nəbz {v['pulse']})")
    if v.get("spo2") and v["spo2"] < 95:
        flags.append(f"Aşağı SpO2 ({v['spo2']}%)")
    if v.get("temp") and v["temp"] >= 38:
        flags.append(f"Yüksək hərarət ({fmt_num(v['temp'])}°C)")
    return flags


def preliminary_assessment(symptoms: Iterable[str], vitals: Optional[dict]) -> dict:
    """Rule-based, non-diagnostic preliminary assessment (always labelled as such).

    Rules (first match wins):
      1. a cardiac symptom (sinə ağrısı, ürək ağrısı, ...) OR the crew note mentions
         "koronar"                                  -> suspected_acs
      2. "nəfəs çətinliyi" or SpO2 < 92               -> respiratory
      3. "huşun itirilməsi"                          -> unconscious
      4. "travma"                                    -> trauma
      5. otherwise                                   -> nonspecific
    Abnormal vitals are listed as flags; SpO2 < 92 always adds "oxygen" to the requirements.
    """
    syms = {s.strip().lower() for s in symptoms or []}
    v = vitals or {}
    note = (v.get("assessment") or "").lower()
    spo2 = v.get("spo2")
    if syms & CARDIAC_SYMPTOMS or "koronar" in note:
        code, rule = "suspected_acs", "kardial simptom (sinə ağrısı) və ya briqada qeydi"
    elif "nəfəs çətinliyi" in syms or (spo2 is not None and spo2 < 92):
        code, rule = "respiratory", "nəfəs çətinliyi və ya SpO2 < 92%"
    elif "huşun itirilməsi" in syms:
        code, rule = "unconscious", "huşun itirilməsi"
    elif "travma" in syms:
        code, rule = "trauma", "travma"
    else:
        code, rule = "nonspecific", "spesifik qayda tətbiq olunmadı"
    cond = CONDITIONS[code]
    required = list(cond["required"])
    if spo2 is not None and spo2 < 92 and "oxygen" not in required:
        required.insert(0, "oxygen")
    return {
        "code": code, "assessment": cond["assessment"], "label": ASSESSMENT_DISCLAIMER,
        "rule": rule, "flags": _vital_flags(v), "required_capabilities": required,
        "relevant_capabilities": list(cond["relevant"]), "has_vitals": bool(vitals),
    }


# ---------------------------------------------------------------- hospitals
def _minutes_between(later: datetime, earlier: datetime) -> float:
    return max(0.0, (later - earlier).total_seconds() / 60)


def _hospital_row(h: dict, required: list[str], relevant: list[str], now: datetime,
                  excluded: set) -> dict:
    caps = list(h.get("capabilities") or [])
    missing = [c for c in required if c not in caps]
    minutes_ago = (h["minutes_ago"] if "minutes_ago" in h
                   else _minutes_between(now, h["updated_at"]))
    level = freshness_level(minutes_ago)
    status = h.get("status", "OPEN")
    beds = int(h.get("beds_available") or 0)
    reasons_out: list[str] = []
    if missing:
        reasons_out.append("Tələb olunan imkan yoxdur: " + ", ".join(CAP_AZ.get(c, c) for c in missing))
    if status == "CLOSED":
        reasons_out.append("Xəstəxana qəbulu bağlıdır")
    if beds <= 0:
        reasons_out.append("Boş yer yoxdur")
    if h["id"] in excluded:
        reasons_out.append("Bu hadisə üçün qəbuldan imtina edib")
    acc_score, acc_label = ACCEPTANCE.get(status, (0.0, "Qəbul yoxdur"))
    return {
        "id": h["id"], "name": h["name"], "district": h.get("district"),
        "is_demo": h.get("is_demo", True), "capabilities": caps,
        "beds_available": beds, "status": status,
        "eta_min": float(h["eta_min"]), "distance_km": h["distance_km"],
        "acceptance": {"status": status, "label": acc_label, "score": acc_score},
        "freshness": {"minutes_ago": round(minutes_ago, 1), "level": level,
                      "penalty": FRESH_PENALTY[level]},
        "missing_capabilities": missing,
        "extra_capabilities": [c for c in relevant if c in caps and c not in required],
        "eligible": not reasons_out, "_ineligible_reasons": reasons_out,
        "_relevant": relevant,
    }


def _score_hospital(row: dict, required: list[str]) -> None:
    relevant = row.pop("_relevant")
    eta_score = clamp(1 - (row["eta_min"] - 5) / 25)
    beds_score = min(row["beds_available"], 4) / 4
    spec = sum(1 for c in relevant if c in row["capabilities"]) / len(relevant)
    acc = row["acceptance"]["score"]
    penalty = row["freshness"]["penalty"]
    score = clamp(HOSP_WEIGHTS["eta"] * eta_score + HOSP_WEIGHTS["beds"] * beds_score
                  + HOSP_WEIGHTS["specialization"] * spec + HOSP_WEIGHTS["acceptance"] * acc
                  - penalty)
    row["score"] = round(score, 4)
    row["suitability_pct"] = pct(score)
    row["components"] = {"eta_score": round(eta_score, 3), "beds_score": round(beds_score, 3),
                         "specialization": round(spec, 3), "acceptance": acc,
                         "freshness_penalty": penalty}
    row["specialization"] = {"matched_required": True, "score": round(spec, 3),
                             "extras": row["extra_capabilities"]}
    fm = row["freshness"]["minutes_ago"]
    reasons = [
        "Tələb olunan bütün imkanlar var: " + ", ".join(CAP_AZ.get(c, c) for c in required),
        f"Çatma vaxtı {fmt_min(row['eta_min'])} dəq ({fmt_num(row['distance_km'])} km)",
        f"Boş yer: {row['beds_available']}",
        f"Qəbul imkanı: {row['acceptance']['label']}",
    ]
    if row["extra_capabilities"]:
        reasons.append("Əlavə imkan: " + ", ".join(CAP_AZ.get(c, c) for c in row["extra_capabilities"]))
    if row["freshness"]["level"] == "green":
        reasons.append(f"Məlumat təzədir (son yenilənmə {fmt_min(fm)} dəq əvvəl)")
    else:
        reasons.append(f"Məlumat köhnədir (son yenilənmə {fmt_min(fm)} dəq əvvəl) — "
                       f"reytinq cəzası −{round(penalty * 100)}")
    row["reasons"] = reasons


def labels_explanation(fastest: Optional[dict], specialized: Optional[dict]) -> str:
    if not fastest:
        return "Tələb olunan imkanlara malik uyğun xəstəxana tapılmadı."
    if specialized is None or specialized["id"] == fastest["id"]:
        return (f"{fastest['name']} həm ən tez çatılan, həm də ən çox imkana malik uyğun "
                "xəstəxanadır.")
    diff = specialized["eta_min"] - fastest["eta_min"]
    extra = [CAP_AZ.get(c, c) for c in specialized["capabilities"]
             if c not in fastest["capabilities"]]
    extra_txt = f" (əlavə: {', '.join(extra)})" if extra else ""
    return ("“Ən sürətli uyğun” tələb olunan bütün imkanlara malik xəstəxanalar arasında ən tez "
            f"çatılanıdır, “Ən ixtisaslaşmış” isə ən çox imkana malikdir{extra_txt}, lakin "
            f"{fmt_min(diff)} dəq gec çatılır.")


def recommend_hospitals(incident: dict, vitals: Optional[dict], hospitals: list[dict],
                        now: datetime, exclude_ids: Iterable[int] = ()) -> dict:
    """Rank hospitals for stage 2.

    incident: {symptoms}; vitals: latest crew vitals (may include crew `assessment`);
    hospitals: [{id, name, district, capabilities, beds_available, status, eta_min,
    distance_km, updated_at | minutes_ago, is_demo}] with ETA from the scene.
    exclude_ids: hospitals that already declined this incident.
    """
    pa = preliminary_assessment(incident.get("symptoms") or [], vitals)
    required, relevant = pa["required_capabilities"], pa["relevant_capabilities"]
    excluded = set(exclude_ids)
    rows = [_hospital_row(h, required, relevant, now, excluded) for h in hospitals]
    eligible = [r for r in rows if r["eligible"]]
    ineligible = [r for r in rows if not r["eligible"]]
    for r in eligible:
        r.pop("_ineligible_reasons")
        _score_hospital(r, required)
    for r in ineligible:
        r.pop("_relevant")
        r["reasons"] = r.pop("_ineligible_reasons")
        r.update(score=0.0, suitability_pct=0, rank=None, recommended=False, labels=[],
                 status_label="Uyğun deyil")
    eligible.sort(key=lambda r: (-r["score"], r["eta_min"], r["name"]))
    fastest = min(eligible, key=lambda r: (r["eta_min"], -r["score"]), default=None)
    specialized = min(eligible, key=lambda r: (-len(r["capabilities"]), r["eta_min"]), default=None)
    for i, r in enumerate(eligible, 1):
        r["rank"] = i
        r["recommended"] = i == 1
        r["status_label"] = "Tövsiyə olunur" if i == 1 else "Uyğun"
        r["labels"] = []
        if fastest and r["id"] == fastest["id"]:
            r["labels"].append("Ən sürətli uyğun")
        if specialized and r["id"] == specialized["id"]:
            r["labels"].append("Ən ixtisaslaşmış")
    top = eligible[0] if eligible else None
    return {
        "kind": "hospital", "label": LABEL, "method": METHOD, "weights": HOSP_WEIGHTS,
        "freshness_penalty": FRESH_PENALTY,
        "preliminary_assessment": pa,
        "required_capabilities": required,
        "recommended_id": top["id"] if top else None,
        "fastest_id": fastest["id"] if fastest else None,
        "most_specialized_id": specialized["id"] if specialized else None,
        "labels_explanation": labels_explanation(fastest, specialized),
        "candidates": eligible + sorted(ineligible, key=lambda r: r["eta_min"]),
        "note": "Yekun xəstəxana seçimini dispetçer təsdiq edir.",
    }
