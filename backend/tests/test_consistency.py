"""P9 consistency: the canonical values (SPEC §6) are identical in every view the clients use.

API side: dispatcher, crew, hospital and citizen read the same incident through different
endpoints; IDs, codes, names, ETAs and timestamps must match. Client side (static): mobile
constants and both clients' clock formatters must not drift from backend/app/canonical.py.
"""
import re
from datetime import datetime, timedelta
from pathlib import Path

from sqlmodel import select

from app import canonical as C
from app.models import Ambulance, Hospital

ROOT = Path(__file__).resolve().parents[2]
KEYS = ("id", "code", "status", "priority", "patient_age", "symptoms", "address", "lat", "lng",
        "created_at")


def _baku_hhmm(iso: str) -> str:
    """What the clients must display: the UTC instant shown in Baku time (UTC+4, no DST)."""
    return (datetime.fromisoformat(iso.rstrip("Z")) + timedelta(hours=4)).strftime("%H:%M")


def citizen_items(client, auth) -> list[dict]:
    hist = client.get("/citizens/me/history", headers=auth("citizen")).json()
    return hist["items"] if isinstance(hist, dict) else hist


def _views(client, auth, iid: int) -> dict[str, dict]:
    hosp = client.get("/hospitals/me/dashboard", headers=auth("hospital")).json()
    crew = client.get("/incidents", headers=auth("crew")).json()
    disp_list = client.get("/incidents", headers=auth("dispatcher")).json()
    return {
        "dispatcher": client.get(f"/incidents/{iid}", headers=auth("dispatcher")).json(),
        "dispatcher_list": next(i for i in disp_list if i["id"] == iid),
        "crew": client.get(f"/incidents/{iid}?profile=false", headers=auth("crew")).json(),
        "crew_list": next(i for i in crew if i["id"] == iid),
        "hospital": next(c for c in hosp["cases"] if c["id"] == iid),
        # mobile citizen app: status/track/hospital screens + history tab
        "citizen": client.get(f"/incidents/{iid}?profile=false", headers=auth("citizen")).json(),
        "citizen_list": next(i for i in citizen_items(client, auth) if i["id"] == iid),
    }


def test_recommendation_numbers_are_canonical(client, auth, session):
    inc = client.post("/demo/new-incident", headers=auth("admin")).json()
    d = auth("dispatcher")
    rec = client.get(f"/incidents/{inc['id']}/recommendations", headers=d).json()["ambulance"]
    got = {c["code"]: (c["eta_min"], c["distance_km"]) for c in rec["candidates"]}
    for a in C.AMBULANCES:
        if a["approach"]:
            assert got[a["code"]] == (a["approach"]["eta_min"], a["approach"]["distance_km"])
    assert rec["recommended_code"] == C.RECOMMENDED_AMBULANCE == "A-127"
    fleet = {a["code"] for a in client.get("/ambulances", headers=d).json()}
    assert fleet == {"A-142", "A-127", "A-103", "A-118", "A-131"}
    names = {h.name for h in session.exec(select(Hospital)).all()}
    assert {h["name"] for h in C.HOSPITALS} <= names


