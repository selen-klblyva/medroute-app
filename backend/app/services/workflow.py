"""Incident workflow shared by API routes and demo auto-play.

Every status change goes through transition(); non-status events through record_event().
R1: the system only proposes; dispatching and hospital confirmation are dispatcher actions.
Callers commit.
"""
from typing import Optional

from sqlmodel import Session, select

from app.engine import fmt_min
from app.models import (
    Ambulance, DispatchDecision, Hospital, HospitalAssignment, Incident, IncidentEvent,
    VitalsReading, utcnow,
)
from app.services import fleet
from app.services.recommendations import SUPERSEDED, ambulance_recs, hospital_recs, latest_vitals
from app.services.simulation import slowed_route
from app.services.transitions import (
    SYSTEM, Actor, TransitionError, reassign_ambulance, record_event, transition,
)

JAM_DELAY_MIN = 5.0  # traffic jam adds 5 simulated minutes to the remaining route
REROUTE_RESOLVED = {"AMBULANCE_REASSIGNED", "REROUTE_REJECTED"}
VITALS_STATUSES = {"ON_SCENE", "HOSPITAL_PROPOSED", "HOSPITAL_CONFIRMED", "TRANSPORTING", "ARRIVED"}


class WorkflowError(Exception):
    def __init__(self, status_code: int, detail: str):
        super().__init__(detail)
        self.status_code, self.detail = status_code, detail


SNAPSHOT_KEYS = ("code", "type", "name", "distance_km", "eta_min", "traffic", "reasons")


def _scores(recs: dict) -> list[dict]:
    """Ranking snapshot at decision time (the dispatcher UI shows it after confirmation)."""
    return [{"id": c["id"], "score": c["score"], "suitability_pct": c["suitability_pct"],
             "rank": c.get("rank"), **{k: c[k] for k in SNAPSHOT_KEYS if k in c}}
            for c in recs["candidates"]]


def _check_override(chosen: int, recommended: Optional[int], reason: Optional[str]) -> Optional[str]:
    reason = (reason or "").strip() or None
    if recommended is not None and chosen != recommended and not reason:
        raise WorkflowError(422, "override_reason is required when not choosing the recommended option")
    return reason


# ------------------------------------------------------------------ stage 1: ambulance
def dispatch(session: Session, inc: Incident, ambulance_id: int, actor: Actor,
             override_reason: Optional[str] = None, extra: Optional[dict] = None) -> IncidentEvent:
    if actor.role != "dispatcher":
        raise WorkflowError(403, "Only the dispatcher can dispatch an ambulance (R1)")
    if inc.status != "CREATED":
        raise WorkflowError(409, f"Incident is already {inc.status}")
    amb = session.get(Ambulance, ambulance_id)
    if amb is None:
        raise WorkflowError(404, "Ambulance not found")
    if amb.status != "IDLE":
        raise WorkflowError(409, f"Ambulance {amb.code} is not available")
    recs = ambulance_recs(session, inc)
    reason = _check_override(amb.id, recs["recommended_id"], override_reason)
    session.add(DispatchDecision(incident_id=inc.id, kind="AMBULANCE",
                                 recommended_id=recs["recommended_id"] or amb.id, chosen_id=amb.id,
                                 override_reason=reason, actor_id=actor.id, scores=_scores(recs)))
    payload = {"ambulance_id": amb.id, "ambulance_code": amb.code,
               "recommended_id": recs["recommended_id"], **(extra or {})}
    if reason:
        payload["override_reason"] = reason
    ev = transition(session, inc, "DISPATCHED", actor, payload)
    fleet.start_approach(session, inc, amb)  # phase base -> scene starts at DISPATCHED
    return ev


def crew_status(session: Session, inc: Incident, status: str, actor: Actor,
                extra: Optional[dict] = None) -> IncidentEvent:
    ev = transition(session, inc, status, actor, extra)
    fleet.on_status(session, inc, session.get(Ambulance, inc.ambulance_id), status)
    return ev


