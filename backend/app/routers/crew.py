"""Router: crew (field statuses + vitals). The crew is the source of vitals."""
from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session

from app.auth import require_roles
from app.db import get_session
from app.deps import load_incident
from app.models import User
from app.schemas import CrewStatusIn, VitalsIn
from app.serializers import incident_detail
from app.services import workflow
from app.services.transitions import Actor, TransitionError

router = APIRouter(prefix="/incidents", tags=["crew"])


@router.post("/{incident_id}/status")
def crew_status(incident_id: int, body: CrewStatusIn, user: User = Depends(require_roles("crew")),
                session: Session = Depends(get_session)) -> dict:
    inc = load_incident(session, incident_id, user)
    try:
        workflow.crew_status(session, inc, body.status, Actor(user.role, user.id))
    except TransitionError as e:
        raise HTTPException(409, str(e))
    session.commit()
    session.refresh(inc)
    data = incident_detail(session, inc, user)
    session.commit()
    return data


@router.post("/{incident_id}/vitals", status_code=201)
def add_vitals(incident_id: int, body: VitalsIn, user: User = Depends(require_roles("crew")),
               session: Session = Depends(get_session)) -> dict:
    """Record vitals. The first vitals on scene make the system PROPOSE a hospital
    (Smart Recommendation pre-alert); the dispatcher still confirms (R1)."""
    inc = load_incident(session, incident_id, user)
    values = body.model_dump(exclude_none=True)
    if not values:
        raise HTTPException(422, "At least one vital sign or assessment is required")
    try:
        workflow.record_vitals(session, inc, values, Actor(user.role, user.id))
    except workflow.WorkflowError as e:
        raise HTTPException(e.status_code, e.detail)
    session.commit()
    session.refresh(inc)
    data = incident_detail(session, inc, user)
    session.commit()
    return data
