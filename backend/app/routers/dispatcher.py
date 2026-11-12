"""Router: dispatcher/admin views (ambulances, KPI stats, audit)."""
from datetime import timedelta
from statistics import mean
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlmodel import Session, select

from app.auth import get_current_user, require_roles
from app.db import get_session
from app.models import AccessLog, Ambulance, DispatchDecision, Incident, IncidentEvent, User, utcnow
from app.serializers import ambulance_out, decision_out, event_out, iso, user_names
from app.services.simulation import ambulance_position

router = APIRouter(tags=["dispatcher"])

FINISHED = ("HANDED_OVER", "CLOSED", "CANCELLED")
# Patients waiting on a dispatcher decision: no ambulance yet, or hospital awaiting confirmation.
WAITING = ("CREATED", "HOSPITAL_PROPOSED")
MOVING_PHASES = ("to_scene", "to_hospital")
DELTA_WINDOW = timedelta(hours=1)


def _approach_minutes(session: Session, seeded: bool) -> list[float]:
    """Measured dispatch → on-scene minutes per incident, from incident_events (SPEC §5: SLA from events)."""
    rows = session.exec(
        select(IncidentEvent.incident_id, IncidentEvent.status, IncidentEvent.timestamp)
        .join(Incident, Incident.id == IncidentEvent.incident_id)
        .where(Incident.is_seeded == seeded, IncidentEvent.type == "STATUS_CHANGE",
               IncidentEvent.status.in_(("DISPATCHED", "ON_SCENE")))
        .order_by(IncidentEvent.timestamp, IncidentEvent.id)).all()
    first: dict[int, dict[str, object]] = {}
    for inc_id, status, ts in rows:
        first.setdefault(inc_id, {}).setdefault(status, ts)
    return [(d["ON_SCENE"] - d["DISPATCHED"]).total_seconds() / 60
            for d in first.values() if "DISPATCHED" in d and "ON_SCENE" in d]


def _avg(values: list[float]) -> Optional[float]:
    return round(mean(values), 1) if values else None


@router.get("/dispatcher/stats")
def dispatcher_stats(user: User = Depends(require_roles("dispatcher", "admin")),
                     session: Session = Depends(get_session)) -> dict:
    """KPI tiles of the dispatcher dashboard, computed from live data (never stored)."""
    now = utcnow()
    since = now - DELTA_WINDOW
    live = session.exec(select(Incident).where(Incident.is_seeded == False)).all()  # noqa: E712
    active = [i for i in live if i.status not in FINISHED]
    moving = [a for a in session.exec(select(Ambulance)).all()
              if a.status == "BUSY" and ambulance_position(a)["phase"] in MOVING_PHASES]
    dispatched_recent = session.exec(
        select(IncidentEvent.id).join(Incident, Incident.id == IncidentEvent.incident_id)
        .where(Incident.is_seeded == False, IncidentEvent.status == "DISPATCHED",  # noqa: E712
               IncidentEvent.type == "STATUS_CHANGE", IncidentEvent.timestamp >= since)).all()
    history, measured_live = _approach_minutes(session, True), _approach_minutes(session, False)
    avg_all, avg_live, avg_hist = _avg(history + measured_live), _avg(measured_live), _avg(history)
    return {
        "active_calls": len(active),
        "active_calls_delta": sum(1 for i in live if i.created_at >= since),
        "ambulances_en_route": len(moving),
        "ambulances_en_route_delta": len(dispatched_recent),
        "waiting_patients": sum(1 for i in active if i.status in WAITING),
        "avg_eta_min": avg_all,
        # Live approaches vs simulated history (negative = faster); null until a live arrival exists.
        "avg_eta_delta_min": None if avg_live is None or avg_hist is None
        else round(avg_live - avg_hist, 1),
        "window_min": int(DELTA_WINDOW.total_seconds() // 60),
        "computed_at": iso(now),
    }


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
    names = user_names(session, [e.actor_id for e in events] + [r.actor_id for r in logs]
                       + [r.subject_user_id for r in logs] + [d.actor_id for d in decisions])
    inc_ids = {e.incident_id for e in events} | {r.incident_id for r in logs} | {d.incident_id for d in decisions}
    codes = {i.id: i.code for i in session.exec(select(Incident).where(Incident.id.in_(inc_ids - {None}))).all()}
    return {
        "events": [{**event_out(e), "incident_id": e.incident_id, "incident_code": codes.get(e.incident_id),
                    "actor_name": names.get(e.actor_id)} for e in events],
        "access_logs": [{"id": r.id, "actor_id": r.actor_id, "actor_role": r.actor_role,
                         "actor_name": names.get(r.actor_id), "incident_id": r.incident_id,
                         "incident_code": codes.get(r.incident_id), "subject_user_id": r.subject_user_id,
                         "subject_name": names.get(r.subject_user_id),
                         "resource": r.resource, "time": iso(r.time)} for r in logs],
        "dispatch_decisions": [{**decision_out(session, d, names), "incident_code": codes.get(d.incident_id)}
                               for d in decisions],
    }
