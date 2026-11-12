"""API tests: recommendations, dispatcher decisions, reroute, demo events, auto-play, R1."""
import asyncio
from datetime import datetime

import pytest
from sqlmodel import Session, select

from app import canonical as C
from app.db import engine
from app.models import Ambulance, DispatchDecision, Hospital, HospitalAssignment, Incident, IncidentEvent
from app.seed import create_canonical_incident
from app.services import autoplay
from app.services.transitions import SYSTEM, Actor, TransitionError, transition

VITALS = {**C.CANONICAL_VITALS, "assessment": C.CANONICAL_ASSESSMENT}


@pytest.fixture(autouse=True)
def _speed(monkeypatch):
    monkeypatch.setenv("DEMO_SPEED", "6")


@pytest.fixture()
def inc(session):
    return create_canonical_incident(session)


def ids(session) -> dict:
    out = {a.code: a.id for a in session.exec(select(Ambulance)).all()}
    out.update({h.name: h.id for h in session.exec(select(Hospital)).all()})
    return out


def events(inc_id: int) -> list[IncidentEvent]:
    with Session(engine) as s:
        return s.exec(select(IncidentEvent).where(IncidentEvent.incident_id == inc_id)
                      .order_by(IncidentEvent.id)).all()


def dispatch_a127(client, auth, inc, session):
    r = client.post(f"/incidents/{inc.id}/dispatch",
                    json={"ambulance_id": ids(session)["A-127"], "quick": True},
                    headers=auth("dispatcher"))
    assert r.status_code == 200, r.text
    return r.json()


def to_proposed(client, auth, inc, session):
    dispatch_a127(client, auth, inc, session)
    c = auth("crew")
    for s in ("EN_ROUTE", "ON_SCENE"):
        assert client.post(f"/incidents/{inc.id}/status", json={"status": s}, headers=c).status_code == 200
    r = client.post(f"/incidents/{inc.id}/vitals", json=VITALS, headers=c)
    assert r.status_code == 201 and r.json()["status"] == "HOSPITAL_PROPOSED"
    return r.json()


# ---------------------------------------------------------------- recommendations
def test_recommendations_endpoint(client, auth, inc, session):
    d = auth("dispatcher")
    r = client.get(f"/incidents/{inc.id}/recommendations", headers=d).json()
    assert r["ambulance"]["recommended_code"] == "A-127" and r["ambulance"]["stage_open"]
    assert r["hospital"]["locked"] and r["hospital"]["reason"] == "Briqadanın həyati göstəriciləri gözlənilir"
    assert client.get(f"/incidents/{inc.id}/recommendations", headers=auth("crew")).status_code == 403
    to_proposed(client, auth, inc, session)
    h = client.get(f"/incidents/{inc.id}/recommendations", headers=d).json()["hospital"]
    assert not h["locked"] and h["stage_open"]
    assert [c["labels"] for c in h["candidates"]] == [["Ən sürətli uyğun"], ["Ən ixtisaslaşmış"], []]
    assert h["preliminary_assessment"]["assessment"] == "şübhəli koronar sindrom"


# ---------------------------------------------------------------- R1 + dispatch
@pytest.mark.parametrize("role", ["crew", "hospital", "citizen", "admin"])
def test_r1_only_dispatcher_can_dispatch_endpoint(client, auth, inc, session, role):
    r = client.post(f"/incidents/{inc.id}/dispatch", json={"ambulance_id": ids(session)["A-127"]},
                    headers=auth(role))
    assert r.status_code == 403
    session.refresh(inc)
    assert inc.status == "CREATED"


@pytest.mark.parametrize("role", ["crew", "hospital", "citizen", "admin", "system"])
def test_r1_transition_rejects_non_dispatcher(session, inc, role):
    amb = ids(session)["A-127"]
    for target in ("DISPATCHED",):
        with pytest.raises(TransitionError, match=f"Role {role}"):
            transition(session, inc, target, Actor(role), {"ambulance_id": amb})
    assert inc.status == "CREATED"


def test_r1_system_only_on_seed_path(session, inc):
    amb = ids(session)["A-127"]
    transition(session, inc, "DISPATCHED", SYSTEM, {"ambulance_id": amb}, at=datetime(2026, 1, 1))
    assert inc.status == "DISPATCHED"


