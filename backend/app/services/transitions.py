"""The ONE transition() function: validates status edges, writes incident_event.

`incident.status` must never be assigned anywhere else (enforced by a test).
"""
from dataclasses import dataclass
from datetime import datetime
from typing import Optional

from sqlmodel import Session

from app.models import Incident, IncidentEvent, utcnow

STATUSES = (
    "CREATED", "DISPATCHED", "EN_ROUTE", "ON_SCENE", "HOSPITAL_PROPOSED",
    "HOSPITAL_CONFIRMED", "TRANSPORTING", "ARRIVED", "HANDED_OVER", "CLOSED", "CANCELLED",
)

# Allowed edges (SPEC §4). HOSPITAL_PROPOSED -> ON_SCENE = hospital decline / re-proposal.
ALLOWED: dict[str, set[str]] = {
    "CREATED": {"DISPATCHED", "CANCELLED"},
    "DISPATCHED": {"EN_ROUTE", "CANCELLED"},
    "EN_ROUTE": {"ON_SCENE", "CANCELLED"},
    "ON_SCENE": {"HOSPITAL_PROPOSED"},
    "HOSPITAL_PROPOSED": {"HOSPITAL_CONFIRMED", "ON_SCENE"},
    "HOSPITAL_CONFIRMED": {"TRANSPORTING"},
    "TRANSPORTING": {"ARRIVED"},
    "ARRIVED": {"HANDED_OVER"},
    "HANDED_OVER": {"CLOSED"},
    "CLOSED": set(),
    "CANCELLED": set(),
}

# Who may move an incident INTO a status. "system" = seed code path / recommendation step.
# R1: DISPATCHED and HOSPITAL_CONFIRMED are dispatcher decisions. "system" may set them ONLY
# on the seeding path (fixed canonical times via `at=`); demo auto-play acts as
# actor_role="dispatcher" with payload {"demo": true}, it never fakes autonomy.
ROLE_CAN_SET: dict[str, set[str]] = {
    "DISPATCHED": {"dispatcher"},  # R1: dispatcher confirms
    "EN_ROUTE": {"crew", "system"},
    "ON_SCENE": {"crew", "hospital", "dispatcher", "system"},  # hospital/dispatcher = decline path
    "HOSPITAL_PROPOSED": {"dispatcher", "system"},
    "HOSPITAL_CONFIRMED": {"dispatcher"},  # R1: dispatcher confirms hospital
    "TRANSPORTING": {"crew", "system"},
    "ARRIVED": {"crew", "system"},
    "HANDED_OVER": {"hospital", "system"},
    "CLOSED": {"dispatcher", "hospital", "system"},
    "CANCELLED": {"citizen", "dispatcher", "system"},
}


SEED_ONLY_SYSTEM = {"DISPATCHED", "HOSPITAL_CONFIRMED"}
REASSIGNABLE = {"DISPATCHED", "EN_ROUTE"}


class TransitionError(ValueError):
    pass


@dataclass(frozen=True)
class Actor:
    role: str
    id: Optional[int] = None


SYSTEM = Actor("system")


def record_event(session: Session, incident: Incident, type_: str, actor: Actor,
                 payload: Optional[dict] = None, at: Optional[datetime] = None) -> IncidentEvent:
    """Write a non-status event (e.g. vitals). Status is unchanged."""
    ev = IncidentEvent(
        incident_id=incident.id, type=type_, status=incident.status, actor_role=actor.role,
        actor_id=actor.id, timestamp=at or utcnow(), payload=payload or {},
    )
    session.add(ev)
    return ev


def open_incident(session: Session, incident: Incident, actor: Actor,
                  at: Optional[datetime] = None) -> Incident:
    """Persist a new incident in CREATED and write its creation event."""
    if incident.status != "CREATED":
        raise TransitionError("New incidents must start in CREATED")
    if at:
        incident.created_at = at
    session.add(incident)
    session.flush()
    session.add(IncidentEvent(
        incident_id=incident.id, type="STATUS_CHANGE", status="CREATED", actor_role=actor.role,
        actor_id=actor.id, timestamp=incident.created_at, payload={"from": None},
    ))
    return incident


def transition(session: Session, incident: Incident, new_status: str, actor: Actor,
               payload: Optional[dict] = None, *, at: Optional[datetime] = None) -> IncidentEvent:
    """Validate the edge + actor role, apply the status change, write an incident_event.

    payload may carry `ambulance_id` (DISPATCHED), `hospital_id` (HOSPITAL_PROPOSED /
    HOSPITAL_CONFIRMED) and must carry `reason` for CANCELLED.
    `at` is only for seeded history with fixed canonical times. Caller commits.
    """
    payload = dict(payload or {})
    old = incident.status
    if new_status not in STATUSES:
        raise TransitionError(f"Unknown status {new_status}")
    if new_status not in ALLOWED.get(old, set()):
        raise TransitionError(f"Transition {old} -> {new_status} is not allowed")
    seeding = actor.role == "system" and at is not None and new_status in SEED_ONLY_SYSTEM
    if actor.role not in ROLE_CAN_SET[new_status] and not seeding:
        raise TransitionError(f"Role {actor.role} cannot set {new_status}")

    if new_status == "CANCELLED":
        reason = (payload.get("reason") or "").strip()
        if not reason:
            raise TransitionError("cancelled_reason is required")
        incident.cancelled_reason = reason
    if new_status == "DISPATCHED":
        amb = payload.get("ambulance_id") or incident.ambulance_id
        if not amb:
            raise TransitionError("DISPATCHED requires ambulance_id")
        incident.ambulance_id = amb
    if new_status in ("HOSPITAL_PROPOSED", "HOSPITAL_CONFIRMED"):
        hosp = payload.get("hospital_id") or incident.hospital_id
        if not hosp:
            raise TransitionError(f"{new_status} requires hospital_id")
        incident.hospital_id = hosp
    if old == "HOSPITAL_PROPOSED" and new_status == "ON_SCENE":
        incident.hospital_id = None  # declined -> re-proposal

    incident.status = new_status
    session.add(incident)
    ev = IncidentEvent(
        incident_id=incident.id,
        type="HOSPITAL_DECLINED" if (old, new_status) == ("HOSPITAL_PROPOSED", "ON_SCENE") else "STATUS_CHANGE",
        status=new_status, actor_role=actor.role, actor_id=actor.id,
        timestamp=at or utcnow(), payload={"from": old, **payload},
    )
    session.add(ev)
    return ev


def reassign_ambulance(session: Session, incident: Incident, new_ambulance_id: int, actor: Actor,
                       payload: Optional[dict] = None) -> IncidentEvent:
    """Accepted reroute: swap the ambulance. NOT a status change (status stays).

    Only the dispatcher may reassign (R1). Writes an AMBULANCE_REASSIGNED event.
    """
    if actor.role != "dispatcher":
        raise TransitionError(f"Role {actor.role} cannot reassign the ambulance")
    if incident.status not in REASSIGNABLE:
        raise TransitionError(f"Cannot reassign the ambulance in status {incident.status}")
    if not new_ambulance_id or new_ambulance_id == incident.ambulance_id:
        raise TransitionError("A different ambulance_id is required")
    old = incident.ambulance_id
    incident.ambulance_id = new_ambulance_id
    session.add(incident)
    return record_event(session, incident, "AMBULANCE_REASSIGNED", actor,
                        {"from_ambulance_id": old, "to_ambulance_id": new_ambulance_id,
                         **(payload or {})})
