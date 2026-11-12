"""Router: citizen (history, consents, medical profile, access log)."""
from fastapi import APIRouter, Depends
from sqlmodel import Session, select

from app.auth import require_roles
from app.db import get_session
from app.models import AccessLog, Consent, Incident, IncidentEvent, MedicalProfile, User, utcnow
from app.schemas import ConsentIn, MedicalProfileIn
from app.serializers import event_out, incident_summary, iso, medical_profile_out
from app.services.access_log import CONSENT_TYPES, has_consent

router = APIRouter(tags=["citizen"])
citizen_only = require_roles("citizen")


@router.get("/citizens/me/history")
def my_history(user: User = Depends(citizen_only), session: Session = Depends(get_session)) -> list[dict]:
    rows = session.exec(select(Incident).where(Incident.citizen_id == user.id)
                        .order_by(Incident.created_at.desc())).all()
    out = []
    for inc in rows:
        item = incident_summary(session, inc, user)
        events = session.exec(select(IncidentEvent).where(IncidentEvent.incident_id == inc.id)
                              .order_by(IncidentEvent.timestamp, IncidentEvent.id)).all()
        item["timeline"] = [event_out(e) for e in events]
        out.append(item)
    return out


@router.get("/citizens/me/access-log")
def my_access_log(user: User = Depends(citizen_only), session: Session = Depends(get_session)) -> dict:
    """Who accessed my data. Grouped per (actor, resource, incident) because clients poll."""
    rows = session.exec(select(AccessLog).where(AccessLog.subject_user_id == user.id)
                        .order_by(AccessLog.time.desc())).all()
    groups: dict[tuple, dict] = {}
    for r in rows:
        key = (r.actor_id, r.resource, r.incident_id)
        g = groups.get(key)
        if g is None:
            actor = session.get(User, r.actor_id) if r.actor_id else None
            inc = session.get(Incident, r.incident_id) if r.incident_id else None
            groups[key] = {"actor_role": r.actor_role,
                           "actor_name": actor.full_name if actor else None,
                           "resource": r.resource, "incident_code": inc.code if inc else None,
                           "count": 1, "first_at": iso(r.time), "last_at": iso(r.time)}
        else:
            g["count"] += 1
            g["first_at"] = iso(r.time)
    return {"total_reads": len(rows), "entries": list(groups.values())}


@router.get("/consents")
def get_consents(user: User = Depends(citizen_only), session: Session = Depends(get_session)) -> dict:
    return {t: has_consent(session, user.id, t) for t in CONSENT_TYPES}


@router.post("/consents", status_code=201)
def set_consent(body: ConsentIn, user: User = Depends(citizen_only),
                session: Session = Depends(get_session)) -> dict:
    session.add(Consent(user_id=user.id, type=body.type, granted=body.granted, granted_at=utcnow()))
    session.commit()
    return {t: has_consent(session, user.id, t) for t in CONSENT_TYPES}


def _profile(session: Session, user: User) -> MedicalProfile | None:
    return session.exec(select(MedicalProfile).where(MedicalProfile.user_id == user.id)).first()


@router.get("/medical-profile")
def get_medical_profile(user: User = Depends(citizen_only),
                        session: Session = Depends(get_session)) -> dict:
    mp = _profile(session, user)
    return {"profile": medical_profile_out(mp) if mp else None,
            "consent": has_consent(session, user.id, "medical_profile")}


@router.put("/medical-profile")
def put_medical_profile(body: MedicalProfileIn, user: User = Depends(citizen_only),
                        session: Session = Depends(get_session)) -> dict:
    mp = _profile(session, user) or MedicalProfile(user_id=user.id)
    for k, v in body.model_dump().items():
        setattr(mp, k, v)
    session.add(mp)
    session.commit()
    session.refresh(mp)
    return {"profile": medical_profile_out(mp),
            "consent": has_consent(session, user.id, "medical_profile")}