def test_dispatch_override_reason_and_decision(client, auth, inc, session):
    d, i = auth("dispatcher"), ids(session)
    r = client.post(f"/incidents/{inc.id}/dispatch", json={"ambulance_id": i["A-103"]}, headers=d)
    assert r.status_code == 422 and "override_reason" in r.text
    r = client.post(f"/incidents/{inc.id}/dispatch",
                    json={"ambulance_id": i["A-103"], "override_reason": "A-127 texniki baxışda"},
                    headers=d)
    assert r.status_code == 200 and r.json()["status"] == "DISPATCHED"
    dec = r.json()["dispatch_decisions"][0]
    assert (dec["recommended_id"], dec["chosen_id"], dec["override_reason"]) == \
        (i["A-127"], i["A-103"], "A-127 texniki baxışda")
    assert dec["scores"][0]["id"] == i["A-127"]
    ev = r.json()["timeline"][-1]
    assert ev["actor_role"] == "dispatcher" and ev["payload"]["override_reason"]
    assert client.post(f"/incidents/{inc.id}/dispatch", json={"ambulance_id": i["A-127"]},
                       headers=d).status_code == 409  # already dispatched


def test_position_phase_starts_at_dispatch_and_clamps(client, auth, inc, session, monkeypatch):
    data = dispatch_a127(client, auth, inc, session)
    amb = data["ambulance"]
    assert amb["route"]["to"] == "scene" and len(amb["route"]["points"]) >= 15
    assert amb["position"]["phase"] == "to_scene" and amb["position"]["eta_remaining_min"] <= 7
    monkeypatch.setenv("DEMO_SPEED", "100000")  # far past the phase end
    a = next(a for a in client.get("/ambulances", headers=auth("dispatcher")).json()
             if a["code"] == "A-127")
    assert a["status"] == "BUSY" and a["position"]["progress"] == 1.0
    assert a["position"]["eta_remaining_min"] == 0.0
    assert [a["position"]["lat"], a["position"]["lng"]] == amb["route"]["points"][-1]
    # the clock never changes the status; only crew buttons do
    assert client.get(f"/incidents/{inc.id}", headers=auth("dispatcher")).json()["status"] == "DISPATCHED"


# ---------------------------------------------------------------- traffic jam / reroute
def test_traffic_jam_suggests_a103_and_accept_reassigns(client, auth, inc, session):
    dispatch_a127(client, auth, inc, session)
    assert client.post("/demo/traffic-jam", headers=auth("dispatcher")).status_code == 403
    r = client.post("/demo/traffic-jam", headers=auth("admin"))
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["status"] == "DISPATCHED"  # the system does NOT reassign by itself
    sug = body["pending_reroute"]
    assert sug["alternative"]["code"] == "A-103" and sug["alternative"]["saving_min"] == pytest.approx(3, abs=0.2)
    assert sug["requires_confirmation"] and sug["demo"] and "A-103" in sug["message"]
    assert body["ambulance"]["route"]["traffic"] == "heavy"
    assert body["ambulance"]["position"]["eta_remaining_min"] == pytest.approx(12, abs=0.2)

    assert client.post(f"/incidents/{inc.id}/reroute/accept", headers=auth("crew")).status_code == 403
    r = client.post(f"/incidents/{inc.id}/reroute/accept", headers=auth("dispatcher"))
    assert r.status_code == 200, r.text
    out, i = r.json(), ids(session)
    assert out["status"] == "DISPATCHED" and out["ambulance"]["code"] == "A-103"
    assert out["pending_reroute"] is None
    ev = out["timeline"][-1]
    assert ev["type"] == "AMBULANCE_REASSIGNED" and ev["status"] == "DISPATCHED"
    assert ev["actor_role"] == "dispatcher" and ev["payload"]["from_ambulance_id"] == i["A-127"]
    assert out["dispatch_decisions"][-1]["chosen_id"] == i["A-103"]
    session.expire_all()
    assert session.get(Ambulance, i["A-127"]).status == "IDLE"
    assert session.get(Ambulance, i["A-103"]).status == "BUSY"
    assert client.post(f"/incidents/{inc.id}/reroute/accept",
                       headers=auth("dispatcher")).status_code == 409  # nothing pending


