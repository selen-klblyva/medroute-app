"""SLA timers computed from incident_events (never stored, SPEC §5)."""
from datetime import datetime
from typing import Iterable, Optional

from app.models import IncidentEvent

# (name, from_status, to_status, yellow_min, red_min) — SPEC §8.1
SLA_DEFS = [
    ("call_to_dispatch", "CREATED", "DISPATCHED", 2, 3),
    ("dispatch_to_scene", "DISPATCHED", "ON_SCENE", 10, 15),
    ("scene_to_hospital", "ON_SCENE", "ARRIVED", 15, 25),
]


def _first(events: list[IncidentEvent], status: str) -> Optional[datetime]:
    for e in events:
        if e.type == "STATUS_CHANGE" and e.status == status:
            return e.timestamp
    return None


def compute_sla(events: Iterable[IncidentEvent], now: Optional[datetime] = None) -> list[dict]:
    """Minutes per SLA leg. Open legs run until `now` (live) and are marked running."""
    evs = sorted(events, key=lambda e: (e.timestamp, e.id or 0))
    out = []
    for name, a, b, yellow, red in SLA_DEFS:
        start, end = _first(evs, a), _first(evs, b)
        if start is None:
            out.append({"name": name, "minutes": None, "level": None, "running": False,
                        "yellow_min": yellow, "red_min": red})
            continue
        running = end is None
        stop = end or now
        minutes = None if stop is None else round((stop - start).total_seconds() / 60, 1)
        level = None
        if minutes is not None:
            level = "red" if minutes > red else "yellow" if minutes > yellow else "green"
        out.append({"name": name, "minutes": minutes, "level": level, "running": running,
                    "yellow_min": yellow, "red_min": red})
    return out
