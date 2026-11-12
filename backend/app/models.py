"""SQLModel tables (SPEC section 5). Datetimes are stored as naive UTC."""
from datetime import datetime, timezone
from typing import Any, Optional

from sqlalchemy import JSON, Column
from sqlmodel import Field, SQLModel


def utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _json(default=list) -> Any:
    return Field(default_factory=default, sa_column=Column(JSON, nullable=False))


class User(SQLModel, table=True):
    __tablename__ = "users"
    id: Optional[int] = Field(default=None, primary_key=True)
    email: str = Field(index=True, unique=True)
    password_hash: str
    full_name: str
    phone: str
    role: str = Field(index=True)  # citizen/dispatcher/hospital/crew/admin
    hospital_id: Optional[int] = Field(default=None, foreign_key="hospitals.id")
    ambulance_id: Optional[int] = Field(default=None, foreign_key="ambulances.id")
    locale: str = "az"


class Incident(SQLModel, table=True):
    __tablename__ = "incidents"
    id: Optional[int] = Field(default=None, primary_key=True)
    code: str = Field(index=True, unique=True)  # MR-YYYY-NNNN
    citizen_id: Optional[int] = Field(default=None, foreign_key="users.id", index=True)
    status: str = Field(default="CREATED", index=True)
    priority: str = "MEDIUM"  # LOW/MEDIUM/HIGH/CRITICAL
    patient_sex: Optional[str] = None  # male/female
    patient_age: Optional[int] = None
    symptoms: list = _json()
    red_flags: list = _json()
    address: str
    # keys (SPEC §5, exact): bina, giriş, mərtəbə, mənzil, domofon, orientir
    address_details: dict = _json(dict)
    lat: float
    lng: float
    ambulance_id: Optional[int] = Field(default=None, foreign_key="ambulances.id")
    hospital_id: Optional[int] = Field(default=None, foreign_key="hospitals.id")
    is_seeded: bool = False
    created_at: datetime = Field(default_factory=utcnow)
    cancelled_reason: Optional[str] = None
    rating: Optional[int] = None  # 1-5 (validated at the API layer)
    feedback: Optional[str] = None


class IncidentEvent(SQLModel, table=True):
    __tablename__ = "incident_events"
    id: Optional[int] = Field(default=None, primary_key=True)
    incident_id: int = Field(foreign_key="incidents.id", index=True)
    type: str  # STATUS_CHANGE / VITALS_RECORDED / ...
    status: str  # incident status after the event
    actor_role: str
    actor_id: Optional[int] = Field(default=None, foreign_key="users.id")
    timestamp: datetime = Field(default_factory=utcnow)
    payload: dict = _json(dict)


class Ambulance(SQLModel, table=True):
    __tablename__ = "ambulances"
    id: Optional[int] = Field(default=None, primary_key=True)
    code: str = Field(index=True, unique=True)  # A-127
    type: str  # BLS/ALS/ICU
    status: str = "IDLE"  # IDLE/BUSY/OFFLINE
    base_lat: float
    base_lng: float
    # {points: [[lat, lng], ...], distance_km, eta_min, traffic}
    route_polyline: dict = _json(dict)
    route_started_at: Optional[datetime] = None


class Hospital(SQLModel, table=True):
    __tablename__ = "hospitals"
    id: Optional[int] = Field(default=None, primary_key=True)
    name: str
    district: str
    lat: float
    lng: float
    capabilities: list = _json()
    beds_available: int = 0  # emergency beds
    resus_beds: int = 0  # resuscitation beds
    status: str = "OPEN"  # OPEN/LIMITED/CLOSED
    updated_at: datetime = Field(default_factory=utcnow)
    is_demo: bool = True


class VitalsReading(SQLModel, table=True):
    __tablename__ = "vitals_readings"
    id: Optional[int] = Field(default=None, primary_key=True)
    incident_id: int = Field(foreign_key="incidents.id", index=True)
    crew_user_id: Optional[int] = Field(default=None, foreign_key="users.id")
    bp_sys: Optional[int] = None
    bp_dia: Optional[int] = None
    pulse: Optional[int] = None
    spo2: Optional[int] = None
    temp: Optional[float] = None
    assessment: Optional[str] = None
    recorded_at: datetime = Field(default_factory=utcnow)


class HospitalAssignment(SQLModel, table=True):
    __tablename__ = "hospital_assignments"
    id: Optional[int] = Field(default=None, primary_key=True)
    incident_id: int = Field(foreign_key="incidents.id", index=True)
    hospital_id: int = Field(foreign_key="hospitals.id", index=True)
    status: str = "PROPOSED"  # PROPOSED/ACCEPTED/DECLINED/CONFIRMED
    decline_reason: Optional[str] = None
    checklist: dict = _json(dict)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class DispatchDecision(SQLModel, table=True):
    __tablename__ = "dispatch_decisions"
    id: Optional[int] = Field(default=None, primary_key=True)
    incident_id: int = Field(foreign_key="incidents.id", index=True)
    kind: str  # AMBULANCE/HOSPITAL
    recommended_id: int
    chosen_id: int
    override_reason: Optional[str] = None  # required when chosen_id != recommended_id
    actor_id: Optional[int] = Field(default=None, foreign_key="users.id")
    created_at: datetime = Field(default_factory=utcnow)
    scores: list = _json()


class Consent(SQLModel, table=True):
    """Append-only: the latest row per (user_id, type) is the effective consent."""

    __tablename__ = "consents"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", index=True)
    type: str  # location/medical_profile/data_sharing
    granted: bool
    granted_at: datetime = Field(default_factory=utcnow)


class MedicalProfile(SQLModel, table=True):
    __tablename__ = "medical_profiles"
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", index=True, unique=True)
    blood_type: Optional[str] = None
    allergies: Optional[str] = None
    chronic_conditions: Optional[str] = None
    emergency_contact: Optional[str] = None


class AccessLog(SQLModel, table=True):
    __tablename__ = "access_logs"
    id: Optional[int] = Field(default=None, primary_key=True)
    actor_id: Optional[int] = Field(default=None, foreign_key="users.id")
    actor_role: str
    incident_id: Optional[int] = Field(default=None, foreign_key="incidents.id")
    subject_user_id: int = Field(foreign_key="users.id", index=True)
    resource: str  # incident / incident_summary / medical_profile
    time: datetime = Field(default_factory=utcnow)
