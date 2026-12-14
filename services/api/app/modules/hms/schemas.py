from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class StrictInput(BaseModel):
    model_config = ConfigDict(extra="forbid")


class PatientCreate(StrictInput):
    full_name: str = Field(min_length=2, max_length=200)
    date_of_birth: date
    sex: Literal["male", "female", "other"]
    blood_group: str | None = Field(default=None, max_length=10)
    phone: str = Field(min_length=6, max_length=32)
    emergency_contact_name: str | None = Field(default=None, max_length=200)
    emergency_contact_phone: str | None = Field(default=None, max_length=32)
    address: str | None = Field(default=None, max_length=500)
    user_id: str | None = None


class PatientSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    mrn: str
    full_name: str
    date_of_birth: date
    sex: str
    blood_group: str | None
    phone: str
    status: str
    created_at: datetime


class AllergyCreate(StrictInput):
    allergen: str = Field(min_length=2, max_length=120)
    severity: Literal["mild", "moderate", "severe"]
    reaction: str = Field(min_length=2, max_length=255)


class AllergyResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    allergen: str
    severity: str
    reaction: str
    created_at: datetime


class DepartmentCreate(StrictInput):
    name: str = Field(min_length=2, max_length=150)
    code: str = Field(min_length=2, max_length=40)


class DepartmentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    code: str
    is_active: bool


class DoctorResponse(BaseModel):
    id: str
    user_id: str
    full_name: str
    department_id: str
    department_name: str
    registration_no: str
    specialization: str
    qualifications: str
    is_active: bool


class AppointmentCreate(StrictInput):
    patient_id: str
    doctor_id: str
    scheduled_start: datetime
    duration_minutes: int = Field(default=20, ge=10, le=120)
    reason: str = Field(min_length=2, max_length=255)


class AppointmentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    patient_id: str
    doctor_id: str
    scheduled_start: datetime
    scheduled_end: datetime
    status: str
    reason: str


class QueueCreate(StrictInput):
    patient_id: str
    doctor_id: str
    appointment_id: str | None = None


class QueueResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    patient_id: str
    doctor_id: str
    queue_date: date
    token_number: int
    status: str


class AdmissionCreate(StrictInput):
    patient_id: str
    admitting_doctor_id: str
    bed_id: str
    admission_reason: str = Field(min_length=2, max_length=255)


class DischargeRequest(StrictInput):
    discharge_summary: str = Field(min_length=5, max_length=4000)


class AdmissionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    patient_id: str
    admitting_doctor_id: str
    status: str
    admitted_at: datetime
    discharged_at: datetime | None
    admission_reason: str
    discharge_summary: str | None


class EncounterCreate(StrictInput):
    patient_id: str
    appointment_id: str | None = None
    chief_complaint: str = Field(min_length=2, max_length=255)


class ClinicalNoteCreate(StrictInput):
    subjective: str = Field(min_length=2, max_length=4000)
    objective: str = Field(min_length=2, max_length=4000)
    assessment: str = Field(min_length=2, max_length=4000)
    plan: str = Field(min_length=2, max_length=4000)


class DiagnosisCreate(StrictInput):
    icd10_code: str = Field(min_length=2, max_length=20)
    description: str = Field(min_length=2, max_length=255)
    is_primary: bool = True


class PrescriptionItemCreate(StrictInput):
    medication_name: str = Field(min_length=2, max_length=150)
    dosage: str = Field(min_length=1, max_length=80)
    frequency: str = Field(min_length=1, max_length=80)
    duration_days: int = Field(ge=1, le=365)
    instructions: str | None = Field(default=None, max_length=255)


class PrescriptionCreate(StrictInput):
    encounter_id: str
    notes: str | None = Field(default=None, max_length=1000)
    items: list[PrescriptionItemCreate] = Field(min_length=1)


class InvoiceItemCreate(StrictInput):
    service_type: str = Field(min_length=2, max_length=64)
    description: str = Field(min_length=2, max_length=255)
    quantity: int = Field(default=1, ge=1, le=100)
    unit_price: Decimal = Field(gt=0, max_digits=12, decimal_places=2)


class InvoiceCreate(StrictInput):
    patient_id: str
    tax_rate_percent: Decimal = Field(default=Decimal("0.00"), ge=0, le=28)
    items: list[InvoiceItemCreate] = Field(min_length=1)


class PaymentCreate(StrictInput):
    amount: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    payment_method: Literal["cash", "upi", "card_pos", "bank_transfer"]
    reference_no: str | None = Field(default=None, max_length=80)