def test_traffic_jam_reject_keeps_ambulance(client, auth, inc, session):
    dispatch_a127(client, auth, inc, session)
    assert client.post(f"/incidents/{inc.id}/reroute/reject", headers=auth("dispatcher")).status_code == 409
    client.post("/demo/traffic-jam", json={"incident_id": inc.id}, headers=auth("admin"))
    r = client.post(f"/incidents/{inc.id}/reroute/reject", headers=auth("dispatcher")).json()
    assert r["ambulance"]["code"] == "A-127" and r["pending_reroute"] is None
    assert r["timeline"][-1]["type"] == "REROUTE_REJECTED"


def test_traffic_jam_needs_moving_ambulance(client, auth, inc):
    assert client.post("/demo/traffic-jam", headers=auth("admin")).status_code == 404


# ---------------------------------------------------------------- stale hospital
def test_stale_hospital_penalizes_ranking(client, auth, inc, session):
    to_proposed(client, auth, inc, session)
    assert client.post("/demo/stale-hospital", headers=auth("dispatcher")).status_code == 403
    h = client.post("/demo/stale-hospital", headers=auth("admin")).json()
    assert h["name"] == C.HOSPITALS[0]["name"] and h["freshness"]["level"] == "yellow"
    assert 19.5 <= h["freshness"]["minutes_ago"] <= 21
    rec = client.get(f"/incidents/{inc.id}/recommendations", headers=auth("dispatcher")).json()["hospital"]
    stale = next(c for c in rec["candidates"] if c["id"] == h["id"])
    assert stale["freshness"]["penalty"] > 0 and not stale["recommended"]
    assert "Ən sürətli uyğun" in stale["labels"]  # still the fastest, but no longer ranked first


# ---------------------------------------------------------------- hospital stage
def test_hospital_confirm_rules(client, auth, inc, session):
    d, i = auth("dispatcher"), ids(session)
    dispatch_a127(client, auth, inc, session)
    c = auth("crew")
    for s in ("EN_ROUTE", "ON_SCENE"):
        client.post(f"/incidents/{inc.id}/status", json={"status": s}, headers=c)
    bk = i["Bakı Klinik Tibbi Mərkəz"]
    r = client.post(f"/incidents/{inc.id}/hospital", json={"hospital_id": bk}, headers=d)
    assert r.status_code == 409 and "həyati göstəriciləri" in r.json()["detail"]  # R1: after vitals
    client.post(f"/incidents/{inc.id}/vitals", json=VITALS, headers=c)
    assert client.post(f"/incidents/{inc.id}/hospital", json={"hospital_id": bk},
                       headers=c).status_code == 403
    resp = i["Respublika Kardiologiya Mərkəzi"]
    assert client.post(f"/incidents/{inc.id}/hospital", json={"hospital_id": resp},
                       headers=d).status_code == 422
    r = client.post(f"/incidents/{inc.id}/hospital",
                    json={"hospital_id": resp, "override_reason": "Angioqrafiya lazımdır"}, headers=d)
    assert r.status_code == 200 and r.json()["status"] == "HOSPITAL_CONFIRMED"
    assert r.json()["hospital"]["id"] == resp
    statuses = {a["hospital_id"]: a["status"] for a in r.json()["hospital_assignments"]}
    assert statuses == {bk: "DECLINED", resp: "CONFIRMED"}
    assert r.json()["timeline"][-1]["actor_role"] == "dispatcher"


def test_hospital_ineligible_rejected(client, auth, inc, session):
    to_proposed(client, auth, inc, session)
    mk = ids(session)["Mərkəzi Klinika Xəstəxanası"]
    with Session(engine) as s:
        h = s.get(Hospital, mk)
        h.capabilities = ["oxygen"]
        s.add(h)
        s.commit()
    r = client.post(f"/incidents/{inc.id}/hospital",
                    json={"hospital_id": mk, "override_reason": "x y"}, headers=auth("dispatcher"))
    assert r.status_code == 422 and "Kardiologiya" in r.json()["detail"]


