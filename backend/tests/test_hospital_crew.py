"""Hospital portal + crew panel API: R5 privacy, accept/decline, checklist events,
hand-over, stats from events, crew transition rules, consent-gated medical profile."""
import json

import pytest
from sqlmodel import select

from app import canonical as C
from app.models import AccessLog, Hospital, IncidentEvent, User
from app.seed import create_canonical_incident
from tests.test_dispatch_demo import VITALS, dispatch_a127, events, ids, to_proposed


@pytest.fixture(autouse=True)
def _speed(monkeypatch):
    monkeypatch.setenv("DEMO_SPEED", "6")


@pytest.fixture()
def inc(session):
    return create_canonical_incident(session)


def dash(client, auth) -> dict:
    r = client.get("/hospitals/me/dashboard", headers=auth("hospital"))
    assert r.status_code == 200, r.text
    return r.json()


def confirm(client, auth, inc, session):
    r = client.post(f"/incidents/{inc.id}/hospital",
                    json={"hospital_id": ids(session)["Bakı Klinik Tibbi Mərkəz"]},
                    headers=auth("dispatcher"))
    assert r.status_code == 200, r.text


def test_hospital_never_sees_name_or_phone(client, auth, inc, session):
    to_proposed(client, auth, inc, session)
    citizen = session.exec(select(User).where(User.role == "citizen")).first()
    d = dash(client, auth)
    raw = json.dumps(d, ensure_ascii=False)
    assert citizen.full_name not in raw and citizen.phone not in raw
    case = d["cases"][0]
    for k in ("patient_name", "patient_phone", "citizen_id", "medical_profile_consent"):
        assert k not in case
    assert case["medical_profile"] is None
    # what the case card needs
    assert case["code"] == C.CANONICAL_CODE and case["patient_age"] == 58 and case["patient_sex"] == "male"
    assert case["vitals"][-1]["pulse"] == 106 and case["ambulance"]["code"] == "A-127"
    assert case["preliminary_assessment"]["code"] == "suspected_acs"
    assert case["eta_to_hospital"]["minutes"] == 12 and case["portal"]["state"] == "incoming"
    assert d["incoming_count"] == 1


def test_accept_is_not_dispatcher_confirmation(client, auth, inc, session):
    to_proposed(client, auth, inc, session)
    r = client.post(f"/incidents/{inc.id}/hospital/accept", headers=auth("hospital"))
    assert r.status_code == 200 and r.json()["status"] == "HOSPITAL_PROPOSED"  # R1
    assert r.json()["portal"]["state"] == "accepted"
    assert client.post(f"/incidents/{inc.id}/hospital/accept", headers=auth("hospital")).status_code == 409
    confirm(client, auth, inc, session)  # dispatcher still confirms; ACCEPTED row is reused
    assert dash(client, auth)["cases"][0]["portal"]["assignment_status"] == "CONFIRMED"


def test_decline_requires_reason_and_reproposes(client, auth, inc, session):
    to_proposed(client, auth, inc, session)
    h = auth("hospital")
    assert client.post(f"/incidents/{inc.id}/hospital/decline", json={"reason": ""}, headers=h).status_code == 422
    r = client.post(f"/incidents/{inc.id}/hospital/decline", json={"reason": "Çarpayı yoxdur"}, headers=h)
    assert r.status_code == 200
    assert r.json()["status"] == "HOSPITAL_PROPOSED"  # next recommendation for the dispatcher
    assert r.json()["hospital"]["id"] != ids(session)["Bakı Klinik Tibbi Mərkəz"]
    case = dash(client, auth)["cases"][0]
    assert case["portal"]["state"] == "declined" and case["portal"]["decline_reason"] == "Çarpayı yoxdur"
    assert "hospital" not in case


def test_checklist_ticks_are_timestamped_events(client, auth, inc, session):
    to_proposed(client, auth, inc, session)
    h = auth("hospital")
    url = f"/incidents/{inc.id}/hospital/checklist"
    assert client.post(url, json={"item": "bed_reserved", "done": True}, headers=h).status_code == 409
    client.post(f"/incidents/{inc.id}/hospital/accept", headers=h)
    for item in C.CHECKLIST_ITEMS:
        r = client.post(url, json={"item": item, "done": True}, headers=h)
        assert r.status_code == 200 and r.json()["portal"]["checklist"][item]["done"] is True
    assert client.post(url, json={"item": "nope", "done": True}, headers=h).status_code == 422
    evs = [e for e in events(inc.id) if e.type == "CHECKLIST_UPDATED"]
    assert [e.payload["item"] for e in evs] == list(C.CHECKLIST_ITEMS)
    assert all(e.actor_role == "hospital" and e.timestamp for e in evs)


