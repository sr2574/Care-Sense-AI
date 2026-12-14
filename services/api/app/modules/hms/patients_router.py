import secrets
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import desc, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.dependencies import get_current_user, require_roles, write_audit_log
from app.core.logging import trace_id_ctx
from app.models.foundation import AccessLog, User
from app.models.hms import (
    Admission,
    Allergy,
    ClinicalNote,
    Diagnosis,
    Encounter,
    Patient,
    Prescription,
)
from app.modules.hms.schemas import (
    AllergyCreate,
    AllergyResponse,
    PatientCreate,
    PatientSummary,
)

router = APIRouter(prefix="/patients", tags=["Patients & EMR"])


async def _generate_mrn(db: AsyncSession) -> str:
    year = datetime.now(UTC).year
    for _ in range(10):
        suffix = secrets.randbelow(90000) + 10000
        candidate = f"MRN-{year}-{suffix}"
        exists = (await db.execute(select(Patient.id).where(Patient.mrn == candidate))).scalar_one_or_none()
        if exists is None:
            return candidate
    raise HTTPException(status_code=500, detail={"code": "MRN_FAILED", "message": "MRN conflict."})


@router.get("", response_model=list[PatientSummary])
async def list_patients(
    user: User = Depends(require_roles("admin", "doctor", "receptionist")),
    db: AsyncSession = Depends(get_db),
    q: str | None = Query(default=None, max_length=100),
    limit: int = Query(default=50, ge=1, le=200),
) -> list[PatientSummary]:
    stmt = select(Patient).where(Patient.hospital_id == user.hospital_id)
    if q:
        pattern = f"%{q.strip()}%"
        stmt = stmt.where(or_(Patient.full_name.ilike(pattern), Patient.mrn.ilike(pattern)))
    stmt = stmt.order_by(desc(Patient.created_at)).limit(limit)
    rows = (await db.execute(stmt)).scalars().all()
    return [PatientSummary.model_validate(r) for r in rows]


@router.get("/me", response_model=PatientSummary)
async def get_my_patient_profile(
    user: User = Depends(require_roles("patient")),
    db: AsyncSession = Depends(get_db),
) -> PatientSummary:
    patient = (await db.execute(select(Patient).where(Patient.user_id == user.id))).scalar_one_or_none()
    if patient is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "PATIENT_NOT_LINKED", "message": "No patient record linked."},
        )
    return PatientSummary.model_validate(patient)


@router.post("", response_model=PatientSummary, status_code=status.HTTP_201_CREATED)
async def register_patient_record(
    payload: PatientCreate,
    request: Request,
    user: User = Depends(require_roles("admin", "doctor", "receptionist")),
    db: AsyncSession = Depends(get_db),
) -> PatientSummary:
    mrn = await _generate_mrn(db)
    patient = Patient(
        hospital_id=user.hospital_id,
        user_id=payload.user_id,
        mrn=mrn,
        full_name=payload.full_name.strip(),
        date_of_birth=payload.date_of_birth,
        sex=payload.sex,
        blood_group=payload.blood_group,
        phone=payload.phone.strip(),
        emergency_contact_name=payload.emergency_contact_name,
        emergency_contact_phone=payload.emergency_contact_phone,
        address=payload.address,
    )
    db.add(patient)
    await db.flush()

    await write_audit_log(
        db,
        hospital_id=user.hospital_id,
        actor_user_id=user.id,
        actor_role=user.roles[0].name if user.roles else "staff",
        action="patients.created",
        resource_type="patient",
        resource_id=patient.id,
        ip_address=request.client.host if request.client else "unknown",
        details={"mrn": mrn},
    )
    await db.commit()
    await db.refresh(patient)
    return PatientSummary.model_validate(patient)


@router.post(
    "/{patient_id}/allergies",
    response_model=AllergyResponse,
    status_code=status.HTTP_201_CREATED,
)
async def add_patient_allergy(
    patient_id: str,
    payload: AllergyCreate,
    user: User = Depends(require_roles("doctor")),
    db: AsyncSession = Depends(get_db),
) -> AllergyResponse:
    patient = (
        await db.execute(select(Patient).where(Patient.id == patient_id, Patient.hospital_id == user.hospital_id))
    ).scalar_one_or_none()
    if patient is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "PATIENT_NOT_FOUND", "message": "Patient not found."},
        )

    allergy = Allergy(
        patient_id=patient.id,
        allergen=payload.allergen.strip(),
        severity=payload.severity,
        reaction=payload.reaction.strip(),
        recorded_by=user.id,
    )
    db.add(allergy)
    await db.commit()
    await db.refresh(allergy)
    return AllergyResponse.model_validate(allergy)


