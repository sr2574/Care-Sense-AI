from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.dependencies import get_current_user, require_roles
from app.models.foundation import User
from app.models.hms import (
    ClinicalNote,
    Diagnosis,
    Doctor,
    Encounter,
    Patient,
    Prescription,
    PrescriptionItem,
)
from app.modules.hms.schemas import (
    ClinicalNoteCreate,
    DiagnosisCreate,
    EncounterCreate,
    PrescriptionCreate,
)

router = APIRouter(tags=["Clinical Encounters & Prescriptions"])


async def _get_doctor_for_user(db: AsyncSession, user: User) -> Doctor:
    doctor = (await db.execute(select(Doctor).where(Doctor.user_id == user.id))).scalar_one_or_none()
    if doctor is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "DOCTOR_PROFILE_REQUIRED", "message": "Doctor profile missing."},
        )
    return doctor


@router.post("/encounters", status_code=status.HTTP_201_CREATED)
async def create_encounter(
    payload: EncounterCreate,
    user: User = Depends(require_roles("doctor")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, object]:
    doctor = await _get_doctor_for_user(db, user)
    patient = (
        await db.execute(
            select(Patient).where(
                Patient.id == payload.patient_id,
                Patient.hospital_id == user.hospital_id,
            )
        )
    ).scalar_one_or_none()
    if patient is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "PATIENT_NOT_FOUND", "message": "Patient not found."},
        )

    enc = Encounter(
        hospital_id=user.hospital_id,
        patient_id=patient.id,
        doctor_id=doctor.id,
        appointment_id=payload.appointment_id,
        chief_complaint=payload.chief_complaint.strip(),
    )
    db.add(enc)
    await db.commit()
    await db.refresh(enc)
    return {
        "id": enc.id,
        "patient_id": enc.patient_id,
        "doctor_id": enc.doctor_id,
        "chief_complaint": enc.chief_complaint,
        "status": enc.status,
        "started_at": enc.started_at.isoformat(),
    }


@router.post("/encounters/{encounter_id}/notes", status_code=status.HTTP_201_CREATED)
async def add_clinical_note(
    encounter_id: str,
    payload: ClinicalNoteCreate,
    user: User = Depends(require_roles("doctor")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, object]:
    doctor = await _get_doctor_for_user(db, user)
    enc = (
        await db.execute(
            select(Encounter).where(
                Encounter.id == encounter_id,
                Encounter.hospital_id == user.hospital_id,
            )
        )
    ).scalar_one_or_none()
    if enc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "ENCOUNTER_NOT_FOUND", "message": "Encounter not found."},
        )

    max_ver = (
        await db.execute(select(func.max(ClinicalNote.version)).where(ClinicalNote.encounter_id == enc.id))
    ).scalar_one_or_none()
    note = ClinicalNote(
        encounter_id=enc.id,
        author_doctor_id=doctor.id,
        subjective=payload.subjective.strip(),
        objective=payload.objective.strip(),
        assessment=payload.assessment.strip(),
        plan=payload.plan.strip(),
        version=(max_ver or 0) + 1,
    )
    db.add(note)
    await db.commit()
    await db.refresh(note)
    return {
        "id": note.id,
        "encounter_id": note.encounter_id,
        "version": note.version,
        "created_at": note.created_at.isoformat(),
    }


@router.post("/encounters/{encounter_id}/diagnoses", status_code=status.HTTP_201_CREATED)
async def add_diagnosis(
    encounter_id: str,
    payload: DiagnosisCreate,
    user: User = Depends(require_roles("doctor")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, object]:
    enc = (
        await db.execute(
            select(Encounter).where(
                Encounter.id == encounter_id,
                Encounter.hospital_id == user.hospital_id,
            )
        )
    ).scalar_one_or_none()
    if enc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "ENCOUNTER_NOT_FOUND", "message": "Encounter not found."},
        )

    diag = Diagnosis(
        encounter_id=enc.id,
        patient_id=enc.patient_id,
        icd10_code=payload.icd10_code.upper().strip(),
        description=payload.description.strip(),
        is_primary=payload.is_primary,
        recorded_by=user.id,
    )
    db.add(diag)
    await db.commit()
    await db.refresh(diag)
    return {
        "id": diag.id,
        "icd10_code": diag.icd10_code,
        "description": diag.description,
        "is_primary": diag.is_primary,
    }


@router.post("/prescriptions", status_code=status.HTTP_201_CREATED)
async def create_prescription(
    payload: PrescriptionCreate,
    user: User = Depends(require_roles("doctor")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, object]:
    doctor = await _get_doctor_for_user(db, user)
    enc = (
        await db.execute(
            select(Encounter).where(
                Encounter.id == payload.encounter_id,
                Encounter.hospital_id == user.hospital_id,
            )
        )
    ).scalar_one_or_none()
    if enc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "ENCOUNTER_NOT_FOUND", "message": "Encounter not found."},
        )

    rx = Prescription(
        encounter_id=enc.id,
        patient_id=enc.patient_id,
        doctor_id=doctor.id,
        status="approved",
        notes=payload.notes,
        items=[
            PrescriptionItem(
                medication_name=item.medication_name.strip(),
                dosage=item.dosage.strip(),
                frequency=item.frequency.strip(),
                duration_days=item.duration_days,
                instructions=item.instructions,
            )
            for item in payload.items
        ],
    )
    db.add(rx)
    await db.commit()
    await db.refresh(rx)
    return {
        "id": rx.id,
        "encounter_id": rx.encounter_id,
        "patient_id": rx.patient_id,
        "status": rx.status,
        "issued_at": rx.issued_at.isoformat(),
        "items": [
            {
                "id": it.id,
                "medication_name": it.medication_name,
                "dosage": it.dosage,
                "frequency": it.frequency,
                "duration_days": it.duration_days,
                "instructions": it.instructions,
            }
            for it in rx.items
        ],
    }


@router.get("/prescriptions/patient/{patient_id}")
async def list_patient_prescriptions(
    patient_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, object]]:
    roles = {r.name for r in user.roles}
    if not (roles & {"doctor", "patient"}):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "FORBIDDEN", "message": "Prescription access denied."},
        )

    patient = (
        await db.execute(
            select(Patient).where(
                Patient.id == patient_id,
                Patient.hospital_id == user.hospital_id,
            )
        )
    ).scalar_one_or_none()
    if patient is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "PATIENT_NOT_FOUND", "message": "Patient not found."},
        )
    if "doctor" not in roles and patient.user_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "FORBIDDEN", "message": "Cannot view another patient's prescriptions."},
        )

    rows = (
        (
            await db.execute(
                select(Prescription).where(Prescription.patient_id == patient.id).order_by(desc(Prescription.issued_at))
            )
        )
        .scalars()
        .all()
    )
    return [
        {
            "id": rx.id,
            "status": rx.status,
            "notes": rx.notes,
            "issued_at": rx.issued_at.isoformat(),
            "items": [
                {
                    "id": it.id,
                    "medication_name": it.medication_name,
                    "dosage": it.dosage,
                    "frequency": it.frequency,
                    "duration_days": it.duration_days,
                    "instructions": it.instructions,
                }
                for it in rx.items
            ],
        }
        for rx in rows
    ]