def record_vitals(session: Session, inc: Incident, values: dict, actor: Actor,
                  extra: Optional[dict] = None) -> VitalsReading:
    """Crew vitals. The first vitals on scene trigger the system's hospital PROPOSAL."""
    if inc.status not in VITALS_STATUSES:
        raise WorkflowError(409, f"Vitals can be recorded only on scene (status: {inc.status})")
    values = dict(values)
    symptoms = values.pop("symptoms", None) or []
    added = [x for x in dict.fromkeys(symptoms) if x not in (inc.symptoms or [])]
    if added:  # crew-observed symptom chips refine the incident (feeds the assessment)
        inc.symptoms = [*(inc.symptoms or []), *added]
        session.add(inc)
    reading = VitalsReading(incident_id=inc.id, crew_user_id=actor.id, **values)
    session.add(reading)
    payload = {**values, **({"symptoms": symptoms} if symptoms else {}), **(extra or {})}
    record_event(session, inc, "VITALS_RECORDED", actor, payload, at=reading.recorded_at)
    session.flush()
    if inc.status == "ON_SCENE":
        propose_hospital(session, inc)
    return reading


# ------------------------------------------------------------------ stage 2: hospital
def propose_hospital(session: Session, inc: Incident, actor: Actor = SYSTEM,
                     extra: Optional[dict] = None) -> Optional[IncidentEvent]:
    """Smart Recommendation proposes the top eligible hospital (pre-alert). Not a decision."""
    recs = hospital_recs(session, inc)
    top = next((c for c in recs["candidates"] if c.get("recommended")), None)
    if top is None:
        return None
    pa = recs["preliminary_assessment"]
    session.add(HospitalAssignment(incident_id=inc.id, hospital_id=top["id"], status="PROPOSED"))
    return transition(session, inc, "HOSPITAL_PROPOSED", actor, {
        "hospital_id": top["id"], "hospital_name": top["name"],
        "suitability_pct": top["suitability_pct"], "labels": top["labels"],
        "preliminary_assessment": pa["assessment"], "assessment_label": pa["label"],
        **(extra or {})})


PENDING = ("PROPOSED", "ACCEPTED")  # proposal not yet confirmed by the dispatcher


def _assignment(session: Session, inc: Incident, hospital_id: int,
                statuses: Optional[tuple[str, ...]] = None) -> Optional[HospitalAssignment]:
    q = select(HospitalAssignment).where(HospitalAssignment.incident_id == inc.id,
                                         HospitalAssignment.hospital_id == hospital_id)
    if statuses:
        q = q.where(HospitalAssignment.status.in_(statuses))
    return session.exec(q.order_by(HospitalAssignment.id.desc())).first()


def confirm_hospital(session: Session, inc: Incident, hospital_id: int, actor: Actor,
                     override_reason: Optional[str] = None,
                     extra: Optional[dict] = None) -> IncidentEvent:
    if actor.role != "dispatcher":
        raise WorkflowError(403, "Only the dispatcher can confirm the hospital (R1)")
    if inc.status not in ("ON_SCENE", "HOSPITAL_PROPOSED"):
        raise WorkflowError(409, f"Hospital cannot be confirmed in status {inc.status}")
    if latest_vitals(session, inc) is None:
        raise WorkflowError(409, "Briqadanın həyati göstəriciləri gözlənilir")
    if session.get(Hospital, hospital_id) is None:
        raise WorkflowError(404, "Hospital not found")
    recs = hospital_recs(session, inc)
    chosen = next((c for c in recs["candidates"] if c["id"] == hospital_id), None)
    if chosen is None or not chosen["eligible"]:
        raise WorkflowError(422, "Hospital does not meet the requirements: "
                                 + "; ".join(chosen["reasons"] if chosen else []))
    reason = _check_override(hospital_id, recs["recommended_id"], override_reason)
    session.add(DispatchDecision(incident_id=inc.id, kind="HOSPITAL",
                                 recommended_id=recs["recommended_id"], chosen_id=hospital_id,
                                 override_reason=reason, actor_id=actor.id, scores=_scores(recs)))
    payload = {"hospital_id": hospital_id, "hospital_name": chosen["name"],
               "recommended_id": recs["recommended_id"], **(extra or {})}
    if reason:
        payload["override_reason"] = reason
    if inc.status == "ON_SCENE":
        transition(session, inc, "HOSPITAL_PROPOSED", actor, payload)
    now = utcnow()
    for a in session.exec(select(HospitalAssignment).where(
            HospitalAssignment.incident_id == inc.id, HospitalAssignment.status.in_(PENDING),
            HospitalAssignment.hospital_id != hospital_id)).all():
        a.status, a.decline_reason, a.updated_at = "DECLINED", SUPERSEDED, now
        session.add(a)
    a = _assignment(session, inc, hospital_id, PENDING) or HospitalAssignment(
        incident_id=inc.id, hospital_id=hospital_id)
    a.status, a.updated_at = "CONFIRMED", now
    session.add(a)
    return transition(session, inc, "HOSPITAL_CONFIRMED", actor, payload)


