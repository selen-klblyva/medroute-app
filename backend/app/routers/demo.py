"""Router: demo panel (reset, canonical incident)."""
from fastapi import APIRouter, Depends
from sqlmodel import Session

from app.auth import rate_limiter, require_roles
from app.db import engine
from app.models import User
from app.seed import create_canonical_incident, reset_and_seed
from app.serializers import incident_summary

router = APIRouter(prefix="/demo", tags=["demo"])
demo_roles = require_roles("dispatcher", "admin")


@router.post("/reset")
def reset(user: User = Depends(demo_roles)) -> dict:
    """Drop and re-seed everything. Existing tokens stay valid (user ids are stable)."""
    summary = reset_and_seed()
    rate_limiter.reset()
    return {"ok": True, "seeded": summary}


@router.post("/new-incident", status_code=201)
def new_incident(user: User = Depends(demo_roles)) -> dict:
    """(Re)create the canonical MR-2026-0148 in CREATED (real timestamps)."""
    with Session(engine) as session:
        inc = create_canonical_incident(session)
        return incident_summary(session, inc, user)
