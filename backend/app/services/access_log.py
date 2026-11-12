"""Consent checks and access_log writes for patient data reads (R8)."""
from typing import Optional

from sqlmodel import Session, select

from app.models import AccessLog, Consent, User

CONSENT_TYPES = ("location", "medical_profile", "data_sharing")
MEDICAL_PROFILE_ROLES = ("crew", "dispatcher")  # R8: only with consent


def has_consent(session: Session, user_id: Optional[int], type_: str) -> bool:
    """Latest consent row per (user, type) wins; no row = not granted."""
    if user_id is None:
        return False
    row = session.exec(
        select(Consent).where(Consent.user_id == user_id, Consent.type == type_)
        .order_by(Consent.granted_at.desc(), Consent.id.desc())
    ).first()
    return bool(row and row.granted)


def log_access(session: Session, actor: User, subject_user_id: Optional[int],
               resource: str, incident_id: Optional[int] = None) -> None:
    """Write an access_log row for a read of someone else's patient data.

    Self-reads and incidents without a linked citizen (simulated city data) are not logged.
    Caller commits.
    """
    if subject_user_id is None or subject_user_id == actor.id:
        return
    session.add(AccessLog(actor_id=actor.id, actor_role=actor.role, incident_id=incident_id,
                          subject_user_id=subject_user_id, resource=resource))
