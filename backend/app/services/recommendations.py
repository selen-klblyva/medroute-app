"""Glue: load DB rows, build engine candidates, call the pure engine."""
from typing import Iterable, Optional

from sqlmodel import Session, select

from app import engine as E
from app.models import (
    Ambulance, Hospital, HospitalAssignment, Incident, VitalsReading, utcnow,
)
from app.services.fleet import approach_route, hospital_route

VITAL_KEYS = ("bp_sys", "bp_dia", "pulse", "spo2", "temp", "assessment")


def incident_input(inc: Incident) -> dict:
    return {"id": inc.id, "priority": inc.priority, "symptoms": list(inc.symptoms or [])}


def ambulance_candidates(session: Session, inc: Incident) -> list[dict]:
    out = []
    for a in session.exec(select(Ambulance).order_by(Ambulance.code)).all():
        r = approach_route(inc, a)
        out.append({"id": a.id, "code": a.code, "type": a.type, "status": a.status,
                    "distance_km": r["distance_km"], "eta_min": r["eta_min"],
                    "traffic": r.get("traffic"), "crew_ready": a.status == "IDLE"})
    return out


def ambulance_recs(session: Session, inc: Incident, exclude_ids: Iterable[int] = ()) -> dict:
    ex = set(exclude_ids)
    cands = [c for c in ambulance_candidates(session, inc) if c["id"] not in ex]
    return E.recommend_ambulances(incident_input(inc), cands)


def latest_vitals(session: Session, inc: Incident) -> Optional[dict]:
    v = session.exec(select(VitalsReading).where(VitalsReading.incident_id == inc.id)
                     .order_by(VitalsReading.recorded_at.desc(), VitalsReading.id.desc())).first()
    return None if v is None else {k: getattr(v, k) for k in VITAL_KEYS if getattr(v, k) is not None}


SUPERSEDED = "Dispetçer başqa xəstəxananı təsdiqlədi"


def declined_hospital_ids(session: Session, inc: Incident) -> set[int]:
    """Hospitals that really declined this incident (not merely superseded by the dispatcher)."""
    return set(session.exec(select(HospitalAssignment.hospital_id).where(
        HospitalAssignment.incident_id == inc.id, HospitalAssignment.status == "DECLINED",
        HospitalAssignment.decline_reason != SUPERSEDED)).all())


def hospital_candidates(session: Session, inc: Incident) -> list[dict]:
    out = []
    for h in session.exec(select(Hospital).order_by(Hospital.id)).all():
        r = hospital_route(inc, h)
        out.append({"id": h.id, "name": h.name, "district": h.district, "is_demo": h.is_demo,
                    "capabilities": list(h.capabilities or []), "beds_available": h.beds_available,
                    "status": h.status, "updated_at": h.updated_at,
                    "eta_min": r["eta_min"], "distance_km": r["distance_km"]})
    return out


def hospital_recs(session: Session, inc: Incident) -> dict:
    return E.recommend_hospitals(incident_input(inc), latest_vitals(session, inc),
                                 hospital_candidates(session, inc), now=utcnow(),
                                 exclude_ids=declined_hospital_ids(session, inc))
