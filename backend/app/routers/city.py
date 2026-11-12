"""Router: city layer (simulated data only — labelled as such)."""
from collections import Counter, defaultdict
from statistics import mean

from fastapi import APIRouter, Depends, Query
from sqlmodel import Session, select

from app.auth import require_roles
from app.canonical import BAKU_UTC_OFFSET
from app.db import get_session
from app.models import Hospital, Incident, IncidentEvent, User
from app.serializers import district_of, hospital_out
from app.services.sla import compute_sla

router = APIRouter(prefix="/city", tags=["city"])
staff = require_roles("dispatcher", "admin", "hospital")
SIM_LABEL = {"simulated": True, "label_az": "simulyasiya nəticəsidir",
             "label_en": "simulation result — not real data"}


def _seeded(session: Session) -> list[Incident]:
    return session.exec(select(Incident).where(Incident.is_seeded == True,  # noqa: E712
                                               Incident.citizen_id == None)).all()  # noqa: E711


@router.get("/overview")
def overview(user: User = Depends(staff), session: Session = Depends(get_session)) -> dict:
    incidents = _seeded(session)
    by_hour = [0] * 24
    by_district: Counter = Counter()
    district_hours: dict[str, Counter] = defaultdict(Counter)
    points = []
    for inc in incidents:
        hour = (inc.created_at + BAKU_UTC_OFFSET).hour  # Baku local hour
        d = district_of(inc.address) or "?"
        by_hour[hour] += 1
        by_district[d] += 1
        district_hours[d][hour] += 1
        points.append({"lat": inc.lat, "lng": inc.lng, "district": d, "hour": hour,
                       "priority": inc.priority})

    load: dict[str, dict] = defaultdict(lambda: {"beds_available": 0, "hospitals": []})
    for h in session.exec(select(Hospital)).all():
        load[h.district]["beds_available"] += h.beds_available
        load[h.district]["hospitals"].append(hospital_out(h))

    recs = []
    for district, count in by_district.most_common(3):
        hours = district_hours[district]
        # busiest 3-hour window
        start = max(range(24), key=lambda s: sum(hours[(s + k) % 24] for k in range(3)))
        window = f"{start:02d}:00–{(start + 3) % 24:02d}:00"
        recs.append({
            "district": district, "incidents": count, "window": window,
            "text_az": f"{window} aralığında {district} r.-na əlavə ambulans yerləşdirin",
            "text_en": f"Position an extra ambulance in {district} district during {window}",
        })
    return {**SIM_LABEL, "incident_count": len(incidents), "by_hour": by_hour,
            "by_district": dict(by_district), "points": points,
            "hospital_load_by_district": [{"district": k, **v} for k, v in load.items()],
            "deployment_recommendations": recs}


@router.get("/impact")
def impact(
    classic_call_to_dispatch_min: float = Query(5.0, ge=0, le=60),
    classic_hospital_search_min: float = Query(8.0, ge=0, le=60),
    classic_handover_min: float = Query(10.0, ge=0, le=60),
    medroute_handover_min: float = Query(3.0, ge=0, le=60),
    incidents_per_day: int = Query(100, ge=1, le=10000),
    user: User = Depends(staff), session: Session = Depends(get_session),
) -> dict:
    """Klassik rejim vs MedRoute — simulated comparison with editable assumptions."""
    dispatch, search = [], []
    for inc in _seeded(session):
        if inc.status != "CLOSED":  # compare completed cases only
            continue
        events = session.exec(select(IncidentEvent).where(IncidentEvent.incident_id == inc.id)
                              .order_by(IncidentEvent.timestamp, IncidentEvent.id)).all()
        sla = {s["name"]: s["minutes"] for s in compute_sla(events)}
        if sla["call_to_dispatch"] is not None:
            dispatch.append(sla["call_to_dispatch"])
        ts = {e.status: e.timestamp for e in events if e.type == "STATUS_CHANGE"}
        if "HOSPITAL_PROPOSED" in ts and "HOSPITAL_CONFIRMED" in ts:
            search.append((ts["HOSPITAL_CONFIRMED"] - ts["HOSPITAL_PROPOSED"]).total_seconds() / 60)
    m_dispatch = round(mean(dispatch), 1) if dispatch else 0.0
    m_search = round(mean(search), 1) if search else 0.0
    classic = classic_call_to_dispatch_min + classic_hospital_search_min + classic_handover_min
    medroute = m_dispatch + m_search + medroute_handover_min
    saved = round(classic - medroute, 1)
    return {
        **SIM_LABEL,
        "assumptions": {"classic_call_to_dispatch_min": classic_call_to_dispatch_min,
                        "classic_hospital_search_min": classic_hospital_search_min,
                        "classic_handover_min": classic_handover_min,
                        "medroute_handover_min": medroute_handover_min,
                        "incidents_per_day": incidents_per_day},
        "classic": {"call_to_dispatch_min": classic_call_to_dispatch_min,
                    "hospital_search_min": classic_hospital_search_min,
                    "handover_min": classic_handover_min, "total_min": round(classic, 1)},
        "medroute": {"call_to_dispatch_min": m_dispatch, "hospital_search_min": m_search,
                     "handover_min": medroute_handover_min, "total_min": round(medroute, 1)},
        "saved_min_per_incident": saved,
        "saved_hours_per_day": round(saved * incidents_per_day / 60, 1),
        "sample_size": len(dispatch),
    }