@router.get("/{patient_id}/emr")
async def get_patient_emr(
    patient_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, object]:
    roles = {r.name for r in user.roles}
    if not (roles & {"doctor", "patient"}):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "FORBIDDEN", "message": "Clinical EMR access denied for this role."},
        )

    patient = (
        await db.execute(select(Patient).where(Patient.id == patient_id, Patient.hospital_id == user.hospital_id))
    ).scalar_one_or_none()
    if patient is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "PATIENT_NOT_FOUND", "message": "Patient not found."},
        )

    if "doctor" not in roles and patient.user_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "FORBIDDEN", "message": "Cannot access another patient's EMR."},
        )

    allergies = (await db.execute(select(Allergy).where(Allergy.patient_id == patient.id))).scalars().all()
    encounters = (
        (
            await db.execute(
                select(Encounter).where(Encounter.patient_id == patient.id).order_by(desc(Encounter.started_at))
            )
        )
        .scalars()
        .all()
    )
    diagnoses = (
        (
            await db.execute(
                select(Diagnosis).where(Diagnosis.patient_id == patient.id).order_by(desc(Diagnosis.created_at))
            )
        )
        .scalars()
        .all()
    )
    prescriptions = (
        (
            await db.execute(
                select(Prescription).where(Prescription.patient_id == patient.id).order_by(desc(Prescription.issued_at))
            )
        )
        .scalars()
        .all()
    )
    admissions = (
        (
            await db.execute(
                select(Admission).where(Admission.patient_id == patient.id).order_by(desc(Admission.admitted_at))
            )
        )
        .scalars()
        .all()
    )

    notes_by_encounter: dict[str, list[dict[str, object]]] = {}
    if "doctor" in roles and encounters:
        enc_ids = [e.id for e in encounters]
        notes = (
            (
                await db.execute(
                    select(ClinicalNote)
                    .where(ClinicalNote.encounter_id.in_(enc_ids))
                    .order_by(desc(ClinicalNote.version))
                )
            )
            .scalars()
            .all()
        )
        for n in notes:
            notes_by_encounter.setdefault(n.encounter_id, []).append(
                {
                    "id": n.id,
                    "version": n.version,
                    "subjective": n.subjective,
                    "objective": n.objective,
                    "assessment": n.assessment,
                    "plan": n.plan,
                    "created_at": n.created_at.isoformat(),
                }
            )

    db.add(
        AccessLog(
            trace_id=trace_id_ctx.get(),
            actor_user_id=user.id,
            patient_id=patient.id,
            resource_type="patient_emr",
            resource_id=patient.id,
            purpose="clinical_review" if "doctor" in roles else "patient_self_view",
        )
    )
    await db.commit()

    return {
        "patient": PatientSummary.model_validate(patient).model_dump(mode="json"),
        "allergies": [AllergyResponse.model_validate(a).model_dump(mode="json") for a in allergies],
        "encounters": [
            {
                "id": e.id,
                "chief_complaint": e.chief_complaint,
                "status": e.status,
                "started_at": e.started_at.isoformat(),
                "notes": notes_by_encounter.get(e.id, []),
            }
            for e in encounters
        ],
        "diagnoses": [
            {
                "id": d.id,
                "icd10_code": d.icd10_code,
                "description": d.description,
                "is_primary": d.is_primary,
                "created_at": d.created_at.isoformat(),
            }
            for d in diagnoses
        ],
        "prescriptions": [
            {
                "id": p.id,
                "status": p.status,
                "notes": p.notes,
                "issued_at": p.issued_at.isoformat(),
                "items": [
                    {
                        "id": it.id,
                        "medication_name": it.medication_name,
                        "dosage": it.dosage,
                        "frequency": it.frequency,
                        "duration_days": it.duration_days,
                        "instructions": it.instructions,
                    }
                    for it in p.items
                ],
            }
            for p in prescriptions
        ],
        "admissions": [
            {
                "id": a.id,
                "status": a.status,
                "admitted_at": a.admitted_at.isoformat(),
                "discharged_at": a.discharged_at.isoformat() if a.discharged_at else None,
                "admission_reason": a.admission_reason,
                "discharge_summary": a.discharge_summary,
            }
            for a in admissions
        ],
    }
