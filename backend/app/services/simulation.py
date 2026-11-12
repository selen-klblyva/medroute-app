"""Ambulance positions from elapsed time along precomputed polylines (R7).

position = f(now - phase_start) * DEMO_SPEED along the current phase polyline.
Phases: base -> scene (starts at DISPATCHED), scene -> hospital (starts at TRANSPORTING).
Position is clamped at the end of a phase; crew status buttons, not the clock, change status.
"""
from datetime import datetime
from typing import Optional

from app.config import demo_speed
from app.models import Ambulance, utcnow

PHASES = {"scene": "to_scene", "hospital": "to_hospital", "parked": "parked"}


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


def remaining_points(points: list[list[float]], fraction: float) -> list[list[float]]:
    """The polyline from `fraction` to the end (current position first)."""
    if not points:
        return []
    fraction = max(0.0, min(1.0, fraction))
    seg = [((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) ** 0.5 for a, b in zip(points, points[1:])]
    target, walked = sum(seg) * fraction, 0.0
    for i, length in enumerate(seg):
        if walked + length >= target:
            return [point_along(points, fraction)] + [list(p) for p in points[i + 1:]]
        walked += length
    return [list(points[-1])]


def sim_elapsed_min(started_at: datetime, now: Optional[datetime] = None,
                    speed: Optional[float] = None) -> float:
    real_min = max(0.0, ((now or utcnow()) - started_at).total_seconds() / 60)
    return real_min * (speed if speed is not None else demo_speed())


def route_progress(route: dict, started_at: Optional[datetime], now: Optional[datetime] = None,
                   speed: Optional[float] = None) -> dict:
    """Pure: progress of a route started at `started_at` (simulated minutes, clamped)."""
    points = route.get("points") or []
    eta_min = float(route.get("eta_min") or 0)
    if not started_at or not points:
        return {"fraction": 0.0, "elapsed_min": 0.0, "remaining_min": None}
    elapsed = sim_elapsed_min(started_at, now, speed)
    frac = 1.0 if eta_min <= 0 else max(0.0, min(1.0, elapsed / eta_min))
    return {"fraction": frac, "elapsed_min": elapsed,
            "remaining_min": round(max(0.0, eta_min - elapsed), 1)}


def ambulance_position(amb: Ambulance, now: Optional[datetime] = None) -> dict:
    """Current position: base when idle, else time-based progress along route_polyline."""
    route = amb.route_polyline or {}
    points = route.get("points") or []
    if not amb.route_started_at or not points:
        return {"lat": amb.base_lat, "lng": amb.base_lng, "progress": 0.0,
                "eta_remaining_min": None, "phase": "idle" if amb.status == "IDLE" else "base"}
    p = route_progress(route, amb.route_started_at, now)
    lat, lng = point_along(points, p["fraction"])
    phase = PHASES.get(route.get("to"), "to_scene")
    return {"lat": lat, "lng": lng, "progress": round(p["fraction"], 3),
            "eta_remaining_min": None if phase == "parked" else p["remaining_min"],
            "phase": phase, "arrived": p["fraction"] >= 1.0 and phase != "parked"}


def slowed_route(route: dict, started_at: Optional[datetime], delay_min: float,
                 now: Optional[datetime] = None) -> dict:
    """Pure: traffic jam on the REMAINING part of a route.

    Returns a new route starting at the current position whose ETA is the remaining time
    plus `delay_min` (the caller restarts the phase clock at `now`).
    """
    points = route.get("points") or []
    p = route_progress(route, started_at, now)
    remaining = p["remaining_min"] if p["remaining_min"] is not None else float(route.get("eta_min") or 0)
    rest = remaining_points(points, p["fraction"])
    dist = float(route.get("distance_km") or 0) * (1 - p["fraction"])
    return {**route, "points": rest if len(rest) > 1 else rest * 2,
            "distance_km": round(dist, 1), "eta_min": round(remaining + delay_min, 1),
            "traffic": "heavy", "jam": True, "eta_before_jam_min": round(remaining, 1)}
