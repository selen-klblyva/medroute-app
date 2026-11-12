"""Router: demo panel (SPEC §8.7). Demo events are admin-only.

Every demo event goes through transition()/record_event() and is marked {"demo": true}.
"""
from datetime import timedelta
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session, select

from app import canonical as C
from app.auth import rate_limiter, require_roles
from app.db import engine, get_session
from app.models import Hospital, Incident, User, utcnow
from app.schemas import DemoTargetIn
from app.seed import create_canonical_incident, reset_and_seed
from app.serializers import hospital_out, incident_detail, incident_summary
from app.services import autoplay, workflow
from app.services.transitions import Actor, TransitionError

router = APIRouter(prefix="/demo", tags=["demo"])
# reset/new-incident stay available to the dispatcher (web dispatcher "new demo incident" button).
demo_roles = require_roles("dispatcher", "admin")
admin_only = require_roles("admin")
STALE_MINUTES = 20
DEMO = {"demo": True}


@router.post("/reset")
def reset(user: User = Depends(demo_roles)) -> dict:
    """Drop and re-seed everything. Existing tokens stay valid (user ids are stable)."""
    autoplay.stop()
    summary = reset_and_seed()
    rate_limiter.reset()
    return {"ok": True, "seeded": summary}


@router.post("/new-incident", status_code=201)
def new_incident(user: User = Depends(demo_roles)) -> dict:
    """(Re)create the canonical MR-2026-0148 in CREATED (real timestamps)."""
    autoplay.stop()
    with Session(engine) as session:
        inc = create_canonical_incident(session)
        return incident_summary(session, inc, user)


def _target(session: Session, incident_id: Optional[int], statuses: tuple[str, ...]) -> Incident:
    if incident_id is not None:
        inc = session.get(Incident, incident_id)
    else:
        inc = session.exec(select(Incident).where(Incident.is_seeded == False,  # noqa: E712
                                                  Incident.status.in_(statuses))
                           .order_by(Incident.created_at.desc())).first()
    if inc is None:
        raise HTTPException(404, f"No live incident in {', '.join(statuses)}")
    return inc


def _run(session: Session, inc: Incident, user: User, fn, *args) -> dict:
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
    data = incident_detail(session, inc, user)
    session.commit()
    return data


@router.post("/traffic-jam")
def traffic_jam(body: DemoTargetIn = DemoTargetIn(), user: User = Depends(admin_only),
                session: Session = Depends(get_session)) -> dict:
    """Slow the dispatched ambulance; write REROUTE_SUGGESTED. The dispatcher must confirm."""
    inc = _target(session, body.incident_id, ("DISPATCHED", "EN_ROUTE"))
    return _run(session, inc, user, workflow.traffic_jam, session, inc,
                workflow.JAM_DELAY_MIN, DEMO)


@router.post("/stale-hospital")
def stale_hospital(body: DemoTargetIn = DemoTargetIn(), user: User = Depends(admin_only),
                   session: Session = Depends(get_session)) -> dict:
    """Make one hospital's data 20 min old (yellow freshness + ranking penalty)."""
    if body.hospital_id is not None:
        h = session.get(Hospital, body.hospital_id)
    else:
        h = session.exec(select(Hospital).where(Hospital.name == C.HOSPITALS[0]["name"])).first()
    if h is None:
        raise HTTPException(404, "Hospital not found")
    h.updated_at = utcnow() - timedelta(minutes=STALE_MINUTES)
    session.add(h)
    session.commit()
    session.refresh(h)
    return hospital_out(h)


@router.post("/hospital-decline")
def hospital_decline(body: DemoTargetIn = DemoTargetIn(), user: User = Depends(admin_only),
                     session: Session = Depends(get_session)) -> dict:
    """The currently proposed hospital declines -> the next hospital is suggested."""
    inc = _target(session, body.incident_id, ("HOSPITAL_PROPOSED",))
    hosp_user = session.exec(select(User).where(User.role == "hospital",
                                                User.hospital_id == inc.hospital_id)).first()
    actor = Actor("hospital", hosp_user.id if hosp_user else None)
    return _run(session, inc, user, workflow.decline_hospital, session, inc, actor,
                "Boş yer yoxdur (demo)", DEMO)


@router.post("/auto-play", status_code=202)
async def auto_play(user: User = Depends(admin_only)) -> dict:
    """Create a fresh canonical incident and play it through transition() (asyncio task)."""
    autoplay.stop()
    with Session(engine) as session:
        inc = create_canonical_incident(session)
        inc_id = inc.id
    autoplay.start(inc_id)
    return {**autoplay.status(), "running": True, "incident_id": inc_id}


@router.get("/auto-play")
def auto_play_status(user: User = Depends(demo_roles)) -> dict:
    return autoplay.status()


@router.delete("/auto-play")
def auto_play_stop(user: User = Depends(admin_only)) -> dict:
    autoplay.stop()
    return autoplay.status()