def decline_hospital(session: Session, inc: Incident, actor: Actor, reason: str,
                     extra: Optional[dict] = None) -> Optional[IncidentEvent]:
    """The proposed hospital declines -> back to ON_SCENE -> next hospital is proposed."""
    if inc.status != "HOSPITAL_PROPOSED" or not inc.hospital_id:
        raise WorkflowError(409, f"No pending hospital proposal (status: {inc.status})")
    hid = inc.hospital_id
    a = _assignment(session, inc, hid, PENDING)
    if a is not None:
        a.status, a.decline_reason, a.updated_at = "DECLINED", reason, utcnow()
        session.add(a)
    else:
        session.add(HospitalAssignment(incident_id=inc.id, hospital_id=hid, status="DECLINED",
                                       decline_reason=reason))
    session.flush()
    transition(session, inc, "ON_SCENE", actor, {"hospital_id": hid, "reason": reason, **(extra or {})})
    return propose_hospital(session, inc, extra={"after_decline_of": hid})


# ------------------------------------------------------------------ hospital portal
HOSPITAL_ACTIVE = ("HOSPITAL_PROPOSED", "HOSPITAL_CONFIRMED", "TRANSPORTING", "ARRIVED")


def _own_assignment(session: Session, inc: Incident, actor: Actor,
                    hospital_id: Optional[int]) -> HospitalAssignment:
    if actor.role != "hospital" or not hospital_id or inc.hospital_id != hospital_id:
        raise WorkflowError(403, "Only the assigned hospital can do this")
    if inc.status not in HOSPITAL_ACTIVE:
        raise WorkflowError(409, f"No incoming patient for this hospital (status: {inc.status})")
    a = _assignment(session, inc, hospital_id, ("PROPOSED", "ACCEPTED", "CONFIRMED"))
    if a is None:
        raise WorkflowError(409, "No active assignment for this hospital")
    return a


def accept_hospital(session: Session, inc: Incident, actor: Actor,
                    hospital_id: Optional[int]) -> IncidentEvent:
    """The hospital accepts the incoming patient (readiness). NOT the dispatcher's
    confirmation (R1): the incident status is unchanged; an event is written."""
    a = _own_assignment(session, inc, actor, hospital_id)
    if accepted_event(session, inc, hospital_id) is not None:
        raise WorkflowError(409, "Already accepted")
    if a.status == "PROPOSED":
        a.status = "ACCEPTED"
    a.updated_at = utcnow()
    session.add(a)
    return record_event(session, inc, "HOSPITAL_ACCEPTED", actor, {"hospital_id": hospital_id})


def accepted_event(session: Session, inc: Incident, hospital_id: int) -> Optional[IncidentEvent]:
    for e in session.exec(select(IncidentEvent).where(
            IncidentEvent.incident_id == inc.id, IncidentEvent.type == "HOSPITAL_ACCEPTED")).all():
        if (e.payload or {}).get("hospital_id") == hospital_id:
            return e
    return None


def update_checklist(session: Session, inc: Incident, actor: Actor, hospital_id: Optional[int],
                     item: str, done: bool) -> IncidentEvent:
    """Tick / untick a "Hazırlıq statusu" item; every change is a timestamped event."""
    a = _own_assignment(session, inc, actor, hospital_id)
    if accepted_event(session, inc, hospital_id) is None:
        raise WorkflowError(409, "Accept the patient before preparing")
    ev = record_event(session, inc, "CHECKLIST_UPDATED", actor,
                      {"hospital_id": hospital_id, "item": item, "done": done})
    a.checklist = {**(a.checklist or {}), item: {"done": done, "at": ev.timestamp.isoformat() + "Z"}}
    a.updated_at = ev.timestamp
    session.add(a)
    return ev


def hand_over(session: Session, inc: Incident, actor: Actor,
              hospital_id: Optional[int]) -> IncidentEvent:
    """"Xəstə təhvil alındı": the receiving hospital confirms the hand-over (ARRIVED -> HANDED_OVER)."""
    if actor.role != "hospital" or not hospital_id or inc.hospital_id != hospital_id:
        raise WorkflowError(403, "Only the receiving hospital can confirm the hand-over")
    return transition(session, inc, "HANDED_OVER", actor, {"hospital_id": hospital_id})


