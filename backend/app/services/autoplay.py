"""Demo auto-play of the canonical scenario (SPEC §8.7) as an asyncio task.

It does NOT fake autonomy (R1): every decision goes through transition()/workflow with the
real role that owns it (dispatcher decisions as actor_role="dispatcher") and the payload
{"demo": true, "auto_play": true}; the UI shows the "Demo avtomatik rejim" banner.
Delays follow the canonical timeline in simulated minutes, scaled by DEMO_SPEED.
"""
import asyncio
from typing import Awaitable, Callable, Optional

from sqlmodel import Session, select

from app import canonical as C
from app.config import demo_speed
from app.db import engine
from app.models import Ambulance, Incident, User
from app.services import workflow
from app.services.recommendations import ambulance_recs, hospital_recs
from app.services.transitions import Actor, transition

BANNER = "Demo avtomatik rejim"
DEMO = {"demo": True, "auto_play": True}
STATE: dict = {"task": None, "incident_id": None, "step": None, "running": False, "error": None}

Sleep = Callable[[float], Awaitable[None]]


def _actor(session: Session, role: str, **link) -> Actor:
    q = select(User).where(User.role == role)
    for k, v in link.items():
        q = q.where(getattr(User, k) == v)
    u = session.exec(q).first()
    return Actor(role, u.id if u else None)


def _dispatch(s: Session, inc: Incident) -> None:
    rec = ambulance_recs(s, inc)["recommended_id"]
    workflow.dispatch(s, inc, rec, _actor(s, "dispatcher"), extra={**DEMO, "quick": True})


def _crew(status: str):
    def step(s: Session, inc: Incident) -> None:
        crew = _actor(s, "crew", ambulance_id=inc.ambulance_id)
        workflow.crew_status(s, inc, status, crew, DEMO)
    return step


def _vitals(s: Session, inc: Incident) -> None:
    values = {**C.CANONICAL_VITALS, "assessment": C.CANONICAL_ASSESSMENT}
    workflow.record_vitals(s, inc, values, _actor(s, "crew", ambulance_id=inc.ambulance_id), DEMO)


def _confirm(s: Session, inc: Incident) -> None:
    rec = hospital_recs(s, inc)["recommended_id"]
    workflow.confirm_hospital(s, inc, rec, _actor(s, "dispatcher"), extra=DEMO)


def _handover(s: Session, inc: Incident) -> None:
    transition(s, inc, "HANDED_OVER", _actor(s, "hospital", hospital_id=inc.hospital_id), DEMO)


def _approach_eta(s: Session, inc: Incident) -> float:
    return float((s.get(Ambulance, inc.ambulance_id).route_polyline or {}).get("eta_min") or 7)


# (name, wait-before in simulated minutes | callable, action). Canonical timeline (SPEC §6).
STEPS = [
    ("DISPATCHED", 1, _dispatch),             # 09:41 -> 09:42
    ("EN_ROUTE", 0, _crew("EN_ROUTE")),
    ("ON_SCENE", _approach_eta, _crew("ON_SCENE")),  # 09:49
    ("VITALS", 7, _vitals),                   # 09:56 (system proposes the hospital)
    ("HOSPITAL_CONFIRMED", 2, _confirm),      # 09:58
    ("TRANSPORTING", 0, _crew("TRANSPORTING")),
    ("ARRIVED", 12, _crew("ARRIVED")),        # 10:10
    ("HANDED_OVER", 3, _handover),            # 10:13
]


async def run(incident_id: int, sleep: Sleep = asyncio.sleep, speed: Optional[float] = None) -> None:
    STATE.update(incident_id=incident_id, running=True, error=None, step=None)
    try:
        for name, wait, action in STEPS:
            with Session(engine) as s:
                inc = s.get(Incident, incident_id)
                minutes = wait(s, inc) if callable(wait) else wait
            await sleep(minutes * 60 / (speed or demo_speed()))
            with Session(engine) as s:
                inc = s.get(Incident, incident_id)
                if inc is None or inc.status in ("CANCELLED", "CLOSED"):
                    return
                action(s, inc)
                s.commit()
            STATE["step"] = name
    except asyncio.CancelledError:
        raise
    except Exception as e:  # e.g. a human acted first: stop, never force the flow
        STATE["error"] = f"{type(e).__name__}: {e}"
    finally:
        STATE["running"] = False


def start(incident_id: int) -> None:
    stop()
    STATE["task"] = asyncio.get_running_loop().create_task(run(incident_id))


def stop() -> None:
    task = STATE.get("task")
    if task is not None and not task.done():
        task.cancel()
    STATE.update(task=None, running=False)


def status() -> dict:
    return {"running": STATE["running"], "incident_id": STATE["incident_id"],
            "step": STATE["step"], "error": STATE["error"], "banner": BANNER}



# ------------------------------------------------------------------ demo script (docs/DEMO_SCRIPT.md)
# Field steps the /demo panel may advance for the crew/hospital (their real roles, marked demo).
# Dispatcher decisions are NEVER advanced here (R1): the panel waits for /dispatcher instead.
FIELD_STEPS: dict[str, list[tuple[str, Callable]]] = {
    "DISPATCHED": [("EN_ROUTE", _crew("EN_ROUTE")), ("ON_SCENE", _crew("ON_SCENE"))],
    "EN_ROUTE": [("ON_SCENE", _crew("ON_SCENE"))],
    "HOSPITAL_CONFIRMED": [("TRANSPORTING", _crew("TRANSPORTING"))],
    "TRANSPORTING": [("ARRIVED", _crew("ARRIVED"))],
    "ARRIVED": [("HANDED_OVER", _handover)],
}

# (key, owner) in script order. owner: demo = /demo button, dispatcher = /dispatcher, field = "Növbəti addım".
SCRIPT = [
    ("call", "demo"), ("dispatch", "dispatcher"), ("traffic", "demo"), ("on_scene", "field"),
    ("vitals", "field"), ("stale", "demo"), ("decline", "demo"), ("confirm", "dispatcher"),
    ("handover", "field"),
]


def has_vitals(session: Session, inc: Incident) -> bool:
    return workflow.latest_vitals(session, inc) is not None


def field_action(session: Session, inc: Incident) -> Optional[tuple[str, list[Callable]]]:
    """What "Növbəti addım" would do now, or None when a dispatcher decision is pending."""
    if workflow.pending_reroute(session, inc) is not None:
        return None
    if inc.status == "ON_SCENE" and not has_vitals(session, inc):
        return "VITALS", [_vitals]
    steps = FIELD_STEPS.get(inc.status)
    if not steps:
        return None
    return steps[-1][0], [fn for _, fn in steps]
