"""Canonical scenario + history + 30 simulated city incidents (SPEC section 6).

Run: python -m app.seed   (drops and recreates all tables)

Seeded history and city incidents use fixed canonical times (Baku local -> UTC).
The live canonical incident MR-2026-0148 is created by POST /demo/new-incident with
real timestamps (never mixed with seeded times in one timeline).
"""
import random
from datetime import datetime, timedelta

from sqlmodel import Session, delete, select

from app import canonical as C
from app.auth import hash_password
from app.config import get_settings
from app.db import create_db, drop_db, engine
from app.models import (
    AccessLog, Ambulance, Consent, DispatchDecision, Hospital, HospitalAssignment, Incident,
    IncidentEvent, MedicalProfile, User, VitalsReading, utcnow,
)
from app.services.recommendations import hospital_recs
from app.services.transitions import SYSTEM, Actor, open_incident, record_event, transition
from app.services.workflow import _scores as workflow_scores

# Demo history: the dispatcher chose a hospital other than the top-ranked one (R1 allows it
# with a reason).
HISTORY_OVERRIDE_REASON = "Travma profili üzrə qəbul (dispetçer qərarı)"

DEMO_USERS = [
    # role, email, full_name, phone (all fictional)
    ("citizen", "citizen@medroute.demo", "Rauf Həsənov (demo)", "+994 50 000 01 48"),
    ("dispatcher", "dispatcher@medroute.demo", "Dispetçer Demo", "+994 12 000 01 03"),
    ("hospital", "hospital@medroute.demo", "Qəbul şöbəsi Demo", "+994 12 000 02 00"),
    ("crew", "crew@medroute.demo", "Briqada A-127 Demo", "+994 55 000 01 27"),
    ("admin", "admin@medroute.demo", "Admin Demo", "+994 12 000 00 01"),
]

CITY_DISTRICTS = {
    "Nəsimi": (40.3950, 49.8500), "Yasamal": (40.3880, 49.8150),
    "Nərimanov": (40.4100, 49.8800), "Səbail": (40.3600, 49.8300),
    "Xətai": (40.3850, 49.9100), "Binəqədi": (40.4600, 49.8300),
    "Nizami": (40.4000, 49.9500), "Sabunçu": (40.4400, 49.9500),
    "Suraxanı": (40.4200, 50.0500), "Xəzər": (40.4500, 50.1000),
    "Qaradağ": (40.3250, 49.7300),
}
CITY_SYMPTOMS = [
    ["sinə ağrısı"], ["nəfəs çətinliyi"], ["travma"], ["huşun itirilməsi"],
    ["yüksək hərarət"], ["qarın ağrısı"], ["insult əlamətləri"], ["allergik reaksiya"],
]
HOUR_WEIGHTS = [1, 1, 1, 1, 1, 1, 2, 3, 5, 6, 5, 4, 3, 3, 3, 4, 4, 5, 6, 6, 5, 3, 2, 1]


def _play(session: Session, inc: Incident, start: datetime, steps: list[tuple],
          crew: Actor, hospital_actor: Actor) -> None:
    """Drive a seeded incident through transition() at fixed times.

    steps: (offset_min, status | "VITALS", payload)
    """
    actors = {"DISPATCHED": SYSTEM, "EN_ROUTE": crew, "ON_SCENE": crew,
              "HOSPITAL_PROPOSED": SYSTEM, "HOSPITAL_CONFIRMED": SYSTEM,
              "TRANSPORTING": crew, "ARRIVED": crew, "HANDED_OVER": hospital_actor,
              "CLOSED": SYSTEM, "CANCELLED": SYSTEM}
    for offset, status, payload in steps:
        at = start + timedelta(minutes=offset)
        if status == "VITALS":
            session.add(VitalsReading(incident_id=inc.id, crew_user_id=crew.id,
                                      recorded_at=at, **payload))
            record_event(session, inc, "VITALS_RECORDED", crew, payload, at=at)
        else:
            transition(session, inc, status, actors[status], payload, at=at)


def _full_steps(amb_id: int, hosp_id: int, vitals: dict | None, d: dict) -> list[tuple]:
    t = 0.0
    steps = []
    for key, status, payload in [
        ("dispatch", "DISPATCHED", {"ambulance_id": amb_id}),
        ("en_route", "EN_ROUTE", {}),
        ("scene", "ON_SCENE", {}),
        ("vitals", "VITALS", vitals),
        ("proposed", "HOSPITAL_PROPOSED", {"hospital_id": hosp_id}),
        ("confirmed", "HOSPITAL_CONFIRMED", {"hospital_id": hosp_id}),
        ("transporting", "TRANSPORTING", {}),
        ("arrived", "ARRIVED", {}),
        ("handed", "HANDED_OVER", {}),
        ("closed", "CLOSED", {}),
    ]:
        t += d[key]
        if status == "VITALS" and not payload:
            continue
        steps.append((t, status, payload))
    return steps


