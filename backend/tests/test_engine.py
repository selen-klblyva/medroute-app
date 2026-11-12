"""Pure unit tests for app/engine.py and the simulation helpers (no DB)."""
from datetime import datetime, timedelta

import pytest

from app import canonical as C
from app import engine as E
from app.services.simulation import route_progress, slowed_route

NOW = datetime(2026, 11, 12, 10, 0)
INC = {"priority": "HIGH", "symptoms": C.CANONICAL_INCIDENT["symptoms"]}
VITALS = {**C.CANONICAL_VITALS, "assessment": C.CANONICAL_ASSESSMENT}


def canonical_ambulances() -> list[dict]:
    out = []
    for i, a in enumerate(C.AMBULANCES, 1):
        ap = a["approach"] or {"distance_km": 9.0, "eta_min": 20, "traffic": None}
        out.append({"id": i, "code": a["code"], "type": a["type"], "status": "IDLE",
                    "distance_km": ap["distance_km"], "eta_min": ap["eta_min"],
                    "traffic": ap["traffic"]})
    return out


def canonical_hospitals(**over) -> list[dict]:
    hs = [{"id": i, "name": h["name"], "district": h["district"],
           "capabilities": list(h["capabilities"]), "beds_available": h["beds"], "status": "OPEN",
           "updated_at": NOW - timedelta(minutes=2), **h["route"]}
          for i, h in enumerate(C.HOSPITALS, 1)]
    for hid, fields in over.items():
        hs[int(hid) - 1].update(fields)
    return hs


# ---------------------------------------------------------------- ambulances
def test_canonical_ambulance_is_a127_with_fields_and_reasons():
    r = E.recommend_ambulances(INC, canonical_ambulances())
    top = r["candidates"][0]
    assert r["recommended_code"] == C.RECOMMENDED_AMBULANCE == top["code"] and top["recommended"]
    assert [c["code"] for c in r["candidates"][:3]] == ["A-127", "A-103", "A-142"]
    assert (top["distance_km"], top["eta_min"], top["traffic"], top["type"]) == (4.0, 7, "medium", "ALS")
    assert top["traffic_label"] == "orta" and r["cardiac"] is True
    assert [c["suitability_pct"] for c in r["candidates"][:3]] == [95, 89, 63]
    assert any("7 dəq" in s and "4,0 km" in s for s in top["reasons"])
    assert any("ALS" in s for s in top["reasons"]) and r["label"] == "Smart Recommendation"
    for c in r["candidates"]:  # suitability is derived from the score, never hard-coded
        assert c["suitability_pct"] == E.pct(c["score"])
        w = E.AMB_WEIGHTS
        comp = c["components"]
        assert c["score"] == pytest.approx(w["eta"] * comp["eta_score"] + w["type_match"]
                                           * comp["type_match"] + w["crew_ready"] * comp["crew_ready"],
                                           abs=1e-4)


def test_only_available_ambulances():
    ambs = canonical_ambulances()
    ambs[1]["status"] = "BUSY"  # A-127 busy
    r = E.recommend_ambulances(INC, ambs)
    assert "A-127" not in [c["code"] for c in r["candidates"]]
    assert r["recommended_code"] == "A-103"


def test_cardiac_high_prefers_als_icu_but_medium_prefers_bls():
    pair = [{"id": 1, "code": "B", "type": "BLS", "status": "IDLE", "distance_km": 3, "eta_min": 8,
             "traffic": "light"},
            {"id": 2, "code": "I", "type": "ICU", "status": "IDLE", "distance_km": 3, "eta_min": 8,
             "traffic": "light"}]
    assert E.recommend_ambulances(INC, pair)["recommended_code"] == "I"
    medium = {"priority": "MEDIUM", "symptoms": ["qarın ağrısı"]}
    assert E.recommend_ambulances(medium, pair)["recommended_code"] == "B"


def test_suitability_moves_with_eta():
    ambs = canonical_ambulances()
    before = E.recommend_ambulances(INC, ambs)["candidates"][0]["suitability_pct"]
    ambs[1]["eta_min"] = 15
    after = next(c for c in E.recommend_ambulances(INC, ambs)["candidates"] if c["code"] == "A-127")
    assert after["suitability_pct"] < before


# ---------------------------------------------------------------- assessment
def test_preliminary_assessment_canonical_and_label():
    pa = E.preliminary_assessment(C.CANONICAL_INCIDENT["symptoms"], VITALS)
    assert pa["assessment"] == C.CANONICAL_ASSESSMENT and pa["code"] == "suspected_acs"
    assert pa["label"] == "ilkin qiymətləndirmə, yekun qərar tibbi heyətindir"
    assert pa["required_capabilities"] == ["oxygen", "monitoring", "ECG", "cardiology"]
    assert any("Taxikardiya" in f for f in pa["flags"]) and any("SpO2" in f for f in pa["flags"])


