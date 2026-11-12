"""API request schemas (Pydantic validation)."""
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class LoginIn(_Strict):
    email: str = Field(min_length=3, max_length=200)
    password: str = Field(min_length=1, max_length=200)


class AddressDetails(BaseModel):
    """Keys exactly per SPEC §5 (bina, giriş, mərtəbə, mənzil, domofon, orientir)."""

    model_config = ConfigDict(extra="forbid", populate_by_name=True, str_strip_whitespace=True)
    bina: Optional[str] = Field(default=None, max_length=50)
    giris: Optional[str] = Field(default=None, max_length=50, alias="giriş")
    mertebe: Optional[str] = Field(default=None, max_length=50, alias="mərtəbə")
    menzil: Optional[str] = Field(default=None, max_length=50, alias="mənzil")
    domofon: Optional[str] = Field(default=None, max_length=50)
    orientir: Optional[str] = Field(default=None, max_length=200)

    def as_json(self) -> dict:
        return self.model_dump(by_alias=True, exclude_none=True)


class IncidentCreate(_Strict):
    patient_sex: Optional[Literal["male", "female"]] = None
    patient_age: Optional[int] = Field(default=None, ge=0, le=120)
    symptoms: list[str] = Field(min_length=1, max_length=10)
    red_flags: list[str] = Field(default_factory=list, max_length=10)
    address: str = Field(min_length=3, max_length=300)
    address_details: AddressDetails = Field(default_factory=AddressDetails)
    lat: float = Field(ge=40.0, le=41.0)  # Baku area
    lng: float = Field(ge=49.4, le=50.5)

    @field_validator("symptoms", "red_flags")
    @classmethod
    def _items(cls, v: list[str]) -> list[str]:
        v = [s.strip() for s in v]
        if any(not s or len(s) > 100 for s in v):
            raise ValueError("items must be 1-100 chars")
        return v


class CancelIn(_Strict):
    reason: str = Field(min_length=2, max_length=300)


class CrewStatusIn(_Strict):
    status: Literal["EN_ROUTE", "ON_SCENE", "TRANSPORTING", "ARRIVED"]


class VitalsIn(_Strict):
    bp_sys: Optional[int] = Field(default=None, ge=40, le=300)
    bp_dia: Optional[int] = Field(default=None, ge=20, le=200)
    pulse: Optional[int] = Field(default=None, ge=20, le=250)
    spo2: Optional[int] = Field(default=None, ge=50, le=100)
    temp: Optional[float] = Field(default=None, ge=30, le=45)
    assessment: Optional[str] = Field(default=None, max_length=500)
    # Symptom chips observed by the crew; merged into the incident's symptoms.
    symptoms: Optional[list[str]] = Field(default=None, max_length=10)

    @field_validator("symptoms")
    @classmethod
    def _syms(cls, v: Optional[list[str]]) -> Optional[list[str]]:
        if v is None:
            return v
        v = [s.strip() for s in v]
        if any(not s or len(s) > 100 for s in v):
            raise ValueError("items must be 1-100 chars")
        return v


class CapacityIn(_Strict):
    beds_available: Optional[int] = Field(default=None, ge=0, le=1000)
    resus_beds: Optional[int] = Field(default=None, ge=0, le=1000)
    status: Optional[Literal["OPEN", "LIMITED", "CLOSED"]] = None
    capabilities: Optional[
        list[Literal["oxygen", "monitoring", "ECG", "resuscitation", "cardiology", "angiography"]]
    ] = None


class ConsentIn(_Strict):
    type: Literal["location", "medical_profile", "data_sharing"]
    granted: bool


class MedicalProfileIn(_Strict):
    blood_type: Optional[Literal["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"]] = None
    allergies: Optional[str] = Field(default=None, max_length=500)
    chronic_conditions: Optional[str] = Field(default=None, max_length=500)
    emergency_contact: Optional[str] = Field(default=None, max_length=200)


class DispatchIn(_Strict):
    ambulance_id: int
    override_reason: Optional[str] = Field(default=None, max_length=300)
    quick: bool = False  # "Sürətli təsdiq" (one-click confirm of the recommendation)


class HospitalConfirmIn(_Strict):
    hospital_id: int
    override_reason: Optional[str] = Field(default=None, max_length=300)


class DeclineIn(_Strict):
    reason: str = Field(min_length=2, max_length=300)


class ChecklistIn(_Strict):
    item: Literal["bed_reserved", "cardiology_notified", "equipment_ready"]
    done: bool


class DemoTargetIn(_Strict):
    incident_id: Optional[int] = None
    hospital_id: Optional[int] = None
