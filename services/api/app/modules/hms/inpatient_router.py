from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import desc, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.dependencies import require_roles
from app.models.foundation import User
from app.models.hms import Admission, Bed, BedAssignment, Patient, Ward
from app.modules.hms.schemas import AdmissionCreate, AdmissionResponse, DischargeRequest

router = APIRouter(tags=["Inpatient & Bed Management"])


@router.get("/beds/wards")
async def list_wards_and_beds(
    user: User = Depends(require_roles("admin", "doctor", "receptionist")),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, object]]:
    wards = (
        (await db.execute(select(Ward).where(Ward.hospital_id == user.hospital_id).order_by(Ward.name))).scalars().all()
    )
    beds_stmt = select(Bed).join(Ward).where(Ward.hospital_id == user.hospital_id).order_by(Bed.bed_code)
    beds = (await db.execute(beds_stmt)).scalars().all()

    beds_by_ward: dict[str, list[dict[str, str]]] = {}
    for b in beds:
        beds_by_ward.setdefault(b.ward_id, []).append({"id": b.id, "bed_code": b.bed_code, "status": b.status})

    return [
        {
            "id": w.id,
            "name": w.name,
            "code": w.code,
            "ward_type": w.ward_type,
            "beds": beds_by_ward.get(w.id, []),
        }
        for w in wards
    ]


@router.get("/admissions", response_model=list[AdmissionResponse])
async def list_admissions(
    user: User = Depends(require_roles("admin", "doctor", "receptionist")),
    db: AsyncSession = Depends(get_db),
) -> list[AdmissionResponse]:
    rows = (
        (
            await db.execute(
                select(Admission).where(Admission.hospital_id == user.hospital_id).order_by(desc(Admission.admitted_at))
            )
        )
        .scalars()
        .all()
    )
    return [AdmissionResponse.model_validate(a) for a in rows]


@router.post("/admissions", response_model=AdmissionResponse, status_code=status.HTTP_201_CREATED)
async def admit_patient_with_bed(
    payload: AdmissionCreate,
    user: User = Depends(require_roles("admin", "doctor", "receptionist")),
    db: AsyncSession = Depends(get_db),
) -> AdmissionResponse:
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

    bed = (
        await db.execute(select(Bed).join(Ward).where(Bed.id == payload.bed_id, Ward.hospital_id == user.hospital_id))
    ).scalar_one_or_none()
    if bed is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "BED_NOT_FOUND", "message": "Bed not found."},
        )
    if bed.status != "available":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "BED_OCCUPIED", "message": "Selected bed is not available."},
        )

    admission = Admission(
        hospital_id=user.hospital_id,
        patient_id=patient.id,
        admitting_doctor_id=payload.admitting_doctor_id,
        admission_reason=payload.admission_reason.strip(),
        status="admitted",
    )
    db.add(admission)
    await db.flush()

    bed.status = "occupied"
    db.add(
        BedAssignment(
            admission_id=admission.id,
            bed_id=bed.id,
            assigned_by=user.id,
        )
    )
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "BED_OCCUPIED", "message": "Bed concurrently allocated."},
        ) from exc

    await db.refresh(admission)
    return AdmissionResponse.model_validate(admission)


@router.post("/admissions/{admission_id}/discharge", response_model=AdmissionResponse)
async def discharge_patient(
    admission_id: str,
    payload: DischargeRequest,
    user: User = Depends(require_roles("doctor")),
    db: AsyncSession = Depends(get_db),
) -> AdmissionResponse:
    admission = (
        await db.execute(
            select(Admission).where(
                Admission.id == admission_id,
                Admission.hospital_id == user.hospital_id,
            )
        )
    ).scalar_one_or_none()
    if admission is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "ADMISSION_NOT_FOUND", "message": "Admission not found."},
        )
    if admission.status == "discharged":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "ALREADY_DISCHARGED", "message": "Patient already discharged."},
        )

    now = datetime.now(UTC)
    admission.status = "discharged"
    admission.discharged_at = now
    admission.discharge_summary = payload.discharge_summary.strip()

    active_assignments = (
        (
            await db.execute(
                select(BedAssignment).where(
                    BedAssignment.admission_id == admission.id,
                    BedAssignment.released_at.is_(None),
                )
            )
        )
        .scalars()
        .all()
    )
    for assignment in active_assignments:
        assignment.released_at = now
        bed_stmt = select(Bed).where(Bed.id == assignment.bed_id)
        bed = (await db.execute(bed_stmt)).scalar_one_or_none()
        if bed is not None:
            bed.status = "available"

    await db.commit()
    await db.refresh(admission)
    return AdmissionResponse.model_validate(admission)
