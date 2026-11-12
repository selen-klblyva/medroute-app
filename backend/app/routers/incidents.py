"""Router: incidents (create, list, detail, cancel)."""
import re

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlmodel import Session, or_, select

from app.auth import get_current_user, rate_limiter, require_roles
from app.config import get_settings
from app.db import get_session
from app.deps import load_incident
from app.models import Ambulance, HospitalAssignment, Incident, MedicalProfile, User, utcnow
from app.schemas import CancelIn, IncidentCreate
from app.serializers import incident_detail, incident_summary, medical_profile_out
from app.services.access_log import MEDICAL_PROFILE_ROLES, has_consent, log_access
from app.services.transitions import Actor, TransitionError, open_incident, transition

router = APIRouter(prefix="/incidents", tags=["incidents"])

CRITICAL_FLAGS = {"huşun itirilməsi", "nəfəs almır", "ürək dayanması"}
LIVE_CODE_FLOOR = 148  # MR-2026-0148 is reserved for the canonical demo incident


def triage_priority(red_flags: list[str]) -> str:
    """Rule-based triage from red-flag answers (transparent, non-diagnostic)."""
    flags = {f.lower() for f in red_flags}
    if flags & CRITICAL_FLAGS:
        return "CRITICAL"
    return "HIGH" if flags else "MEDIUM"


def next_code(session: Session) -> str:
    year = utcnow().year
    prefix = f"MR-{year}-"
    nums = [int(m.group(1)) for c in session.exec(
        select(Incident.code).where(Incident.code.startswith(prefix))).all()
        if (m := re.fullmatch(rf"{prefix}(\d{{4}})", c))]
    return f"{prefix}{max(nums + [LIVE_CODE_FLOOR]) + 1:04d}"


@router.post("", status_code=201)
def create_incident(body: IncidentCreate, user: User = Depends(require_roles("citizen")),
                    session: Session = Depends(get_session)) -> dict:
    rate_limiter.check("incident_create", str(user.id), get_settings().incident_rate_limit)
    inc = Incident(
        code=next_code(session), citizen_id=user.id, priority=triage_priority(body.red_flags),
        patient_sex=body.patient_sex, patient_age=body.patient_age, symptoms=body.symptoms,
        red_flags=body.red_flags, address=body.address,
        address_details=body.address_details.as_json(), lat=body.lat, lng=body.lng,
    )
    open_incident(session, inc, Actor(user.role, user.id))
    session.commit()
    session.refresh(inc)
    data = incident_detail(session, inc, user)
    session.commit()
    return data


@router.get("")
def list_incidents(
    include_seeded: bool = Query(False, description="Include simulated city/history data"),
    status: str | None = None,
    user: User = Depends(get_current_user), session: Session = Depends(get_session),
) -> list[dict]:
    q = select(Incident)
    if user.role == "citizen":
        q = q.where(Incident.citizen_id == user.id)
    elif user.role == "crew":
        q = q.where(Incident.ambulance_id == (user.ambulance_id or -1))
    elif user.role == "hospital":
        assigned = select(HospitalAssignment.incident_id).where(
            HospitalAssignment.hospital_id == (user.hospital_id or -1))
        q = q.where(or_(Incident.hospital_id == (user.hospital_id or -1), Incident.id.in_(assigned)))
    if not include_seeded and user.role != "citizen":
        q = q.where(Incident.is_seeded == False)  # noqa: E712
    if status:
        q = q.where(Incident.status == status)
    rows = session.exec(q.order_by(Incident.created_at.desc())).all()
    out = []
    for inc in rows:
        out.append(incident_summary(session, inc, user))
        log_access(session, user, inc.citizen_id, "incident_summary", inc.id)
    session.commit()
    return out


@router.get("/{incident_id}")
def get_incident(incident_id: int,
                 profile: bool = Query(True, description="Include the consent-gated medical profile"),
                 user: User = Depends(get_current_user),
                 session: Session = Depends(get_session)) -> dict:
    inc = load_incident(session, incident_id, user)
    data = incident_detail(session, inc, user, include_profile=profile)
    session.commit()
    return data


@router.get("/{incident_id}/medical-profile")
def get_medical_profile(incident_id: int, user: User = Depends(require_roles(*MEDICAL_PROFILE_ROLES)),
                        session: Session = Depends(get_session)) -> dict:
    """R8: explicit read of the patient's medical profile. Consent-gated; every read is logged."""
    inc = load_incident(session, incident_id, user)
    consent = has_consent(session, inc.citizen_id, "medical_profile")
    if not consent:
        raise HTTPException(403, "Xəstənin tibbi profil razılığı yoxdur")
    mp = session.exec(select(MedicalProfile).where(MedicalProfile.user_id == inc.citizen_id)).first()
    if mp is None:
        return {"consent": True, "profile": None}
    log_access(session, user, inc.citizen_id, "medical_profile", inc.id)
    session.commit()
    return {"consent": True, "profile": medical_profile_out(mp)}


@router.post("/{incident_id}/cancel")
def cancel_incident(incident_id: int, body: CancelIn,
                    user: User = Depends(require_roles("citizen", "dispatcher")),
                    session: Session = Depends(get_session)) -> dict:
    inc = load_incident(session, incident_id, user)
    try:
        transition(session, inc, "CANCELLED", Actor(user.role, user.id), {"reason": body.reason})
    except TransitionError as e:
        raise HTTPException(409, str(e))
    if inc.ambulance_id:
        amb = session.get(Ambulance, inc.ambulance_id)
        amb.status, amb.route_started_at = "IDLE", None
        session.add(amb)
    session.commit()
    session.refresh(inc)
    data = incident_detail(session, inc, user)
    session.commit()
    return data
