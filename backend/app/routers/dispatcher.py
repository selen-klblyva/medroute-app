"""Router: dispatcher/admin views (ambulances, audit)."""
from fastapi import APIRouter, Depends, Query
from sqlmodel import Session, select

from app.auth import get_current_user, require_roles
from app.db import get_session
from app.models import AccessLog, Ambulance, DispatchDecision, IncidentEvent, User
from app.serializers import ambulance_out, event_out, iso

router = APIRouter(tags=["dispatcher"])


@router.get("/ambulances")
def list_ambulances(user: User = Depends(get_current_user),
                    session: Session = Depends(get_session)) -> list[dict]:
    """Ambulances with live positions computed from elapsed time along their polyline."""
    return [ambulance_out(a) for a in session.exec(select(Ambulance).order_by(Ambulance.code)).all()]


@router.get("/audit")
def audit(limit: int = Query(200, ge=1, le=1000), user: User = Depends(require_roles("admin")),
          session: Session = Depends(get_session)) -> dict:
    events = session.exec(select(IncidentEvent).order_by(IncidentEvent.timestamp.desc(),
                                                         IncidentEvent.id.desc()).limit(limit)).all()
    logs = session.exec(select(AccessLog).order_by(AccessLog.time.desc()).limit(limit)).all()
    decisions = session.exec(select(DispatchDecision)
                             .order_by(DispatchDecision.created_at.desc()).limit(limit)).all()
    return {
        "events": [{**event_out(e), "incident_id": e.incident_id} for e in events],
        "access_logs": [{"id": r.id, "actor_id": r.actor_id, "actor_role": r.actor_role,
                         "incident_id": r.incident_id, "subject_user_id": r.subject_user_id,
                         "resource": r.resource, "time": iso(r.time)} for r in logs],
        "dispatch_decisions": [{"id": d.id, "incident_id": d.incident_id, "kind": d.kind,
                                "recommended_id": d.recommended_id, "chosen_id": d.chosen_id,
                                "override_reason": d.override_reason, "actor_id": d.actor_id,
                                "created_at": iso(d.created_at)} for d in decisions],
    }