def _history_extras(session: Session, inc: Incident, start: datetime, amb_id: int,
                    hosp_id: int) -> None:
    done = {k: {"done": True, "at": None} for k in C.CHECKLIST_ITEMS}
    session.add(HospitalAssignment(incident_id=inc.id, hospital_id=hosp_id, status="CONFIRMED",
                                   checklist=done, created_at=start, updated_at=start))
    session.add(DispatchDecision(incident_id=inc.id, kind="AMBULANCE", recommended_id=amb_id,
                                 chosen_id=amb_id, created_at=start, scores=[]))
    # Hospital decision: the same rule-based ranking snapshot a live decision stores, so the
    # citizen history detail can show "why this hospital" (reasons) for seeded incidents too.
    session.flush()
    recs = hospital_recs(session, inc)
    recommended = recs["recommended_id"] or hosp_id
    override = None if recommended == hosp_id else HISTORY_OVERRIDE_REASON
    session.add(DispatchDecision(incident_id=inc.id, kind="HOSPITAL", recommended_id=recommended,
                                 chosen_id=hosp_id, override_reason=override, created_at=start,
                                 scores=workflow_scores(recs)))


def seed(session: Session) -> dict:
    settings = get_settings()
    now = utcnow()

    hospitals = {}
    for i, h in enumerate(C.HOSPITALS):
        row = Hospital(name=h["name"], district=h["district"], lat=h["pos"][0], lng=h["pos"][1],
                       capabilities=list(h["capabilities"]), beds_available=h["beds"],
                       resus_beds=h["resus_beds"],
                       status="OPEN", updated_at=now - timedelta(minutes=2 + 3 * i), is_demo=True)
        session.add(row)
        hospitals[h["name"]] = row
    ambulances = {}
    for a in C.AMBULANCES:
        row = Ambulance(code=a["code"], type=a["type"], status="IDLE", base_lat=a["base"][0],
                        base_lng=a["base"][1], route_polyline=C.approach_route(a["code"]) or {})
        session.add(row)
        ambulances[a["code"]] = row
    session.flush()

    users = {}
    for role, email, name, phone in DEMO_USERS:
        u = User(email=email, password_hash=hash_password(settings.demo_password(role)),
                 full_name=name, phone=phone, role=role, locale="az")
        if role == "hospital":
            u.hospital_id = hospitals["Bakı Klinik Tibbi Mərkəz"].id
        if role == "crew":
            u.ambulance_id = ambulances[C.RECOMMENDED_AMBULANCE].id
        session.add(u)
        users[role] = u
    session.flush()
    citizen = users["citizen"]
    # Seeded timelines are attributed to roles only (units/hospitals vary per incident).
    crew = Actor("crew")
    hosp_actor = Actor("hospital")

    for type_, granted in (("location", True), ("medical_profile", True), ("data_sharing", False)):
        session.add(Consent(user_id=citizen.id, type=type_, granted=granted, granted_at=now))
    session.add(MedicalProfile(user_id=citizen.id, blood_type="A+", allergies="Penisilin (demo)",
                               chronic_conditions="Hipertoniya (demo)",
                               emergency_contact="+994 50 000 00 00 (demo)"))

    # --- Citizen history (fixed canonical times) ---
    history = [
        {"code": "MR-2026-0112", "local": datetime(2026, 9, 14, 8, 15), "symptoms": ["nəfəs çətinliyi"],
         "priority": "HIGH", "amb": "A-103", "hosp": "Bakı Klinik Tibbi Mərkəz",
         "address": "Bakı ş., Nəsimi r., Səməd Vurğun küç. 15",
         "vitals": {"bp_sys": 135, "bp_dia": 85, "pulse": 98, "spo2": 92, "temp": 37.1,
                    "assessment": "nəfəs çatışmazlığı, stabil"}},
        {"code": "MR-2026-0098", "local": datetime(2026, 7, 3, 18, 32), "symptoms": ["travma"],
         "priority": "MEDIUM", "amb": "A-142", "hosp": "Mərkəzi Klinika Xəstəxanası",
         "address": "Bakı ş., Nəsimi r., Füzuli küç. 40",
         "vitals": {"bp_sys": 128, "bp_dia": 82, "pulse": 88, "spo2": 98, "temp": 36.6,
                    "assessment": "ayaq travması, stabil"}},
    ]
    gaps = {"dispatch": 1, "en_route": 1, "scene": 7, "vitals": 6, "proposed": 1, "confirmed": 1,
            "transporting": 0.5, "arrived": 12, "handed": 3, "closed": 10}
    for h in history:
        start = C.baku_to_utc(h["local"])
        inc = Incident(code=h["code"], citizen_id=citizen.id, priority=h["priority"],
                       patient_sex="male", patient_age=58, symptoms=h["symptoms"],
                       red_flags=[], address=h["address"],
                       address_details={"bina": "15", "mənzil": "27"},
                       lat=C.SCENE["lat"], lng=C.SCENE["lng"], is_seeded=True)
        open_incident(session, inc, Actor("citizen", citizen.id), at=start)
        amb_id, hosp_id = ambulances[h["amb"]].id, hospitals[h["hosp"]].id
        _play(session, inc, start, _full_steps(amb_id, hosp_id, h["vitals"], gaps), crew, hosp_actor)
        _history_extras(session, inc, start, amb_id, hosp_id)
        # Demo access-log rows at the incident's canonical times (R8 "who accessed my data"):
        # dispatcher at dispatch, crew reads the consented medical profile on scene,
        # the receiving hospital (only if it is the demo hospital user's) at the proposal.
        reads = [("dispatcher", "incident", 1), ("crew", "medical_profile", 9)]
        if hosp_id == users["hospital"].hospital_id:
            reads.append(("hospital", "incident", 16))
        for role, resource, minute in reads:
            session.add(AccessLog(actor_id=users[role].id, actor_role=role, incident_id=inc.id,
                                  subject_user_id=citizen.id, resource=resource,
                                  time=start + timedelta(minutes=minute)))

    # --- 30 simulated city incidents (deterministic) ---
    rng = random.Random(148)
    district_names = list(CITY_DISTRICTS)
    amb_ids = [a.id for a in ambulances.values()]
    hosp_ids = [h.id for h in hospitals.values()]
    for i in range(30):
        district = district_names[i % len(district_names)] if i < 11 else rng.choice(district_names)
        hour = rng.choices(range(24), weights=HOUR_WEIGHTS)[0]
        local = datetime(2026, 10, 1 + i % 30, hour, rng.randrange(60))
        lat0, lng0 = CITY_DISTRICTS[district]
        inc = Incident(
            code=f"MR-2026-{i + 1:04d}", citizen_id=None,
            priority=rng.choice(["LOW", "MEDIUM", "MEDIUM", "HIGH", "HIGH", "CRITICAL"]),
            patient_sex=rng.choice(["male", "female"]), patient_age=rng.randint(4, 90),
            symptoms=rng.choice(CITY_SYMPTOMS), red_flags=[],
            address=f"Bakı ş., {district} r. (simulyasiya)", address_details={},
            lat=round(lat0 + rng.uniform(-0.01, 0.01), 5),
            lng=round(lng0 + rng.uniform(-0.01, 0.01), 5), is_seeded=True,
        )
        start = C.baku_to_utc(local)
        open_incident(session, inc, SYSTEM, at=start)
        if i in (7, 21):  # a couple of simulated cancellations
            _play(session, inc, start, [(2, "DISPATCHED", {"ambulance_id": rng.choice(amb_ids)}),
                                        (4, "CANCELLED", {"reason": "Xəstə özü müraciət etdi (simulyasiya)"})],
                  crew, hosp_actor)
            continue
        d = {"dispatch": rng.choice([1, 1.5, 2, 3, 4]), "en_route": 0.5,
             "scene": rng.randint(6, 16), "vitals": 0, "proposed": rng.randint(4, 8),
             "confirmed": 1, "transporting": 0.5, "arrived": rng.randint(8, 22),
             "handed": 3, "closed": 5}
        _play(session, inc, start,
              _full_steps(rng.choice(amb_ids), rng.choice(hosp_ids), None, d), crew, hosp_actor)

    session.commit()
    return {"users": len(users), "hospitals": len(hospitals), "ambulances": len(ambulances),
            "history": len(history), "city_incidents": 30}


def reset_and_seed() -> dict:
    drop_db()
    create_db()
    with Session(engine) as session:
        return seed(session)


def create_canonical_incident(session: Session) -> Incident:
    """(Re)create MR-2026-0148 as CREATED with real timestamps; free the canonical units."""
    old = session.exec(select(Incident).where(Incident.code == C.CANONICAL_CODE)).first()
    if old:
        for model in (IncidentEvent, VitalsReading, HospitalAssignment, DispatchDecision, AccessLog):
            session.exec(delete(model).where(model.incident_id == old.id))
        session.delete(old)
        session.flush()
    for a in session.exec(select(Ambulance)).all():
        a.status, a.route_started_at = "IDLE", None
        a.route_polyline = C.approach_route(a.code) or {}
        session.add(a)
    citizen = session.exec(select(User).where(User.email == DEMO_USERS[0][1])).one()
    data = {k: v for k, v in C.CANONICAL_INCIDENT.items()}
    inc = Incident(citizen_id=citizen.id, is_seeded=False, **data)
    open_incident(session, inc, SYSTEM)
    session.commit()
    session.refresh(inc)
    return inc


if __name__ == "__main__":
    summary = reset_and_seed()
    print("Seeded:", summary)