# ------------------------------------------------------------------ reroute
def pending_reroute(session: Session, inc: Incident) -> Optional[IncidentEvent]:
    evs = session.exec(select(IncidentEvent).where(
        IncidentEvent.incident_id == inc.id,
        IncidentEvent.type.in_(["REROUTE_SUGGESTED", *REROUTE_RESOLVED]))
        .order_by(IncidentEvent.id.desc())).first()
    return evs if evs is not None and evs.type == "REROUTE_SUGGESTED" else None


def traffic_jam(session: Session, inc: Incident, delay_min: float = JAM_DELAY_MIN,
                extra: Optional[dict] = None) -> IncidentEvent:
    """Slow the dispatched ambulance's remaining route; suggest a better unit (not applied)."""
    if inc.status not in ("DISPATCHED", "EN_ROUTE") or not inc.ambulance_id:
        raise WorkflowError(409, f"No ambulance on the way (status: {inc.status})")
    amb = session.get(Ambulance, inc.ambulance_id)
    if not amb.route_started_at or (amb.route_polyline or {}).get("to") != "scene":
        fleet.start_approach(session, inc, amb)
    now = utcnow()
    route = slowed_route(amb.route_polyline, amb.route_started_at, delay_min, now)
    amb.route_polyline, amb.route_started_at = route, now
    session.add(amb)
    new_eta, before = route["eta_min"], route["eta_before_jam_min"]
    recs = ambulance_recs(session, inc, exclude_ids={amb.id})
    best = recs["candidates"][0] if recs["candidates"] else None
    alternative = None
    if best and best["eta_min"] < new_eta:
        saving = new_eta - best["eta_min"]
        alternative = {"ambulance_id": best["id"], "code": best["code"], "type": best["type"],
                       "eta_min": best["eta_min"], "distance_km": best["distance_km"],
                       "saving_min": round(saving, 1), "suitability_pct": best["suitability_pct"],
                       "reasons": best["reasons"]}
    msg = f"Tıxac: {amb.code} üçün yeni ETA {fmt_min(new_eta)} dəq (əvvəl {fmt_min(before)} dəq)."
    if alternative:
        msg += (f" Alternativ: {alternative['code']} — {fmt_min(alternative['eta_min'])} dəq "
                f"(−{fmt_min(alternative['saving_min'])} dəq). Dispetçer təsdiqi tələb olunur.")
    return record_event(session, inc, "REROUTE_SUGGESTED", SYSTEM, {
        "ambulance_id": amb.id, "ambulance_code": amb.code, "eta_before_min": before,
        "eta_new_min": new_eta, "delay_min": delay_min, "alternative": alternative,
        "requires_confirmation": True, "message": msg, **(extra or {})})


def accept_reroute(session: Session, inc: Incident, actor: Actor) -> IncidentEvent:
    sug = pending_reroute(session, inc)
    if sug is None:
        raise WorkflowError(409, "No pending reroute suggestion")
    alt = sug.payload.get("alternative")
    if not alt:
        raise WorkflowError(409, "The suggestion has no alternative ambulance")
    new = session.get(Ambulance, alt["ambulance_id"])
    if new is None or new.status != "IDLE":
        raise WorkflowError(409, "The alternative ambulance is no longer available")
    old = session.get(Ambulance, inc.ambulance_id)
    ev = reassign_ambulance(session, inc, new.id, actor, {
        "reason": "reroute", "suggestion_event_id": sug.id, "from_code": old.code if old else None,
        "to_code": new.code, "eta_min": alt["eta_min"], "saving_min": alt["saving_min"]})
    session.add(DispatchDecision(incident_id=inc.id, kind="AMBULANCE", recommended_id=new.id,
                                 chosen_id=new.id, actor_id=actor.id,
                                 scores=[{"id": new.id, "eta_min": alt["eta_min"],
                                          "suitability_pct": alt["suitability_pct"],
                                          "reroute": True}]))
    fleet.release(session, old)
    fleet.start_approach(session, inc, new)
    return ev


def reject_reroute(session: Session, inc: Incident, actor: Actor) -> IncidentEvent:
    if actor.role != "dispatcher":
        raise WorkflowError(403, "Only the dispatcher can resolve a reroute")
    sug = pending_reroute(session, inc)
    if sug is None:
        raise WorkflowError(409, "No pending reroute suggestion")
    return record_event(session, inc, "REROUTE_REJECTED", actor, {"suggestion_event_id": sug.id})
