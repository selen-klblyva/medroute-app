"""Shared route helpers: role-scoped incident loading."""
from fastapi import HTTPException
from sqlmodel import Session, select

from app.models import HospitalAssignment, Incident, User


def can_view_incident(session: Session, inc: Incident, user: User) -> bool:
    if user.role in ("dispatcher", "admin"):
        return True
    if user.role == "citizen":
        return inc.citizen_id == user.id
    if user.role == "crew":
        return user.ambulance_id is not None and inc.ambulance_id == user.ambulance_id
    if user.role == "hospital":
        if user.hospital_id is None:
            return False
        if inc.hospital_id == user.hospital_id:
            return True
        return session.exec(select(HospitalAssignment).where(
            HospitalAssignment.incident_id == inc.id,
            HospitalAssignment.hospital_id == user.hospital_id)).first() is not None
    return False


def load_incident(session: Session, incident_id: int, user: User) -> Incident:
    inc = session.get(Incident, incident_id)
    # 404 for both "missing" and "not yours" to avoid leaking existence.
    if inc is None or not can_view_incident(session, inc, user):
        raise HTTPException(404, "Incident not found")
    return inc
