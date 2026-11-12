"""Response serializers. Role-aware: hospitals never get patient name/phone (R5)."""
import re
from datetime import datetime
from typing import Optional

from sqlmodel import Session, select

from app.models import (
    Ambulance, DispatchDecision, Hospital, HospitalAssignment, Incident, IncidentEvent,
    MedicalProfile, User, VitalsReading, utcnow,
)
from app.engine import preliminary_assessment
from app.services.access_log import MEDICAL_PROFILE_ROLES, has_consent, log_access
from app.services.fleet import hospital_route
from app.services.simulation import ambulance_position
from app.services.sla import compute_sla
from app.services.transitions import ALLOWED, ROLE_CAN_SET

# Fields a hospital must never receive.
HOSPITAL_HIDDEN = ("patient_name", "patient_phone", "citizen_id")
FRESH_YELLOW_MIN, FRESH_RED_MIN = 15, 30
DEMO_AUTO_BANNER = "Demo avtomatik rejim"
REROUTE_TYPES = ("REROUTE_SUGGESTED", "AMBULANCE_REASSIGNED", "REROUTE_REJECTED")


def pending_reroute_out(events: list[IncidentEvent]) -> Optional[dict]:
    """Latest REROUTE_SUGGESTED not yet accepted/rejected (drives the reroute banner)."""
    last = next((e for e in reversed(events) if e.type in REROUTE_TYPES), None)
    if last is None or last.type != "REROUTE_SUGGESTED":
        return None
    return {"event_id": last.id, "timestamp": iso(last.timestamp), **(last.payload or {})}


def iso(dt: Optional[datetime]) -> Optional[str]:
    return None if dt is None else dt.replace(microsecond=0).isoformat() + "Z"


def district_of(address: str) -> Optional[str]:
    m = re.search(r"([\wəƏıİöÖüÜğĞşŞçÇ]+) r\.", address or "")
    return m.group(1) if m else None


def freshness(updated_at: datetime, now: Optional[datetime] = None) -> dict:
    minutes = max(0.0, ((now or utcnow()) - updated_at).total_seconds() / 60)
    level = "red" if minutes > FRESH_RED_MIN else "yellow" if minutes > FRESH_YELLOW_MIN else "green"
    return {"updated_at": iso(updated_at), "minutes_ago": round(minutes, 1), "level": level}


def hospital_out(h: Hospital, route: Optional[dict] = None) -> dict:
    out = {
        "id": h.id, "name": h.name, "district": h.district, "lat": h.lat, "lng": h.lng,
        "capabilities": h.capabilities, "beds_available": h.beds_available,
        "resus_beds": h.resus_beds, "status": h.status,
        "is_demo": h.is_demo, "freshness": freshness(h.updated_at),
    }
    if route is not None:
        out["route_from_scene"] = route
    return out


def ambulance_out(a: Ambulance) -> dict:
    route = a.route_polyline or {}
    return {
        "id": a.id, "code": a.code, "type": a.type, "status": a.status,
        "base": {"lat": a.base_lat, "lng": a.base_lng},
        # jam / eta_before_jam_min only after a traffic jam (red route + citizen "tıxac" notice).
        "route": {**{k: route.get(k) for k in ("points", "distance_km", "eta_min", "traffic", "to")},
                  **{k: route[k] for k in ("jam", "eta_before_jam_min") if k in route}}
        if route else None,
        "route_started_at": iso(a.route_started_at),
        "position": ambulance_position(a),
    }


def event_out(e: IncidentEvent) -> dict:
    return {"id": e.id, "type": e.type, "status": e.status, "actor_role": e.actor_role,
            "actor_id": e.actor_id, "timestamp": iso(e.timestamp), "payload": e.payload}


AUDIT_ROLES = ("dispatcher", "admin")


def user_names(session: Session, ids) -> dict[int, str]:
    """Staff names for audit views (dispatcher/admin only; never sent to hospitals)."""
    wanted = {i for i in ids if i}
    if not wanted:
        return {}
    return {u.id: u.full_name for u in session.exec(select(User).where(User.id.in_(wanted))).all()}


