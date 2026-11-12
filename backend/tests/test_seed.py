"""Seed must match the canonical scenario (SPEC §6) exactly."""
from sqlmodel import select

from app import canonical as C
from app.models import Ambulance, Hospital, Incident, IncidentEvent, User, VitalsReading

FULL = ["CREATED", "DISPATCHED", "EN_ROUTE", "ON_SCENE", "HOSPITAL_PROPOSED", "HOSPITAL_CONFIRMED",
        "TRANSPORTING", "ARRIVED", "HANDED_OVER", "CLOSED"]


def test_ambulances(session):
    ambs = {a.code: a for a in session.exec(select(Ambulance)).all()}
    assert set(ambs) == {"A-142", "A-127", "A-103", "A-118", "A-131"}
    expected = {"A-142": ("BLS", 2.0, "heavy", 12), "A-127": ("ALS", 4.0, "medium", 7),
                "A-103": ("ALS", 5.6, "light", 9)}
    for code, (typ, km, traffic, eta) in expected.items():
        a, r = ambs[code], ambs[code].route_polyline
        assert (a.type, r["distance_km"], r["traffic"], r["eta_min"]) == (typ, km, traffic, eta)
        assert len(r["points"]) >= 15
        assert r["points"][-1] == [C.SCENE["lat"], C.SCENE["lng"]]
    assert all(a.status == "IDLE" for a in ambs.values())


def test_hospitals_and_routes(session):
    hs = {h.name: h for h in session.exec(select(Hospital)).all()}
    assert hs["Bakı Klinik Tibbi Mərkəz"].beds_available == 4
    assert hs["Mərkəzi Klinika Xəstəxanası"].beds_available == 2
    assert hs["Respublika Kardiologiya Mərkəzi"].beds_available == 6
    assert set(hs["Bakı Klinik Tibbi Mərkəz"].capabilities) == {
        "oxygen", "monitoring", "ECG", "resuscitation", "cardiology"}
    assert "angiography" in hs["Respublika Kardiologiya Mərkəzi"].capabilities
    assert "angiography" not in hs["Mərkəzi Klinika Xəstəxanası"].capabilities
    assert all(h.is_demo and h.updated_at for h in hs.values())
    etas = {name: C.hospital_route(name)["eta_min"] for name in hs}
    assert etas == {"Bakı Klinik Tibbi Mərkəz": 12, "Respublika Kardiologiya Mərkəzi": 14,
                    "Mərkəzi Klinika Xəstəxanası": 17}
    # canonical timeline: transporting 09:58 -> arrived 10:10 = Bakı Klinik ETA
    t = dict((s, hm) for hm, s in C.CANONICAL_TIMELINE)
    mins = lambda hm: int(hm[:2]) * 60 + int(hm[3:])
    assert mins(t["ARRIVED"]) - mins(t["TRANSPORTING"]) == etas["Bakı Klinik Tibbi Mərkəz"]
    labels = {h["name"]: h["label"] for h in C.HOSPITALS}
    assert labels["Bakı Klinik Tibbi Mərkəz"] == "Ən sürətli uyğun"
    assert labels["Respublika Kardiologiya Mərkəzi"] == "Ən ixtisaslaşmış"
    # approach (A-127) + transport = 8,2 km "Ümumi məsafə" shown on mobile
    assert round(C.approach_route("A-127")["distance_km"] + C.hospital_route(
        "Bakı Klinik Tibbi Mərkəz")["distance_km"], 1) == 8.2
    assert all(len(C.hospital_route(n)["points"]) >= 15 for n in hs)


def test_history_full_timelines(session):
    for code, symptom in (("MR-2026-0112", "nəfəs çətinliyi"), ("MR-2026-0098", "travma")):
        inc = session.exec(select(Incident).where(Incident.code == code)).one()
        assert inc.symptoms == [symptom] and inc.status == "CLOSED" and inc.is_seeded
        evs = session.exec(select(IncidentEvent).where(IncidentEvent.incident_id == inc.id)
                           .order_by(IncidentEvent.timestamp, IncidentEvent.id)).all()
        assert [e.status for e in evs if e.type == "STATUS_CHANGE"] == FULL
        assert any(e.type == "VITALS_RECORDED" for e in evs)
        assert session.exec(select(VitalsReading).where(VitalsReading.incident_id == inc.id)).first()


def test_city_incidents_and_users(session):
    city = session.exec(select(Incident).where(Incident.is_seeded == True,  # noqa: E712
                                               Incident.citizen_id == None)).all()  # noqa: E711
    assert len(city) == 30
    assert len({i.address.split(",")[1] for i in city}) >= 8  # spread across districts
    assert len({i.created_at.hour for i in city}) >= 8  # and hours
    assert all("simulyasiya" in i.address for i in city)
    roles = {u.role for u in session.exec(select(User)).all()}
    assert roles == {"citizen", "dispatcher", "hospital", "crew", "admin"}
    crew = session.exec(select(User).where(User.role == "crew")).one()
    assert session.get(Ambulance, crew.ambulance_id).code == "A-127"
    assert session.exec(select(Incident).where(Incident.code == C.CANONICAL_CODE)).first() is None


def test_demo_new_incident_is_canonical(client, auth):
    r = client.post("/demo/new-incident", headers=auth("dispatcher"))
    assert r.status_code == 201
    j = r.json()
    assert (j["code"], j["status"], j["priority"], j["patient_sex"], j["patient_age"]) == (
        "MR-2026-0148", "CREATED", "HIGH", "male", 58)
    assert j["symptoms"] == ["sinə ağrısı", "nəfəs çətinliyi", "ümumi halsızlıq"]
    assert j["address"] == "Bakı ş., Nəsimi r., Səməd Vurğun küç. 15"
    assert (j["lat"], j["lng"]) == (40.4093, 49.8671) and j["is_seeded"] is False
    # idempotent: re-create replaces it
    assert client.post("/demo/new-incident", headers=auth("dispatcher")).status_code == 201
    live = client.get("/incidents", headers=auth("dispatcher")).json()
    assert [i["code"] for i in live] == ["MR-2026-0148"]
    assert client.post("/demo/new-incident", headers=auth("citizen")).status_code == 403
