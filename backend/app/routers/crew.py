"""Router: crew (field statuses + vitals). The crew is the source of vitals."""
from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session

from app import canonical as C
from app.auth import require_roles
from app.db import get_session
from app.deps import load_incident
from app.models import Ambulance, Hospital, Incident, User, VitalsReading, utcnow
from app.schemas import CrewStatusIn, VitalsIn
from app.serializers import incident_detail
from app.services.transitions import Actor, TransitionError, record_event, transition

router = APIRouter(prefix="/incidents", tags=["crew"])

VITALS_STATUSES = {"ON_SCENE", "HOSPITAL_PROPOSED", "HOSPITAL_CONFIRMED", "TRANSPORTING", "ARRIVED"}
AVG_CITY_SPEED_KMH = 30.0
ROAD_FACTOR = 1.3


def _estimated_route(start: tuple[float, float], end: tuple[float, float], to: str) -> dict:
    km = round(C.haversine_km(start, end) * ROAD_FACTOR, 1)
    return {"points": C.polyline(start, end), "distance_km": km,
            "eta_min": max(1, round(km / AVG_CITY_SPEED_KMH * 60)), "traffic": None, "to": to}


def _park(amb: Ambulance, lat: float, lng: float) -> None:
    amb.route_polyline = {"points": [[lat, lng]], "distance_km": 0, "eta_min": 0, "to": "parked"}
    amb.route_started_at = utcnow()


def _move_ambulance(session: Session, inc: Incident, amb: Ambulance, status: str) -> None:
    """Ambulance side effects of crew field statuses (positions follow polylines, R7)."""
    scene = (inc.lat, inc.lng)
    if status == "EN_ROUTE":
        route = (C.approach_route(amb.code) if inc.code == C.CANONICAL_CODE else None) \
            or _estimated_route((amb.base_lat, amb.base_lng), scene, "scene")
        amb.route_polyline, amb.route_started_at, amb.status = route, utcnow(), "BUSY"
    elif status == "ON_SCENE":
        _park(amb, *scene)
    elif status == "TRANSPORTING":
        hosp = session.get(Hospital, inc.hospital_id)
        canonical = inc.code == C.CANONICAL_CODE and any(h["name"] == hosp.name for h in C.HOSPITALS)
        amb.route_polyline = C.hospital_route(hosp.name) if canonical \
            else _estimated_route(scene, (hosp.lat, hosp.lng), "hospital")
        amb.route_started_at = utcnow()
    elif status == "ARRIVED":
        hosp = session.get(Hospital, inc.hospital_id)
        _park(amb, hosp.lat, hosp.lng)
    session.add(amb)


@router.post("/{incident_id}/status")
def crew_status(incident_id: int, body: CrewStatusIn, user: User = Depends(require_roles("crew")),
                session: Session = Depends(get_session)) -> dict:
    inc = load_incident(session, incident_id, user)
    try:
        transition(session, inc, body.status, Actor(user.role, user.id))
    except TransitionError as e:
        raise HTTPException(409, str(e))
    _move_ambulance(session, inc, session.get(Ambulance, inc.ambulance_id), body.status)
    session.commit()
    session.refresh(inc)
    data = incident_detail(session, inc, user)
    session.commit()
    return data


@router.post("/{incident_id}/vitals", status_code=201)
def add_vitals(incident_id: int, body: VitalsIn, user: User = Depends(require_roles("crew")),
               session: Session = Depends(get_session)) -> dict:
    inc = load_incident(session, incident_id, user)
    if inc.status not in VITALS_STATUSES:
        raise HTTPException(409, f"Vitals can be recorded only on scene (status: {inc.status})")
    values = body.model_dump(exclude_none=True)
    if not values:
        raise HTTPException(422, "At least one vital sign or assessment is required")
    reading = VitalsReading(incident_id=inc.id, crew_user_id=user.id, **values)
    session.add(reading)
    record_event(session, inc, "VITALS_RECORDED", Actor(user.role, user.id), values,
                 at=reading.recorded_at)
    session.commit()
    data = incident_detail(session, inc, user)
    session.commit()
    return data
