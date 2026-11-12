"""Canonical scenario values (SPEC §6). Single source for seed, demo and tests."""
import math
from datetime import datetime, timedelta

CANONICAL_CODE = "MR-2026-0148"
DEMO_DISCLAIMER = "Demo məlumatları — real 103 məlumatı deyil"

SCENE = {"lat": 40.4093, "lng": 49.8671}

CANONICAL_INCIDENT = {
    "code": CANONICAL_CODE,
    "priority": "HIGH",
    "patient_sex": "male",
    "patient_age": 58,
    "symptoms": ["sinə ağrısı", "nəfəs çətinliyi", "ümumi halsızlıq"],
    "red_flags": ["sinə ağrısı", "nəfəs çətinliyi"],
    "address": "Bakı ş., Nəsimi r., Səməd Vurğun küç. 15",
    "address_details": {
        "bina": "15",
        "giriş": "2",
        "mərtəbə": "4",
        "mənzil": "27",
        "domofon": "27",
        "orientir": "Demo orientir",
    },
    **SCENE,
}

# Ambulances. "approach" = precomputed route base -> scene (SPEC §6 table).
AMBULANCES = [
    {"code": "A-142", "type": "BLS", "base": (40.4210, 49.8740),
     "approach": {"distance_km": 2.0, "traffic": "heavy", "eta_min": 12}},
    {"code": "A-127", "type": "ALS", "base": (40.3800, 49.8500),
     "approach": {"distance_km": 4.0, "traffic": "medium", "eta_min": 7}},
    {"code": "A-103", "type": "ALS", "base": (40.4380, 49.9150),
     "approach": {"distance_km": 5.6, "traffic": "light", "eta_min": 9}},
    {"code": "A-118", "type": "ALS", "base": (40.3750, 49.9600), "approach": None},
    {"code": "A-131", "type": "BLS", "base": (40.4700, 49.8200), "approach": None},
]
RECOMMENDED_AMBULANCE = "A-127"
TRAFFIC_LABELS = {"heavy": "sıx", "medium": "orta", "light": "rahat"}

CAPS_BASE = ["oxygen", "monitoring", "ECG", "resuscitation", "cardiology"]
# Hospital ETAs 12 / 14 / 17 min (SPEC §6 "Canonical decision"): transport
# 09:58 -> 10:10 = 12 min. Bakı Klinik 4.2 km: approach 4.0 + 4.2 = 8,2 km total (mockup 02).
HOSPITALS = [
    {"name": "Bakı Klinik Tibbi Mərkəz", "district": "Yasamal", "pos": (40.3940, 49.8420),
     "beds": 4, "resus_beds": 2, "capabilities": CAPS_BASE, "route": {"distance_km": 4.2, "eta_min": 12},
     "label": "Ən sürətli uyğun"},
    {"name": "Respublika Kardiologiya Mərkəzi", "district": "Səbail", "pos": (40.3780, 49.8150),
     "beds": 6, "resus_beds": 3, "capabilities": CAPS_BASE + ["angiography"],
     "route": {"distance_km": 6.8, "eta_min": 14}, "label": "Ən ixtisaslaşmış"},
    {"name": "Mərkəzi Klinika Xəstəxanası", "district": "Nərimanov", "pos": (40.4180, 49.9050),
     "beds": 2, "resus_beds": 1, "capabilities": CAPS_BASE, "route": {"distance_km": 7.4, "eta_min": 17},
     "label": None},
]

# Hospital "Hazırlıq statusu" checklist (each tick = a timestamped CHECKLIST_UPDATED event).
CHECKLIST_ITEMS = ("bed_reserved", "cardiology_notified", "equipment_ready")

CANONICAL_VITALS = {"bp_sys": 150, "bp_dia": 95, "pulse": 106, "spo2": 94, "temp": 36.8}
CANONICAL_ASSESSMENT = "şübhəli koronar sindrom"

# Canonical timeline (Baku local time, UTC+4). Used by demo auto-play.
CANONICAL_TIMELINE = [
    ("09:41", "CREATED"),
    ("09:42", "DISPATCHED"),
    ("09:49", "ON_SCENE"),
    ("09:56", "VITALS"),
    ("09:57", "HOSPITAL_PROPOSED"),
    ("09:58", "HOSPITAL_CONFIRMED"),
    ("09:58", "TRANSPORTING"),
    ("10:10", "ARRIVED"),
    ("10:13", "HANDED_OVER"),
]

BAKU_UTC_OFFSET = timedelta(hours=4)


def baku_to_utc(dt_local: datetime) -> datetime:
    """Convert a naive Baku-local datetime to naive UTC."""
    return dt_local - BAKU_UTC_OFFSET


def polyline(start: tuple[float, float], end: tuple[float, float], n: int = 20,
             bend: float = 0.18) -> list[list[float]]:
    """Deterministic gently curved route (quadratic Bézier), n >= 15 points."""
    (a_lat, a_lng), (b_lat, b_lng) = start, end
    mid_lat, mid_lng = (a_lat + b_lat) / 2, (a_lng + b_lng) / 2
    # perpendicular offset for the control point
    c_lat, c_lng = mid_lat - (b_lng - a_lng) * bend, mid_lng + (b_lat - a_lat) * bend
    pts = []
    for i in range(n):
        t = i / (n - 1)
        lat = (1 - t) ** 2 * a_lat + 2 * (1 - t) * t * c_lat + t**2 * b_lat
        lng = (1 - t) ** 2 * a_lng + 2 * (1 - t) * t * c_lng + t**2 * b_lng
        pts.append([round(lat, 6), round(lng, 6)])
    return pts


def haversine_km(a: tuple[float, float], b: tuple[float, float]) -> float:
    r = 6371.0
    la1, lo1, la2, lo2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 2 * r * math.asin(math.sqrt(h))


def approach_route(code: str) -> dict | None:
    """Precomputed route ambulance base -> canonical scene."""
    amb = next(a for a in AMBULANCES if a["code"] == code)
    if amb["approach"] is None:
        return None
    return {"points": polyline(amb["base"], (SCENE["lat"], SCENE["lng"])),
            "to": "scene", **amb["approach"]}


def hospital_route(name: str) -> dict:
    """Precomputed route canonical scene -> hospital."""
    h = next(h for h in HOSPITALS if h["name"] == name)
    return {"points": polyline((SCENE["lat"], SCENE["lng"]), h["pos"], bend=-0.15),
            "to": "hospital", **h["route"]}
