"""Ambulance positions from elapsed time along precomputed polylines (R7)."""
from datetime import datetime
from typing import Optional

from app.models import Ambulance, utcnow


def point_along(points: list[list[float]], fraction: float) -> list[float]:
    """Interpolate a position at `fraction` (0..1) of the polyline length."""
    if not points:
        raise ValueError("empty polyline")
    fraction = max(0.0, min(1.0, fraction))
    if len(points) == 1 or fraction == 0:
        return list(points[0])
    seg = [((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) ** 0.5 for a, b in zip(points, points[1:])]
    target = sum(seg) * fraction
    for (a, b), length in zip(zip(points, points[1:]), seg):
        if target <= length and length > 0:
            t = target / length
            return [round(a[0] + (b[0] - a[0]) * t, 6), round(a[1] + (b[1] - a[1]) * t, 6)]
        target -= length
    return list(points[-1])


def ambulance_position(amb: Ambulance, now: Optional[datetime] = None) -> dict:
    """Current position: base when idle, else time-based progress along route_polyline."""
    route = amb.route_polyline or {}
    points = route.get("points") or []
    if not amb.route_started_at or not points:
        return {"lat": amb.base_lat, "lng": amb.base_lng, "progress": 0.0, "eta_remaining_min": None}
    eta_min = float(route.get("eta_min") or 1)
    elapsed = ((now or utcnow()) - amb.route_started_at).total_seconds() / 60
    frac = max(0.0, min(1.0, elapsed / eta_min))
    lat, lng = point_along(points, frac)
    return {"lat": lat, "lng": lng, "progress": round(frac, 3),
            "eta_remaining_min": round(max(0.0, eta_min - elapsed), 1)}
