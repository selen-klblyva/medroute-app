"""GET /dispatcher/stats: KPI tiles computed from incidents, events and ambulances."""
from sqlmodel import select

from app.models import Ambulance
from app.seed import create_canonical_incident


def test_stats_requires_dispatcher(client, auth):
    assert client.get("/dispatcher/stats", headers=auth("crew")).status_code == 403


def test_stats_idle_then_live_incident(client, auth, session):
    h = auth("dispatcher")
    s = client.get("/dispatcher/stats", headers=h).json()
    assert s["active_calls"] == 0 and s["ambulances_en_route"] == 0 and s["waiting_patients"] == 0
    # Seeded history has full event timelines -> an average approach time exists, but no live delta.
    assert s["avg_eta_min"] is not None and s["avg_eta_min"] > 0
    assert s["avg_eta_delta_min"] is None

    inc = create_canonical_incident(session)
    s = client.get("/dispatcher/stats", headers=h).json()
    assert s["active_calls"] == 1 and s["active_calls_delta"] == 1 and s["waiting_patients"] == 1

    a127 = session.exec(select(Ambulance).where(Ambulance.code == "A-127")).one()
    r = client.post(f"/incidents/{inc.id}/dispatch", json={"ambulance_id": a127.id}, headers=h)
    assert r.status_code == 200, r.text
    s = client.get("/dispatcher/stats", headers=h).json()
    assert s["ambulances_en_route"] == 1 and s["ambulances_en_route_delta"] == 1
    assert s["waiting_patients"] == 0

    c = auth("crew")
    for st in ("EN_ROUTE", "ON_SCENE"):
        assert client.post(f"/incidents/{inc.id}/status", json={"status": st}, headers=c).status_code == 200
    s = client.get("/dispatcher/stats", headers=h).json()
    assert s["ambulances_en_route"] == 0  # parked at the scene
    assert s["avg_eta_delta_min"] is not None  # a live approach was measured