def decision_out(session: Session, d: DispatchDecision, names: Optional[dict] = None) -> dict:
    """Recommended vs chosen with readable labels (ambulance code / hospital name) and reasons."""
    model = Ambulance if d.kind == "AMBULANCE" else Hospital

    def label(i: Optional[int]) -> Optional[str]:
        obj = session.get(model, i) if i else None
        return None if obj is None else (obj.code if d.kind == "AMBULANCE" else obj.name)

    scores = d.scores or []
    chosen = next((c for c in scores if c.get("id") == d.chosen_id), None)
    return {"id": d.id, "incident_id": d.incident_id, "kind": d.kind,
            "recommended_id": d.recommended_id, "chosen_id": d.chosen_id,
            "recommended_label": label(d.recommended_id), "chosen_label": label(d.chosen_id),
            "followed": d.recommended_id == d.chosen_id, "override_reason": d.override_reason,
            "actor_id": d.actor_id, "actor_name": (names or {}).get(d.actor_id),
            "created_at": iso(d.created_at), "scores": scores,
            "chosen_reasons": (chosen or {}).get("reasons") or []}


def durations(events: list[IncidentEvent]) -> dict:
    """Response (call -> on scene) and transport (transporting -> arrived) minutes, from events."""
    def first(status: str) -> Optional[datetime]:
        return next((e.timestamp for e in events if e.type == "STATUS_CHANGE" and e.status == status), None)

    def span(a: str, b: str) -> Optional[float]:
        x, y = first(a), first(b)
        return None if x is None or y is None else round((y - x).total_seconds() / 60, 1)

    return {"response_min": span("CREATED", "ON_SCENE"), "transport_min": span("TRANSPORTING", "ARRIVED"),
            "total_min": span("CREATED", "HANDED_OVER")}


def strip_for_role(data: dict, role: str) -> dict:
    if role == "hospital":
        for k in HOSPITAL_HIDDEN:
            data.pop(k, None)
    return data


def incident_summary(session: Session, inc: Incident, viewer: User) -> dict:
    citizen = session.get(User, inc.citizen_id) if inc.citizen_id else None
    amb = session.get(Ambulance, inc.ambulance_id) if inc.ambulance_id else None
    hosp = session.get(Hospital, inc.hospital_id) if inc.hospital_id else None
    data = {
        "id": inc.id, "code": inc.code, "status": inc.status, "priority": inc.priority,
        "citizen_id": inc.citizen_id,
        "patient_name": citizen.full_name if citizen else None,
        "patient_phone": citizen.phone if citizen else None,
        "patient_sex": inc.patient_sex, "patient_age": inc.patient_age,
        "symptoms": inc.symptoms, "red_flags": inc.red_flags,
        "address": inc.address, "address_details": inc.address_details,
        "district": district_of(inc.address), "lat": inc.lat, "lng": inc.lng,
        "ambulance": {"id": amb.id, "code": amb.code, "type": amb.type} if amb else None,
        "hospital": {"id": hosp.id, "name": hosp.name, "district": hosp.district,
                     "is_demo": hosp.is_demo} if hosp else None,
        "is_seeded": inc.is_seeded, "simulated": inc.is_seeded,
        "created_at": iso(inc.created_at), "cancelled_reason": inc.cancelled_reason,
        "rating": inc.rating, "feedback": inc.feedback,
    }
    return strip_for_role(data, viewer.role)


def settable_statuses(role: str) -> list[str]:
    """Statuses this role may ever set (UIs hide steps the role can never take)."""
    return [s for s, roles in ROLE_CAN_SET.items() if role in roles]


def eta_to_hospital(session: Session, inc: Incident) -> Optional[dict]:
    """Scene -> hospital ETA. Live (time along the polyline) once TRANSPORTING."""
    if not inc.hospital_id or inc.status in ("CREATED", "CANCELLED", "CLOSED"):
        return None
    if inc.status in ("ARRIVED", "HANDED_OVER"):
        return {"minutes": 0.0, "live": False, "arrived": True}
    if inc.status == "TRANSPORTING" and inc.ambulance_id:
        pos = ambulance_position(session.get(Ambulance, inc.ambulance_id))
        if pos.get("phase") == "to_hospital" and pos.get("eta_remaining_min") is not None:
            return {"minutes": pos["eta_remaining_min"], "live": True, "arrived": False}
    route = hospital_route(inc, session.get(Hospital, inc.hospital_id))
    return {"minutes": float(route.get("eta_min") or 0), "live": False, "arrived": False}


