"""R5 (hospital never sees name/phone) and R8 (consent gating + access logs)."""
from sqlmodel import select

from app.models import AccessLog, Incident, User

NAME, PHONE = "Rauf Həsənov (demo)", "+994 50 000 01 48"


def _inc(session, code):
    return session.exec(select(Incident).where(Incident.code == code)).one()


def test_hospital_cannot_see_name_or_phone(client, auth, session):
    inc = _inc(session, "MR-2026-0112")  # handled by the hospital user's hospital
    h = auth("hospital")
    detail = client.get(f"/incidents/{inc.id}", headers=h)
    listing = client.get("/incidents", params={"include_seeded": True}, headers=h)
    assert detail.status_code == 200 and listing.status_code == 200
    assert any(i["code"] == "MR-2026-0112" for i in listing.json())
    for body in (detail.text, listing.text):
        assert NAME not in body and PHONE not in body
    for key in ("patient_name", "patient_phone", "citizen_id"):
        assert key not in detail.json()
    assert detail.json()["medical_profile"] is None
    # hospital not involved in 0098 -> not visible
    assert client.get(f"/incidents/{_inc(session, 'MR-2026-0098').id}", headers=h).status_code == 404


def test_dispatcher_sees_name_and_read_is_logged(client, auth, session):
    inc = _inc(session, "MR-2026-0112")
    r = client.get(f"/incidents/{inc.id}", headers=auth("dispatcher"))
    assert r.json()["patient_name"] == NAME and r.json()["patient_phone"] == PHONE
    session.expire_all()
    logs = session.exec(select(AccessLog).where(AccessLog.incident_id == inc.id)).all()
    assert {(l.actor_role, l.resource) for l in logs} >= {("dispatcher", "incident")}


def test_hospital_read_is_logged_and_visible_to_citizen(client, auth, session):
    inc = _inc(session, "MR-2026-0112")
    client.get(f"/incidents/{inc.id}", headers=auth("hospital"))
    log = client.get("/citizens/me/access-log", headers=auth("citizen")).json()
    assert any(e["actor_role"] == "hospital" and e["incident_code"] == "MR-2026-0112"
               for e in log["entries"])


def test_medical_profile_consent_gating(client, auth, session):
    inc = _inc(session, "MR-2026-0112")
    d, c = auth("dispatcher"), auth("citizen")
    r = client.get(f"/incidents/{inc.id}", headers=d).json()
    assert r["medical_profile_consent"] is True and r["medical_profile"]["blood_type"] == "A+"
    session.expire_all()
    assert session.exec(select(AccessLog).where(AccessLog.resource == "medical_profile")).first()

    assert client.post("/consents", json={"type": "medical_profile", "granted": False},
                       headers=c).json()["medical_profile"] is False
    r = client.get(f"/incidents/{inc.id}", headers=d).json()
    assert r["medical_profile"] is None and r["medical_profile_consent"] is False
    # admin never gets the profile, even with consent
    client.post("/consents", json={"type": "medical_profile", "granted": True}, headers=c)
    assert client.get(f"/incidents/{inc.id}", headers=auth("admin")).json()["medical_profile"] is None


def test_citizen_medical_profile_get_put(client, auth):
    c = auth("citizen")
    assert client.get("/medical-profile", headers=c).json()["profile"]["blood_type"] == "A+"
    r = client.put("/medical-profile", json={"blood_type": "B-", "allergies": "yoxdur"}, headers=c)
    assert r.status_code == 200 and r.json()["profile"]["blood_type"] == "B-"
    assert client.put("/medical-profile", json={"blood_type": "Z"}, headers=c).status_code == 422
    assert client.get("/medical-profile", headers=auth("dispatcher")).status_code == 403


def test_citizen_sees_only_own_incidents(client, auth, session):
    other = _inc(session, "MR-2026-0001")  # simulated city incident, no citizen
    assert client.get(f"/incidents/{other.id}", headers=auth("citizen")).status_code == 404
    hist = client.get("/citizens/me/history", headers=auth("citizen")).json()
    assert [h["code"] for h in hist] == ["MR-2026-0112", "MR-2026-0098"]


def test_citizen_history_detail_has_reasons_vitals_and_seeded_access_log(client, auth, session):
    c = auth("citizen")
    for code in ("MR-2026-0112", "MR-2026-0098"):
        d = client.get(f"/incidents/{_inc(session, code).id}?profile=false", headers=c).json()
        hd = [x for x in d["dispatch_decisions"] if x["kind"] == "HOSPITAL"][-1]
        chosen = next(s for s in hd["scores"] if s["id"] == hd["chosen_id"])
        assert chosen["reasons"] and (hd["chosen_id"] == hd["recommended_id"] or hd["override_reason"])
        assert d["vitals"][0]["assessment"] and d["vitals"][0]["recorded_at"]
        assert "patient_name" in d  # citizen reads own data; self-reads are not logged
    log = client.get("/citizens/me/access-log", headers=c).json()
    seen = {(e["actor_role"], e["resource"], e["incident_code"]) for e in log["entries"]}
    assert {("dispatcher", "incident", "MR-2026-0098"), ("crew", "medical_profile", "MR-2026-0112"),
            ("hospital", "incident", "MR-2026-0112")} <= seen
    assert ("hospital", "incident", "MR-2026-0098") not in seen  # R5: uninvolved hospital