def test_handover_and_average_from_events(client, auth, inc, session):
    to_proposed(client, auth, inc, session)
    confirm(client, auth, inc, session)
    c, h = auth("crew"), auth("hospital")
    assert client.post(f"/incidents/{inc.id}/handover", headers=h).status_code == 409  # not ARRIVED
    for s in ("TRANSPORTING", "ARRIVED"):
        assert client.post(f"/incidents/{inc.id}/status", json={"status": s}, headers=c).status_code == 200
    assert dash(client, auth)["cases"][0]["portal"]["can_hand_over"] is True
    r = client.post(f"/incidents/{inc.id}/handover", headers=h)
    assert r.status_code == 200 and r.json()["status"] == "HANDED_OVER"
    d = dash(client, auth)
    assert d["cases"] == [] and d["handed_over"][0]["code"] == C.CANONICAL_CODE
    assert d["stats"]["sample_count"] >= 1 and d["stats"]["avg_arrival_to_handover_min"] is not None


def test_crew_cannot_hand_over_and_gets_allowed_steps(client, auth, inc, session):
    dispatch_a127(client, auth, inc, session)
    c = auth("crew")
    d = client.get(f"/incidents/{inc.id}?profile=false", headers=c).json()
    assert d["allowed_transitions"] == ["EN_ROUTE"]
    assert "HANDED_OVER" not in d["settable_statuses"]
    assert client.post(f"/incidents/{inc.id}/status", json={"status": "HANDED_OVER"}, headers=c).status_code == 422
    assert client.post(f"/incidents/{inc.id}/handover", headers=c).status_code == 403
    assert client.post(f"/incidents/{inc.id}/status", json={"status": "ON_SCENE"}, headers=c).status_code == 409


def test_crew_vitals_with_symptom_chips(client, auth, inc, session):
    dispatch_a127(client, auth, inc, session)
    c = auth("crew")
    for s in ("EN_ROUTE", "ON_SCENE"):
        client.post(f"/incidents/{inc.id}/status", json={"status": s}, headers=c)
    r = client.post(f"/incidents/{inc.id}/vitals",
                    json={**VITALS, "symptoms": ["sinə ağrısı", "huşun itirilməsi"]}, headers=c)
    assert r.status_code == 201 and r.json()["status"] == "HOSPITAL_PROPOSED"
    assert r.json()["symptoms"].count("sinə ağrısı") == 1 and "huşun itirilməsi" in r.json()["symptoms"]
    ev = [e for e in events(inc.id) if e.type == "VITALS_RECORDED"][-1]
    assert ev.payload["symptoms"] == ["sinə ağrısı", "huşun itirilməsi"]


def test_medical_profile_explicit_read_is_consent_gated_and_logged(client, auth, inc, session):
    dispatch_a127(client, auth, inc, session)
    c = auth("crew")
    n0 = len(session.exec(select(AccessLog).where(AccessLog.resource == "medical_profile")).all())
    d = client.get(f"/incidents/{inc.id}?profile=false", headers=c).json()
    assert d["medical_profile"] is None and d["medical_profile_consent"] is True
    assert len(session.exec(select(AccessLog).where(AccessLog.resource == "medical_profile")).all()) == n0
    r = client.get(f"/incidents/{inc.id}/medical-profile", headers=c)
    assert r.status_code == 200 and r.json()["profile"] is not None
    assert len(session.exec(select(AccessLog).where(AccessLog.resource == "medical_profile")).all()) == n0 + 1
    assert client.get(f"/incidents/{inc.id}/medical-profile", headers=auth("hospital")).status_code == 403
    client.post("/consents", json={"type": "medical_profile", "granted": False}, headers=auth("citizen"))
    assert client.get(f"/incidents/{inc.id}/medical-profile", headers=c).status_code == 403


def test_capacity_save_sets_updated_at_and_resus_beds(client, auth, session):
    hid = session.exec(select(User).where(User.role == "hospital")).first().hospital_id
    before = session.get(Hospital, hid).updated_at
    r = client.patch(f"/hospitals/{hid}/capacity", headers=auth("hospital"),
                     json={"beds_available": 3, "resus_beds": 1, "status": "LIMITED",
                           "capabilities": ["oxygen", "ECG"]})
    assert r.status_code == 200
    out = r.json()
    assert out["resus_beds"] == 1 and out["status"] == "LIMITED" and out["freshness"]["level"] == "green"
    session.expire_all()
    assert session.get(Hospital, hid).updated_at > before