def test_demo_hospital_decline_suggests_next(client, auth, inc, session):
    to_proposed(client, auth, inc, session)
    i = ids(session)
    assert client.post("/demo/hospital-decline", headers=auth("dispatcher")).status_code == 403
    r = client.post("/demo/hospital-decline", headers=auth("admin"))
    assert r.status_code == 200, r.text
    out = r.json()
    assert out["status"] == "HOSPITAL_PROPOSED"
    assert out["hospital"]["id"] == i["Respublika Kardiologiya Mərkəzi"]
    types = [(e["type"], e["status"], e["actor_role"]) for e in out["timeline"][-2:]]
    assert types == [("HOSPITAL_DECLINED", "ON_SCENE", "hospital"),
                     ("STATUS_CHANGE", "HOSPITAL_PROPOSED", "system")]
    assert out["timeline"][-2]["payload"]["demo"] is True
    rec = client.get(f"/incidents/{inc.id}/recommendations", headers=auth("dispatcher")).json()
    declined = next(c for c in rec["hospital"]["candidates"] if c["id"] == i["Bakı Klinik Tibbi Mərkəz"])
    assert not declined["eligible"] and "imtina" in declined["reasons"][-1]
    # the dispatcher still has to confirm
    r = client.post(f"/incidents/{inc.id}/hospital",
                    json={"hospital_id": i["Respublika Kardiologiya Mərkəzi"]}, headers=auth("dispatcher"))
    assert r.status_code == 200 and r.json()["status"] == "HOSPITAL_CONFIRMED"


def test_hospital_user_decline_endpoint(client, auth, inc, session):
    to_proposed(client, auth, inc, session)  # proposed = Bakı Klinik (the demo hospital user)
    hh = auth("hospital")
    assert client.post(f"/incidents/{inc.id}/hospital/decline", json={"reason": ""},
                       headers=hh).status_code == 422
    r = client.post(f"/incidents/{inc.id}/hospital/decline", json={"reason": "Yer yoxdur"}, headers=hh)
    assert r.status_code == 200
    with Session(engine) as s:
        a = s.exec(select(HospitalAssignment).where(HospitalAssignment.incident_id == inc.id,
                                                     HospitalAssignment.status == "DECLINED")).one()
        assert a.decline_reason == "Yer yoxdur"
        assert s.get(Incident, inc.id).hospital_id != a.hospital_id


# ---------------------------------------------------------------- auto-play
def test_auto_play_runs_through_transition_as_dispatcher(client, auth, inc):
    async def no_sleep(_):
        return None

    asyncio.run(autoplay.run(inc.id, sleep=no_sleep, speed=6))
    assert autoplay.STATE["error"] is None and autoplay.STATE["step"] == "HANDED_OVER"
    evs = events(inc.id)
    status_evs = [e for e in evs if e.type == "STATUS_CHANGE"]
    assert [e.status for e in status_evs] == ["CREATED", "DISPATCHED", "EN_ROUTE", "ON_SCENE",
                                              "HOSPITAL_PROPOSED", "HOSPITAL_CONFIRMED",
                                              "TRANSPORTING", "ARRIVED", "HANDED_OVER"]
    by = {e.status: e for e in status_evs}
    for s in ("DISPATCHED", "HOSPITAL_CONFIRMED"):  # no faked autonomy
        assert by[s].actor_role == "dispatcher" and by[s].payload["demo"] is True
    assert not any(e.actor_role == "system" and e.status in ("DISPATCHED", "HOSPITAL_CONFIRMED")
                   for e in evs)
    detail = client.get(f"/incidents/{inc.id}", headers=auth("dispatcher")).json()
    assert detail["demo_mode"] == {"auto_play": True, "banner": "Demo avtomatik rejim"}
    assert detail["ambulance"]["code"] == "A-127"
    assert detail["hospital"]["name"] == "Bakı Klinik Tibbi Mərkəz"


def test_auto_play_endpoint_admin_only(client, auth):
    assert client.post("/demo/auto-play", headers=auth("dispatcher")).status_code == 403
    r = client.post("/demo/auto-play", headers=auth("admin"))
    assert r.status_code == 202 and r.json()["running"] and r.json()["banner"] == "Demo avtomatik rejim"
    assert client.get("/demo/auto-play", headers=auth("admin")).json()["incident_id"] == r.json()["incident_id"]
    assert client.delete("/demo/auto-play", headers=auth("admin")).json()["running"] is False


def test_live_incident_without_autoplay_has_no_banner(client, auth, inc):
    d = client.get(f"/incidents/{inc.id}", headers=auth("dispatcher")).json()
    assert d["demo_mode"]["auto_play"] is False and d["pending_reroute"] is None


def test_decisions_persisted(client, auth, inc, session):
    dispatch_a127(client, auth, inc, session)
    with Session(engine) as s:
        dec = s.exec(select(DispatchDecision).where(DispatchDecision.incident_id == inc.id)).one()
        assert dec.recommended_id == dec.chosen_id and dec.override_reason is None and dec.scores