@pytest.mark.parametrize("symptoms,vitals,code", [
    (["nəfəs çətinliyi"], {"spo2": 96}, "respiratory"),
    (["qarın ağrısı"], {"spo2": 88}, "respiratory"),
    (["huşun itirilməsi"], None, "unconscious"),
    (["travma"], {"pulse": 80}, "trauma"),
    (["yüksək hərarət"], {"temp": 38.5}, "nonspecific"),
])
def test_preliminary_assessment_rules(symptoms, vitals, code):
    pa = E.preliminary_assessment(symptoms, vitals)
    assert pa["code"] == code and pa["label"] == E.ASSESSMENT_DISCLAIMER
    if vitals and vitals.get("spo2", 100) < 92:
        assert "oxygen" in pa["required_capabilities"]


# ---------------------------------------------------------------- hospitals
def test_canonical_hospital_ranking_labels_and_explanation():
    r = E.recommend_hospitals(INC, VITALS, canonical_hospitals(), NOW)
    names = [c["name"] for c in r["candidates"]]
    assert names == [h["name"] for h in C.HOSPITALS]
    by = {c["name"]: c for c in r["candidates"]}
    for h in C.HOSPITALS:
        assert (by[h["name"]]["labels"] or [None])[0] == h["label"]
        assert by[h["name"]]["eta_min"] == h["route"]["eta_min"]
    assert r["recommended_id"] == r["fastest_id"] == 1 and r["most_specialized_id"] == 2
    assert "Ən sürətli uyğun" in r["labels_explanation"] and "Ən ixtisaslaşmış" in r["labels_explanation"]
    assert "Angioqrafiya" in r["labels_explanation"] and "2 dəq" in r["labels_explanation"]
    top = r["candidates"][0]
    assert top["suitability_pct"] == E.pct(top["score"]) and top["reasons"]
    assert r["preliminary_assessment"]["label"] == E.ASSESSMENT_DISCLAIMER


def test_hard_filter_by_required_capabilities():
    hs = canonical_hospitals(**{"1": {"capabilities": ["oxygen", "monitoring", "ECG"]}})
    r = E.recommend_hospitals(INC, VITALS, hs, NOW)
    bad = next(c for c in r["candidates"] if c["id"] == 1)
    assert not bad["eligible"] and bad["missing_capabilities"] == ["cardiology"]
    assert bad["rank"] is None and "Kardiologiya" in bad["reasons"][0]
    assert r["candidates"][-1]["id"] == 1
    # "Ən sürətli uyğun" = lowest ETA among ELIGIBLE only
    assert r["fastest_id"] == 2


def test_closed_no_beds_and_declined_are_ineligible():
    hs = canonical_hospitals(**{"1": {"status": "CLOSED"}, "2": {"beds_available": 0}})
    r = E.recommend_hospitals(INC, VITALS, hs, NOW, exclude_ids={3})
    assert r["recommended_id"] is None and not any(c["eligible"] for c in r["candidates"])
    assert "Tələb olunan imkanlara" in r["labels_explanation"]


def test_freshness_penalties_yellow_and_red():
    def score(minutes):
        hs = canonical_hospitals(**{"1": {"updated_at": NOW - timedelta(minutes=minutes)}})
        c = next(c for c in E.recommend_hospitals(INC, VITALS, hs, NOW)["candidates"] if c["id"] == 1)
        return c["score"], c["freshness"]["level"]
    fresh, yellow, red = score(5), score(20), score(40)
    assert (fresh[1], yellow[1], red[1]) == ("green", "yellow", "red")
    assert fresh[0] - yellow[0] == pytest.approx(E.FRESH_PENALTY["yellow"], abs=1e-3)
    assert fresh[0] - red[0] == pytest.approx(E.FRESH_PENALTY["red"], abs=1e-3)
    assert E.FRESH_PENALTY["red"] > E.FRESH_PENALTY["yellow"]
    hs = canonical_hospitals(**{"1": {"updated_at": NOW - timedelta(minutes=20)}})
    r = E.recommend_hospitals(INC, VITALS, hs, NOW)
    assert r["recommended_id"] == 2 and r["fastest_id"] == 1  # stale data loses the top rank


# ---------------------------------------------------------------- simulation
def test_route_progress_clamped_and_scaled_by_speed():
    route = {"points": C.polyline((40.38, 49.85), (40.4093, 49.8671)), "eta_min": 7}
    t0 = NOW
    half = route_progress(route, t0, t0 + timedelta(seconds=35), speed=6)  # 3.5 sim min
    assert half["fraction"] == pytest.approx(0.5) and half["remaining_min"] == 3.5
    end = route_progress(route, t0, t0 + timedelta(minutes=30), speed=6)
    assert end["fraction"] == 1.0 and end["remaining_min"] == 0.0


def test_slowed_route_starts_at_current_position(monkeypatch):
    monkeypatch.setenv("DEMO_SPEED", "6")
    route = {"points": C.polyline((40.38, 49.85), (40.4093, 49.8671)), "eta_min": 7,
             "distance_km": 4.0, "traffic": "medium", "to": "scene"}
    new = slowed_route(route, NOW, 5, NOW + timedelta(seconds=10))  # 1 sim min elapsed (speed 6)
    assert new["eta_min"] == 11.0 and new["eta_before_jam_min"] == 6.0 and new["traffic"] == "heavy"
    assert new["points"][-1] == route["points"][-1] and new["to"] == "scene"
