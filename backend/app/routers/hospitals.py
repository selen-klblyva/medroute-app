"""Router: hospitals (list with freshness, capacity editor)."""
from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session, select

from app import canonical as C
from app.auth import get_current_user, require_roles
from app.db import get_session
from app.models import Hospital, User, utcnow
from app.schemas import CapacityIn
from app.serializers import hospital_out

router = APIRouter(prefix="/hospitals", tags=["hospitals"])


def _canonical_route(h: Hospital) -> dict | None:
    return C.hospital_route(h.name) if any(x["name"] == h.name for x in C.HOSPITALS) else None


@router.get("")
def list_hospitals(user: User = Depends(get_current_user),
                   session: Session = Depends(get_session)) -> list[dict]:
    return [hospital_out(h, _canonical_route(h))
            for h in session.exec(select(Hospital).order_by(Hospital.id)).all()]


@router.patch("/{hospital_id}/capacity")
def update_capacity(hospital_id: int, body: CapacityIn,
                    user: User = Depends(require_roles("hospital", "admin")),
                    session: Session = Depends(get_session)) -> dict:
    h = session.get(Hospital, hospital_id)
    if h is None:
        raise HTTPException(404, "Hospital not found")
    if user.role == "hospital" and user.hospital_id != hospital_id:
        raise HTTPException(403, "You can only edit your own hospital")
    changes = body.model_dump(exclude_none=True)
    for k, v in changes.items():
        setattr(h, k, v)
    h.updated_at = utcnow()  # "son yenilənmə" — even a no-op save confirms freshness
    session.add(h)
    session.commit()
    session.refresh(h)
    return hospital_out(h, _canonical_route(h))