def test_canonical_incident_identical_across_role_views(client, auth, session):
    ids = {a.code: a.id for a in session.exec(select(Ambulance)).all()}
    ids.update({h.name: h.id for h in session.exec(select(Hospital)).all()})
    d = auth("dispatcher")
    inc = client.post("/demo/new-incident", headers=auth("admin")).json()
    iid = inc["id"]
    assert client.post(f"/incidents/{iid}/dispatch", json={"ambulance_id": ids["A-127"], "quick": True},
                       headers=d).status_code == 200
    # Field steps only (crew side): EN_ROUTE + ON_SCENE, then vitals -> HOSPITAL_PROPOSED.
    assert client.post("/demo/step", headers=auth("admin")).json()["status"] == "ON_SCENE"
    assert client.post("/demo/step", headers=auth("admin")).json()["status"] == "HOSPITAL_PROPOSED"
    bk = C.HOSPITALS[0]["name"]
    h = client.get(f"/incidents/{iid}/recommendations", headers=d).json()["hospital"]
    assert [(c["name"], c["eta_min"]) for c in h["candidates"]] == [
        (x["name"], x["route"]["eta_min"]) for x in C.HOSPITALS]  # 12 / 14 / 17
    assert client.post(f"/incidents/{iid}/hospital", json={"hospital_id": ids[bk]},
                       headers=d).status_code == 200

    views = _views(client, auth, iid)
    ref = views["dispatcher"]
    assert ref["code"] == C.CANONICAL_CODE and ref["ambulance"]["code"] == "A-127"
    assert ref["hospital"]["name"] == bk
    for name, v in views.items():
        for k in KEYS:
            assert v[k] == ref[k], (name, k)
        assert v["ambulance"]["code"] == "A-127", name
        if name in ("dispatcher", "crew", "hospital", "citizen"):
            assert v["hospital"]["name"] == bk, name
            assert v["eta_to_hospital"] == ref["eta_to_hospital"], name
            assert [(e["status"], e["timestamp"]) for e in v["timeline"]] == \
                [(e["status"], e["timestamp"]) for e in ref["timeline"]], name


def test_seeded_history_times_are_canonical_baku_times(client, auth):
    """MR-2026-0112 is seeded at 08:15 Baku time; clients show it as 08:15 on any device TZ."""
    hist = client.get("/citizens/me/history", headers=auth("citizen")).json()
    items = hist["items"] if isinstance(hist, dict) else hist
    item = next(i for i in items if i["code"] == "MR-2026-0112")
    assert _baku_hhmm(item["created_at"]) == "08:15"
    det = client.get(f"/incidents/{item['id']}?profile=false", headers=auth("citizen")).json()
    web = client.get(f"/incidents/{item['id']}", headers=auth("dispatcher")).json()
    assert [e["timestamp"] for e in det["timeline"]] == [e["timestamp"] for e in web["timeline"]]
    assert _baku_hhmm(det["timeline"][0]["timestamp"]) == "08:15"


def test_client_constants_match_backend():
    ts = (ROOT / "mobile/constants/canonical.ts").read_text(encoding="utf-8")
    assert f'address: "{C.CANONICAL_INCIDENT["address"]}"' in ts
    assert f"lat: {C.SCENE['lat']}," in ts and f"lng: {C.SCENE['lng']}," in ts
    for symptom in C.CANONICAL_INCIDENT["symptoms"][:2]:
        assert f'symptom: "{symptom}"' in ts
    # Polling interval: 1.5 s on both clients (R7).
    for cfg in ("web/lib/config.ts", "mobile/lib/config.ts"):
        assert "1500" in (ROOT / cfg).read_text(encoding="utf-8"), cfg


def test_client_clocks_are_pinned_to_baku():
    """Times must not depend on the demo laptop/phone timezone (09:41 must read 09:41)."""
    web = [p for p in (ROOT / "web").glob("**/*.ts*") if "node_modules" not in p.parts
           and ".next" not in p.parts]
    for p in web:
        src = p.read_text(encoding="utf-8")
        for m in re.finditer(r"toLocale(Time|Date)?String\(", src):
            window = src[m.start(): m.start() + 250]
            assert "BAKU_TZ" in window or "Asia/Baku" in window, f"{p}: unpinned {m.group(0)}"
    mob = (ROOT / "mobile/lib/incident.ts").read_text(encoding="utf-8")
    assert "getUTCHours" in mob and "getHours()" not in mob
    for p in (ROOT / "mobile").glob("**/*.ts*"):
        if "node_modules" in p.parts:
            continue
        src = p.read_text(encoding="utf-8")
        assert not re.search(r"\.get(Hours|Minutes|Date|Month|FullYear)\(\)", src) or \
            p.name == "incident.ts", f"{p}: local-time getter"