def incident_detail(session: Session, inc: Incident, viewer: User,
                    include_profile: bool = True) -> dict:
    """Full incident with timeline. Writes access_log rows (caller commits).

    include_profile=False lets polling clients skip the medical profile; they fetch it
    explicitly (GET /incidents/{id}/medical-profile) so every real read is logged once.
    """
    data = incident_summary(session, inc, viewer)
    events = session.exec(select(IncidentEvent).where(IncidentEvent.incident_id == inc.id)
                          .order_by(IncidentEvent.timestamp, IncidentEvent.id)).all()
    data["timeline"] = [event_out(e) for e in events]
    data["durations"] = durations(events)
    audit = viewer.role in AUDIT_ROLES
    decisions = session.exec(select(DispatchDecision).where(DispatchDecision.incident_id == inc.id)
                             .order_by(DispatchDecision.created_at, DispatchDecision.id)).all()
    names = user_names(session, [e.actor_id for e in events] + [d.actor_id for d in decisions]) if audit else {}
    if audit:
        for row, e in zip(data["timeline"], events):
            row["actor_name"] = names.get(e.actor_id)
    live = not inc.is_seeded and inc.status not in ("CLOSED", "CANCELLED")
    data["sla"] = compute_sla(events, now=utcnow() if live else None)
    data["vitals"] = [
        {"id": v.id, "bp_sys": v.bp_sys, "bp_dia": v.bp_dia, "pulse": v.pulse, "spo2": v.spo2,
         "temp": v.temp, "assessment": v.assessment, "recorded_at": iso(v.recorded_at)}
        for v in session.exec(select(VitalsReading).where(VitalsReading.incident_id == inc.id)
                              .order_by(VitalsReading.recorded_at)).all()
    ]
    data["hospital_assignments"] = [
        {"id": a.id, "hospital_id": a.hospital_id, "status": a.status,
         "hospital_name": (h.name if (h := session.get(Hospital, a.hospital_id)) else None),
         "decline_reason": a.decline_reason, "checklist": a.checklist,
         "created_at": iso(a.created_at), "updated_at": iso(a.updated_at)}
        for a in session.exec(select(HospitalAssignment)
                              .where(HospitalAssignment.incident_id == inc.id)).all()
    ]
    if viewer.role != "hospital":
        data["dispatch_decisions"] = [decision_out(session, d, names) for d in decisions]
    if inc.ambulance_id:
        amb = session.get(Ambulance, inc.ambulance_id)
        live_amb = ambulance_out(amb)
        data["ambulance"].update(position=live_amb["position"], route=live_amb["route"],
                                 route_started_at=live_amb["route_started_at"])
    data["pending_reroute"] = pending_reroute_out(events)
    data["allowed_transitions"] = sorted(
        s for s in ALLOWED.get(inc.status, set()) if viewer.role in ROLE_CAN_SET.get(s, set()))
    data["settable_statuses"] = settable_statuses(viewer.role)
    latest = session.exec(select(VitalsReading).where(VitalsReading.incident_id == inc.id)
                          .order_by(VitalsReading.recorded_at.desc())).first()
    data["preliminary_assessment"] = preliminary_assessment(inc.symptoms, {
        k: getattr(latest, k) for k in ("bp_sys", "bp_dia", "pulse", "spo2", "temp", "assessment")
    }) if latest else None
    data["eta_to_hospital"] = eta_to_hospital(session, inc)
    auto = any((e.payload or {}).get("auto_play") for e in events)
    data["demo_mode"] = {"auto_play": auto, "banner": DEMO_AUTO_BANNER if auto else None}

    log_access(session, viewer, inc.citizen_id, "incident", inc.id)

    # R8: medical profile only for crew/dispatcher, only with consent; the read is logged.
    data["medical_profile"] = None
    if viewer.role in MEDICAL_PROFILE_ROLES and inc.citizen_id:
        consent = has_consent(session, inc.citizen_id, "medical_profile")
        data["medical_profile_consent"] = consent
        if consent and include_profile:
            mp = session.exec(select(MedicalProfile)
                              .where(MedicalProfile.user_id == inc.citizen_id)).first()
            if mp:
                data["medical_profile"] = medical_profile_out(mp)
                log_access(session, viewer, inc.citizen_id, "medical_profile", inc.id)
    return strip_for_role(data, viewer.role)


def medical_profile_out(mp: MedicalProfile) -> dict:
    return {"blood_type": mp.blood_type, "allergies": mp.allergies,
            "chronic_conditions": mp.chronic_conditions, "emergency_contact": mp.emergency_contact}
