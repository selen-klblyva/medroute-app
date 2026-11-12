"""Router: hospital portal (incoming cases, accept, preparation checklist, hand-over).

R5: everything goes through incident_detail(), which strips patient name/phone for hospitals.
R1: "Qəbul et" is the hospital's readiness, never the dispatcher's hospital confirmation.
"""
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session, or_, select

from app.auth import require_roles
from app.db import get_session
from app.deps import load_incident
from app.models import Hospital, HospitalAssignment, Incident, IncidentEvent, User
from app.schemas import ChecklistIn
from app.serializers import hospital_out, incident_detail, iso
from app.services import workflow
from app.services.recommendations import SUPERSEDED
from app.services.transitions import Actor, TransitionError

router = APIRouter(tags=["hospital-portal"])
hospital_only = require_roles("hospital")
FINISHED = ("HANDED_OVER", "CLOSED", "CANCELLED")
HANDED = ("HANDED_OVER", "CLOSED")


def _avg_arrival_to_handover(session: Session, hospital_id: int) -> dict:
    """Average ARRIVED -> HANDED_OVER minutes, computed from incident_events only."""
    ids = session.exec(select(Incident.id).where(Incident.hospital_id == hospital_id,
                                                 Incident.status.in_(HANDED))).all()
    minutes: list[float] = []
    for iid in ids:
        evs = session.exec(select(IncidentEvent).where(
            IncidentEvent.incident_id == iid, IncidentEvent.type == "STATUS_CHANGE",
            IncidentEvent.status.in_(["ARRIVED", "HANDED_OVER"]))
            .order_by(IncidentEvent.timestamp)).all()
        arrived = next((e.timestamp for e in evs if e.status == "ARRIVED"), None)
        handed = next((e.timestamp for e in evs if e.status == "HANDED_OVER"), None)
        if arrived and handed and handed >= arrived:
            minutes.append((handed - arrived).total_seconds() / 60)
    avg = round(sum(minutes) / len(minutes), 1) if minutes else None
    return {"avg_arrival_to_handover_min": avg, "sample_count": len(minutes)}


def _case(session: Session, inc: Incident, user: User, mine: Optional[HospitalAssignment]) -> dict:
    data = incident_detail(session, inc, user, include_profile=False)
    accepted = workflow.accepted_event(session, inc, user.hospital_id)
    declined = inc.hospital_id != user.hospital_id
    if declined:
        data.pop("hospital", None)  # another hospital's proposal is not this portal's business
        data["eta_to_hospital"] = None
    data["portal"] = {
        "state": "declined" if declined else "handed_over" if inc.status in HANDED
        else "accepted" if accepted else "incoming",
        "accepted_at": iso(accepted.timestamp) if accepted else None,
        "assignment_status": mine.status if mine else None,
        "decline_reason": mine.decline_reason if mine and declined else None,
        "checklist": (mine.checklist or {}) if mine else {},
        "can_decline": inc.status == "HOSPITAL_PROPOSED" and not declined,
        "can_hand_over": inc.status == "ARRIVED" and not declined,
    }
    return data


@router.get("/hospitals/me/dashboard")
def dashboard(user: User = Depends(hospital_only), session: Session = Depends(get_session)) -> dict:
    """One poll for the whole portal: hospital, stats, incoming/active/declined cases."""
    h = session.get(Hospital, user.hospital_id) if user.hospital_id else None
    if h is None:
        raise HTTPException(404, "No hospital linked to this account")
    assigned = select(HospitalAssignment.incident_id).where(HospitalAssignment.hospital_id == h.id)
    rows = session.exec(select(Incident).where(
        Incident.is_seeded == False,  # noqa: E712  live incidents only (never mix with seed)
        Incident.status != "CANCELLED",
        or_(Incident.hospital_id == h.id, Incident.id.in_(assigned)))
        .order_by(Incident.created_at.desc())).all()
    cases, handed = [], []
    for inc in rows:
        mine = session.exec(select(HospitalAssignment).where(
            HospitalAssignment.incident_id == inc.id, HospitalAssignment.hospital_id == h.id)
            .order_by(HospitalAssignment.id.desc())).first()
        if inc.hospital_id == h.id and inc.status in workflow.HOSPITAL_ACTIVE:
            cases.append(_case(session, inc, user, mine))
        elif inc.hospital_id == h.id and inc.status in HANDED:
            handed.append({"id": inc.id, "code": inc.code, "status": inc.status})
        elif (inc.status not in FINISHED and mine is not None and mine.status == "DECLINED"
              and mine.decline_reason != SUPERSEDED):
            cases.append(_case(session, inc, user, mine))
    session.commit()  # access_log rows written by incident_detail
    return {
        "hospital": hospital_out(h),
        "stats": _avg_arrival_to_handover(session, h.id),
        "incoming_count": sum(1 for c in cases if c["portal"]["state"] == "incoming"),
        "cases": cases,
        "handed_over": handed[:10],
    }


def _act(session: Session, inc: Incident, user: User, fn, *args) -> dict:
    try:
        fn(*args)
    except workflow.WorkflowError as e:
        session.rollback()
        raise HTTPException(e.status_code, e.detail)
    except TransitionError as e:
        session.rollback()
        raise HTTPException(409, str(e))
    session.commit()
    session.refresh(inc)
    mine = session.exec(select(HospitalAssignment).where(
        HospitalAssignment.incident_id == inc.id, HospitalAssignment.hospital_id == user.hospital_id)
        .order_by(HospitalAssignment.id.desc())).first()
    data = _case(session, inc, user, mine)
    session.commit()
    return data


@router.post("/incidents/{incident_id}/hospital/accept")
def accept(incident_id: int, user: User = Depends(hospital_only),
           session: Session = Depends(get_session)) -> dict:
    inc = load_incident(session, incident_id, user)
    return _act(session, inc, user, workflow.accept_hospital, session, inc,
                Actor(user.role, user.id), user.hospital_id)


@router.post("/incidents/{incident_id}/hospital/checklist")
def checklist(incident_id: int, body: ChecklistIn, user: User = Depends(hospital_only),
              session: Session = Depends(get_session)) -> dict:
    inc = load_incident(session, incident_id, user)
    return _act(session, inc, user, workflow.update_checklist, session, inc,
                Actor(user.role, user.id), user.hospital_id, body.item, body.done)


@router.post("/incidents/{incident_id}/handover")
def handover(incident_id: int, user: User = Depends(hospital_only),
             session: Session = Depends(get_session)) -> dict:
    """"Xəstə təhvil alındı" -> HANDED_OVER (hospital-side per transition rules)."""
    inc = load_incident(session, incident_id, user)
    return _act(session, inc, user, workflow.hand_over, session, inc,
                Actor(user.role, user.id), user.hospital_id)
