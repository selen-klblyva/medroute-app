"""Ambulance side effects of incident phases (routes are precomputed polylines, R7)."""
from typing import Optional

from sqlmodel import Session

from app import canonical as C
from app.engine import estimate_route
from app.models import Ambulance, Hospital, Incident, utcnow


def approach_route(inc: Incident, amb: Ambulance) -> dict:
    """Route base -> scene: the canonical precomputed route when it exists, else estimated."""
    canonical = C.approach_route(amb.code) if inc.code == C.CANONICAL_CODE else None
    return canonical or estimate_route((amb.base_lat, amb.base_lng), (inc.lat, inc.lng), "scene")


def hospital_route(inc: Incident, hosp: Hospital) -> dict:
    """Route scene -> hospital."""
    if inc.code == C.CANONICAL_CODE and any(h["name"] == hosp.name for h in C.HOSPITALS):
        return C.hospital_route(hosp.name)
    return estimate_route((inc.lat, inc.lng), (hosp.lat, hosp.lng), "hospital")


def idle_route(amb: Ambulance) -> dict:
    if not any(a["code"] == amb.code for a in C.AMBULANCES):
        return {}
    return C.approach_route(amb.code) or {}


def _park(amb: Ambulance, lat: float, lng: float) -> None:
    amb.route_polyline = {"points": [[lat, lng]], "distance_km": 0, "eta_min": 0, "to": "parked"}
    amb.route_started_at = utcnow()


def start_approach(session: Session, inc: Incident, amb: Ambulance) -> None:
    """Phase base -> scene starts at DISPATCHED."""
    amb.route_polyline, amb.route_started_at, amb.status = approach_route(inc, amb), utcnow(), "BUSY"
    session.add(amb)


def release(session: Session, amb: Optional[Ambulance]) -> None:
    if amb is None:
        return
    amb.status, amb.route_started_at, amb.route_polyline = "IDLE", None, idle_route(amb)
    session.add(amb)


def on_status(session: Session, inc: Incident, amb: Ambulance, status: str) -> None:
    """Crew field statuses move the ambulance between phases (the clock never does)."""
    scene = (inc.lat, inc.lng)
    if status == "EN_ROUTE":
        if not amb.route_started_at or (amb.route_polyline or {}).get("to") != "scene":
            start_approach(session, inc, amb)  # e.g. dispatched without a started phase
        amb.status = "BUSY"
    elif status == "ON_SCENE":
        _park(amb, *scene)
    elif status == "TRANSPORTING":
        amb.route_polyline = hospital_route(inc, session.get(Hospital, inc.hospital_id))
        amb.route_started_at = utcnow()
    elif status == "ARRIVED":
        hosp = session.get(Hospital, inc.hospital_id)
        _park(amb, hosp.lat, hosp.lng)
    session.add(amb)
