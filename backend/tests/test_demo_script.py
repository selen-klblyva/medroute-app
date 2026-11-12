"""P8: /demo script indicator + field step (never a dispatcher decision), incident audit detail."""
from sqlmodel import select

from app import canonical as C
from app.models import Ambulance, Hospital


def _ids(session) -> dict:
    out = {a.code: a.id for a in session.exec(select(Ambulance)).all()}
    out.update({h.name: h.id for h in session.exec(select(Hospital)).all()})
    return out


def _state(client, auth) -> dict:
    r = client.get("/demo/state", headers=auth("admin"))
    assert r.status_code == 200, r.text
    return r.json()


def _step(client, auth, expect: int = 200) -> dict:
    r = client.post("/demo/step", headers=auth("admin"))
    assert r.status_code == expect, r.text
    return r.json()


def test_demo_state_and_step_are_admin_only(client, auth):
    for role in ("dispatcher", "crew", "hospital", "citizen"):
        assert client.get("/demo/state", headers=auth(role)).status_code == 403
        assert client.post("/demo/step", headers=auth(role)).status_code == 403
    s = _state(client, auth)
    assert s["incident"] is None and s["current_step"] == "call"
    assert _step(client, auth, 404)


def test_full_demo_script_dispatcher_still_decides(client, auth, session):
    i, d = _ids(session), auth("dispatcher")
    inc = client.post("/demo/new-incident", headers=auth("admin")).json()
    s = _state(client, auth)
    assert s["incident"]["code"] == C.CANONICAL_CODE and s["current_step"] == "dispatch"
    assert s["waiting_for"] == "dispatcher" and s["next_field_action"] is None
    _step(client, auth, 409)  # R1: the panel never dispatches

    r = client.post(f"/incidents/{inc['id']}/dispatch", json={"ambulance_id": i["A-127"], "quick": True}, headers=d)
    assert r.status_code == 200
    assert _state(client, auth)["current_step"] == "traffic"

    # (a) traffic jam -> reroute suggestion blocks field steps until the dispatcher decides
    assert client.post("/demo/traffic-jam", headers=auth("admin")).status_code == 200
    s = _state(client, auth)
    assert s["pending_reroute"] and s["waiting_for"] == "dispatcher"
    route = client.get(f"/incidents/{inc['id']}", headers=d).json()["ambulance"]["route"]
    assert route["jam"] is True and route["traffic"] == "heavy"  # red route + citizen notice
    _step(client, auth, 409)
    assert client.post(f"/incidents/{inc['id']}/reroute/reject", headers=d).status_code == 200

    assert _step(client, auth)["status"] == "ON_SCENE"  # DISPATCHED -> EN_ROUTE -> ON_SCENE
    out = _step(client, auth)  # canonical vitals -> system PROPOSES (not a decision)
    assert out["status"] == "HOSPITAL_PROPOSED" and out["hospital"]["name"] == C.HOSPITALS[0]["name"]

    # (c) stale -> red + ranking change; (d) decline -> next suggestion, still unconfirmed
    assert client.post("/demo/stale-hospital", headers=auth("admin")).json()["freshness"]["level"] == "red"
    rec = client.get(f"/incidents/{inc['id']}/recommendations", headers=d).json()["hospital"]
    assert rec["recommended_id"] == i["Respublika Kardiologiya Mərkəzi"] and rec["fastest_id"] == i[C.HOSPITALS[0]["name"]]
    out = client.post("/demo/hospital-decline", headers=auth("admin")).json()
    assert out["status"] == "HOSPITAL_PROPOSED" and out["hospital"]["name"] == "Respublika Kardiologiya Mərkəzi"
    assert not any(a["status"] == "CONFIRMED" for a in out["hospital_assignments"])
    s = _state(client, auth)
    assert s["current_step"] == "confirm" and s["waiting_for"] == "dispatcher"
    _step(client, auth, 409)

    r = client.post(f"/incidents/{inc['id']}/hospital",
                    json={"hospital_id": i["Respublika Kardiologiya Mərkəzi"]}, headers=d)
    assert r.status_code == 200
    for expected in ("TRANSPORTING", "ARRIVED", "HANDED_OVER"):
        assert _step(client, auth)["status"] == expected
    s = _state(client, auth)
    assert all(st["state"] == "done" for st in s["steps"]) and s["waiting_for"] is None

    # Incident detail for the audit page: actors, decisions with labels, durations.
    det = client.get(f"/incidents/{inc['id']}", headers=d).json()
    assert det["durations"]["response_min"] is not None and det["durations"]["transport_min"] is not None
    disp = next(e for e in det["timeline"] if e["status"] == "DISPATCHED")
    assert disp["actor_role"] == "dispatcher" and disp["actor_name"]
    amb = next(x for x in det["dispatch_decisions"] if x["kind"] == "AMBULANCE")
    assert amb["recommended_label"] == amb["chosen_label"] == "A-127" and amb["followed"] and amb["chosen_reasons"]
    hosp = next(x for x in det["dispatch_decisions"] if x["kind"] == "HOSPITAL")
    assert hosp["chosen_label"] == "Respublika Kardiologiya Mərkəzi"
    declined = next(a for a in det["hospital_assignments"] if a["status"] == "DECLINED")
    assert declined["hospital_name"] == C.HOSPITALS[0]["name"] and declined["decline_reason"]

    # Hospitals still never see staff/patient names (R5) nor decisions.
    h = client.get(f"/incidents/{inc['id']}", headers=auth("hospital")).json()
    assert "patient_name" not in h and "dispatch_decisions" not in h
    assert all("actor_name" not in e for e in h["timeline"])

    audit = client.get("/audit", headers=auth("admin")).json()
    row = next(x for x in audit["dispatch_decisions"] if x["incident_id"] == inc["id"] and x["kind"] == "AMBULANCE")
    assert row["incident_code"] == C.CANONICAL_CODE and row["chosen_label"] == "A-127"
    assert any(x["incident_code"] == C.CANONICAL_CODE and x["actor_name"] for x in audit["access_logs"])
