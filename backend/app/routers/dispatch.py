"""Router: Smart Recommendation + dispatcher decisions (R1: the dispatcher confirms)."""
from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session

from app.auth import require_roles
from app.db import get_session
from app.deps import load_incident
from app.models import Incident, User
from app.schemas import DeclineIn, DispatchIn, HospitalConfirmIn
from app.serializers import incident_detail
from app.services import workflow
from app.services.recommendations import ambulance_recs, hospital_recs, latest_vitals
from app.services.transitions import Actor, TransitionError
from app.engine import preliminary_assessment

router = APIRouter(prefix="/incidents", tags=["dispatch"])
dispatcher_only = require_roles("dispatcher")
HOSPITAL_LOCKED = "Briqadanın həyati göstəriciləri gözlənilir"


def _respond(session: Session, inc: Incident, user: User, fn, *args, **kwargs) -> dict:
    try:
        fn(*args, **kwargs)
    except workflow.WorkflowError as e:
        session.rollback()
        raise HTTPException(e.status_code, e.detail)
    except TransitionError as e:
        session.rollback()
        raise HTTPException(409, str(e))
    session.commit()
    session.refresh(inc)
    data = incident_detail(session, inc, user)
    session.commit()
    return data


@router.get("/{incident_id}/recommendations")
def recommendations(incident_id: int, user: User = Depends(require_roles("dispatcher", "admin")),
                    session: Session = Depends(get_session)) -> dict:
    """Stage 1 (ambulances) and stage 2 (hospitals, unlocked by crew vitals)."""
    inc = load_incident(session, incident_id, user)
    amb = ambulance_recs(session, inc)
    amb["stage_open"] = inc.status == "CREATED"
    if latest_vitals(session, inc) is None:
        hosp = {"kind": "hospital", "locked": True, "reason": HOSPITAL_LOCKED,
                "preliminary_assessment": preliminary_assessment(inc.symptoms, None)}
    else:
        hosp = hospital_recs(session, inc)
        hosp["locked"] = False
    hosp["stage_open"] = inc.status in ("ON_SCENE", "HOSPITAL_PROPOSED") and not hosp["locked"]
    return {"incident_id": inc.id, "code": inc.code, "status": inc.status,
            "ambulance": amb, "hospital": hosp}


@router.post("/{incident_id}/dispatch")
def dispatch(incident_id: int, body: DispatchIn, user: User = Depends(dispatcher_only),
             session: Session = Depends(get_session)) -> dict:
    """Dispatcher confirms the ambulance. override_reason required if not the recommended one."""
    inc = load_incident(session, incident_id, user)
    return _respond(session, inc, user, workflow.dispatch, session, inc, body.ambulance_id,
                    Actor(user.role, user.id), body.override_reason, {"quick": body.quick})


@router.post("/{incident_id}/reroute/accept")
def reroute_accept(incident_id: int, user: User = Depends(dispatcher_only),
                   session: Session = Depends(get_session)) -> dict:
    inc = load_incident(session, incident_id, user)
    return _respond(session, inc, user, workflow.accept_reroute, session, inc,
                    Actor(user.role, user.id))


@router.post("/{incident_id}/reroute/reject")
def reroute_reject(incident_id: int, user: User = Depends(dispatcher_only),
                   session: Session = Depends(get_session)) -> dict:
    inc = load_incident(session, incident_id, user)
    return _respond(session, inc, user, workflow.reject_reroute, session, inc,
                    Actor(user.role, user.id))


@router.post("/{incident_id}/hospital")
def confirm_hospital(incident_id: int, body: HospitalConfirmIn,
                     user: User = Depends(dispatcher_only),
                     session: Session = Depends(get_session)) -> dict:
    """Dispatcher confirms the hospital (after crew vitals)."""
    inc = load_incident(session, incident_id, user)
    return _respond(session, inc, user, workflow.confirm_hospital, session, inc, body.hospital_id,
                    Actor(user.role, user.id), body.override_reason)


@router.post("/{incident_id}/hospital/decline")
def decline_hospital(incident_id: int, body: DeclineIn,
                     user: User = Depends(require_roles("hospital", "dispatcher")),
                     session: Session = Depends(get_session)) -> dict:
    """The proposed hospital declines (hospital user, or the dispatcher on its behalf)."""
    inc = load_incident(session, incident_id, user)
    if user.role == "hospital" and inc.hospital_id != user.hospital_id:
        raise HTTPException(403, "Only the proposed hospital can decline")
    return _respond(session, inc, user, workflow.decline_hospital, session, inc,
                    Actor(user.role, user.id), body.reason)
