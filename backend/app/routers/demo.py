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
from app.models import Ambulance, Hospital, HospitalAssignment, Incident, IncidentEvent, User, utcnow
from app.schemas import DemoTargetIn
from app.seed import create_canonical_incident, reset_and_seed
from app.serializers import freshness, hospital_out, incident_detail, incident_summary
from app.services import autoplay, workflow
from app.services.transitions import Actor, TransitionError

router = APIRouter(prefix="/demo", tags=["demo"])
# reset/new-incident stay available to the dispatcher (web dispatcher "new demo incident" button).
demo_roles = require_roles("dispatcher", "admin")
admin_only = require_roles("admin")
STALE_MINUTES = 35  # > 30 min: red freshness badge + ranking penalty (SPEC R4)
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
    """Make one hospital's data 35 min old (red freshness + ranking penalty)."""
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


# ------------------------------------------------------------------ script indicator + field step
def _latest_live(session: Session) -> Optional[Incident]:
    return session.exec(select(Incident).where(Incident.is_seeded == False)  # noqa: E712
                        .order_by(Incident.created_at.desc(), Incident.id.desc())).first()


def _script(session: Session, inc: Optional[Incident], stale: bool) -> list[dict]:
    done: dict[str, bool] = {k: False for k, _ in autoplay.SCRIPT}
    done["stale"] = stale
    if inc is not None:
        evs = session.exec(select(IncidentEvent).where(IncidentEvent.incident_id == inc.id)).all()
        reached = {e.status for e in evs if e.type == "STATUS_CHANGE"}
        declined = session.exec(select(HospitalAssignment).where(
            HospitalAssignment.incident_id == inc.id, HospitalAssignment.status == "DECLINED")).first()
        done.update(call=True, dispatch="DISPATCHED" in reached,
                    traffic=any(e.type == "REROUTE_SUGGESTED" for e in evs),
                    on_scene="ON_SCENE" in reached, vitals=autoplay.has_vitals(session, inc),
                    decline=declined is not None, confirm="HOSPITAL_CONFIRMED" in reached,
                    handover="HANDED_OVER" in reached)
    keys = [k for k, _ in autoplay.SCRIPT]
    last_done = max((i for i, k in enumerate(keys) if done[k]), default=-1)
    current = next((i for i in range(last_done + 1, len(keys)) if not done[keys[i]]), None)
    out = []
    for i, (k, owner) in enumerate(autoplay.SCRIPT):
        state = ("done" if done[k] else "current" if i == current
                 else "skipped" if i < last_done else "pending")
        out.append({"key": k, "owner": owner, "state": state})
    return out


@router.get("/state")
def demo_state(user: User = Depends(admin_only), session: Session = Depends(get_session)) -> dict:
    """Facts for the /demo "script step" indicator (read-only, no access_log: no patient data)."""
    inc = _latest_live(session)
    hospitals = session.exec(select(Hospital).order_by(Hospital.id)).all()
    fresh = [{"id": h.id, "name": h.name, **freshness(h.updated_at)} for h in hospitals]
    stale = [f for f in fresh if f["level"] != "green"]
    reroute = inc is not None and workflow.pending_reroute(session, inc) is not None
    action = autoplay.field_action(session, inc) if inc is not None else None
    steps = _script(session, inc, bool(stale))
    current = next((s for s in steps if s["state"] == "current"), None)
    waiting = None
    if inc is not None and inc.status not in ("HANDED_OVER", "CLOSED", "CANCELLED") and action is None:
        waiting = "dispatcher"
    return {
        "incident": None if inc is None else {
            "id": inc.id, "code": inc.code, "status": inc.status,
            "ambulance_code": (a.code if inc.ambulance_id and (a := session.get(Ambulance, inc.ambulance_id))
                               else None)},
        "auto_play": autoplay.status(),
        "stale_hospitals": stale,
        "pending_reroute": reroute,
        "steps": steps,
        "current_step": current["key"] if current else None,
        "next_field_action": action[0] if action else None,
        "waiting_for": waiting,
    }


@router.post("/step")
def field_step(user: User = Depends(admin_only), session: Session = Depends(get_session)) -> dict:
    """Advance the crew/hospital side of the live incident by one script step (never the dispatcher)."""
    inc = _latest_live(session)
    if inc is None:
        raise HTTPException(404, "No live incident")
    action = autoplay.field_action(session, inc)
    if action is None:
        raise HTTPException(409, f"Dispetçer qərarı gözlənilir (status: {inc.status})")
    autoplay.stop()
    _, fns = action

    def run() -> None:
        for fn in fns:
            fn(session, inc)
            session.flush()
    return _run(session, inc, user, run)
