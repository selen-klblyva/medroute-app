import re
from pathlib import Path

import pytest
from sqlmodel import select

from app.canonical import CANONICAL_CODE
from app.models import Ambulance, Hospital, Incident, IncidentEvent
from app.seed import create_canonical_incident
from app.services.transitions import SYSTEM, Actor, TransitionError, transition

APP_DIR = Path(__file__).resolve().parents[1] / "app"
DISP = Actor("dispatcher")


def owner(status: str) -> Actor:
    """R1: DISPATCHED / HOSPITAL_CONFIRMED belong to the dispatcher (system only when seeding)."""
    return DISP if status in ("DISPATCHED", "HOSPITAL_CONFIRMED") else SYSTEM


HAPPY = ["DISPATCHED", "EN_ROUTE", "ON_SCENE", "HOSPITAL_PROPOSED", "HOSPITAL_CONFIRMED",
         "TRANSPORTING", "ARRIVED", "HANDED_OVER", "CLOSED"]


@pytest.fixture()
def live(session):
    inc = create_canonical_incident(session)
    amb = session.exec(select(Ambulance).where(Ambulance.code == "A-127")).one()
    hosp = session.exec(select(Hospital)).first()
    return inc, amb, hosp


def _events(session, inc):
    return session.exec(select(IncidentEvent).where(IncidentEvent.incident_id == inc.id)
                        .order_by(IncidentEvent.id)).all()


def test_happy_path_writes_one_event_per_transition(session, live):
    inc, amb, hosp = live
    payloads = {"DISPATCHED": {"ambulance_id": amb.id}, "HOSPITAL_PROPOSED": {"hospital_id": hosp.id}}
    for status in HAPPY:
        transition(session, inc, status, owner(status), payloads.get(status))
    session.commit()
    evs = _events(session, inc)
    assert [e.status for e in evs] == ["CREATED"] + HAPPY
    assert all(e.actor_role for e in evs) and evs[1].payload["from"] == "CREATED"
    assert inc.ambulance_id == amb.id and inc.hospital_id == hosp.id


@pytest.mark.parametrize("start_path,target", [
    ([], "ON_SCENE"), ([], "CLOSED"), (["DISPATCHED"], "HOSPITAL_PROPOSED"),
    (["DISPATCHED", "EN_ROUTE", "ON_SCENE"], "TRANSPORTING"),
])
def test_invalid_edges_rejected_and_no_event(session, live, start_path, target):
    inc, amb, _ = live
    for s in start_path:
        transition(session, inc, s, owner(s), {"ambulance_id": amb.id})
    before = len(_events(session, inc))
    with pytest.raises(TransitionError):
        transition(session, inc, target, SYSTEM, {"reason": "x"})
    assert len(_events(session, inc)) == before


def test_cancel_requires_reason_and_only_until_on_scene(session, live):
    inc, amb, _ = live
    with pytest.raises(TransitionError, match="cancelled_reason"):
        transition(session, inc, "CANCELLED", SYSTEM, {})
    transition(session, inc, "DISPATCHED", DISP, {"ambulance_id": amb.id})
    transition(session, inc, "EN_ROUTE", SYSTEM)
    transition(session, inc, "ON_SCENE", SYSTEM)
    with pytest.raises(TransitionError):
        transition(session, inc, "CANCELLED", SYSTEM, {"reason": "too late"})


def test_cancel_sets_reason(session, live):
    inc, _, _ = live
    transition(session, inc, "CANCELLED", Actor("citizen", inc.citizen_id), {"reason": "Lazım deyil"})
    assert inc.status == "CANCELLED" and inc.cancelled_reason == "Lazım deyil"


def test_hospital_decline_returns_to_on_scene(session, live):
    inc, amb, hosp = live
    for s, p in [("DISPATCHED", {"ambulance_id": amb.id}), ("EN_ROUTE", None), ("ON_SCENE", None),
                 ("HOSPITAL_PROPOSED", {"hospital_id": hosp.id})]:
        transition(session, inc, s, owner(s), p)
    ev = transition(session, inc, "ON_SCENE", Actor("hospital"), {"reason": "yer yoxdur"})
    assert inc.status == "ON_SCENE" and inc.hospital_id is None
    assert ev.type == "HOSPITAL_DECLINED"


def test_role_rules(session, live):
    inc, amb, _ = live
    with pytest.raises(TransitionError, match="Role crew"):  # R1: only dispatcher dispatches
        transition(session, inc, "DISPATCHED", Actor("crew"), {"ambulance_id": amb.id})
    with pytest.raises(TransitionError, match="ambulance_id"):
        transition(session, inc, "DISPATCHED", Actor("dispatcher"))


def test_status_assigned_only_in_transition_module():
    offenders = []
    for path in APP_DIR.rglob("*.py"):
        if path.name == "transitions.py":
            continue
        for n, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
            if re.search(r"\b(inc|incident|old|row)\.status\s*=(?!=)", line):
                offenders.append(f"{path.name}:{n}")
    assert offenders == []


def test_crew_endpoint_enforces_transitions(client, auth, session):
    h = auth("crew")
    inc = create_canonical_incident(session)
    r = client.post(f"/incidents/{inc.id}/status", json={"status": "EN_ROUTE"}, headers=h)
    assert r.status_code == 404  # not assigned to this crew yet
    amb = session.exec(select(Ambulance).where(Ambulance.code == "A-127")).one()
    transition(session, inc, "DISPATCHED", Actor("dispatcher"), {"ambulance_id": amb.id})
    session.commit()
    assert client.post(f"/incidents/{inc.id}/status", json={"status": "ON_SCENE"},
                       headers=h).status_code == 409
    r = client.post(f"/incidents/{inc.id}/status", json={"status": "EN_ROUTE"}, headers=h)
    assert r.status_code == 200 and r.json()["status"] == "EN_ROUTE"
    assert r.json()["ambulance"]["position"]["eta_remaining_min"] is not None
    assert client.post(f"/incidents/{inc.id}/status", json={"status": "CLOSED"},
                       headers=h).status_code == 422
    assert client.post(f"/incidents/{inc.id}/vitals", json={"pulse": 106},
                       headers=h).status_code == 409  # not on scene yet
    client.post(f"/incidents/{inc.id}/status", json={"status": "ON_SCENE"}, headers=h)
    r = client.post(f"/incidents/{inc.id}/vitals",
                    json={"bp_sys": 150, "bp_dia": 95, "pulse": 106, "spo2": 94, "temp": 36.8,
                          "assessment": "şübhəli koronar sindrom"}, headers=h)
    assert r.status_code == 201 and r.json()["vitals"][0]["spo2"] == 94
    types = [e["type"] for e in r.json()["timeline"]]
    assert types[-2:] == ["VITALS_RECORDED", "STATUS_CHANGE"]  # vitals -> system proposal
    assert r.json()["status"] == "HOSPITAL_PROPOSED"
    assert r.json()["timeline"][-1]["actor_role"] == "system"


def test_citizen_cancel_endpoint(client, auth, session):
    inc = create_canonical_incident(session)
    h = auth("citizen")
    assert client.post(f"/incidents/{inc.id}/cancel", json={"reason": ""}, headers=h).status_code == 422
    r = client.post(f"/incidents/{inc.id}/cancel", json={"reason": "Özüm getdim"}, headers=h)
    assert r.status_code == 200 and r.json()["status"] == "CANCELLED"
    assert r.json()["cancelled_reason"] == "Özüm getdim"
    assert session.exec(select(Incident).where(Incident.code == CANONICAL_CODE)).one()
