from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import and_, desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.dependencies import get_current_user, require_roles
from app.models.foundation import Department, User
from app.models.hms import Appointment, Doctor, Patient, QueueEntry
from app.modules.hms.schemas import (
    AppointmentCreate,
    AppointmentResponse,
    DepartmentCreate,
    DepartmentResponse,
    DoctorResponse,
    QueueCreate,
    QueueResponse,
)

router = APIRouter(tags=["Hospital Operations"])


@router.get("/departments", response_model=list[DepartmentResponse])
async def list_departments(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[DepartmentResponse]:
    stmt = select(Department).where(Department.hospital_id == user.hospital_id).order_by(Department.name)
    rows = (await db.execute(stmt)).scalars().all()
    return [DepartmentResponse.model_validate(d) for d in rows]


@router.post("/departments", response_model=DepartmentResponse, status_code=status.HTTP_201_CREATED)
async def create_department(
    payload: DepartmentCreate,
    admin_user: User = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> DepartmentResponse:
    existing = (
        await db.execute(
            select(Department).where(
                Department.hospital_id == admin_user.hospital_id,
                Department.code == payload.code.upper(),
            )
        )
    ).scalar_one_or_none()
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "DEPARTMENT_EXISTS", "message": "Department code already exists."},
        )
    dept = Department(
        hospital_id=admin_user.hospital_id,
        name=payload.name.strip(),
        code=payload.code.upper().strip(),
    )
    db.add(dept)
    await db.commit()
    await db.refresh(dept)
    return DepartmentResponse.model_validate(dept)


@router.get("/doctors", response_model=list[DoctorResponse])
async def list_doctors(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[DoctorResponse]:
    stmt = (
        select(Doctor, User.full_name, Department.name)
        .join(User, Doctor.user_id == User.id)
        .join(Department, Doctor.department_id == Department.id)
        .where(Doctor.hospital_id == user.hospital_id)
        .order_by(User.full_name)
    )
    rows = (await db.execute(stmt)).all()
    return [
        DoctorResponse(
            id=doc.id,
            user_id=doc.user_id,
            full_name=full_name,
            department_id=doc.department_id,
            department_name=dept_name,
            registration_no=doc.registration_no,
            specialization=doc.specialization,
            qualifications=doc.qualifications,
            is_active=doc.is_active,
        )
        for doc, full_name, dept_name in rows
    ]


@router.get("/appointments", response_model=list[AppointmentResponse])
async def list_appointments(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    limit: int = Query(default=50, ge=1, le=200),
) -> list[AppointmentResponse]:
    roles = {r.name for r in user.roles}
    stmt = select(Appointment).where(Appointment.hospital_id == user.hospital_id)

    if roles == {"patient"}:
        patient = (await db.execute(select(Patient).where(Patient.user_id == user.id))).scalar_one_or_none()
        if patient is None:
            return []
        stmt = stmt.where(Appointment.patient_id == patient.id)
    elif roles == {"doctor"}:
        doctor = (await db.execute(select(Doctor).where(Doctor.user_id == user.id))).scalar_one_or_none()
        if doctor is not None:
            stmt = stmt.where(Appointment.doctor_id == doctor.id)

    stmt = stmt.order_by(desc(Appointment.scheduled_start)).limit(limit)
    rows = (await db.execute(stmt)).scalars().all()
    return [AppointmentResponse.model_validate(a) for a in rows]


@router.post(
    "/appointments",
    response_model=AppointmentResponse,
    status_code=status.HTTP_201_CREATED,
)
async def book_appointment(
    payload: AppointmentCreate,
    user: User = Depends(require_roles("admin", "receptionist", "doctor", "patient")),
    db: AsyncSession = Depends(get_db),
) -> AppointmentResponse:
    roles = {r.name for r in user.roles}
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
    if roles == {"patient"} and patient.user_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "FORBIDDEN", "message": "Patients can only book for themselves."},
        )

    doctor = (
        await db.execute(
            select(Doctor).where(
                Doctor.id == payload.doctor_id,
                Doctor.hospital_id == user.hospital_id,
                Doctor.is_active.is_(True),
            )
        )
    ).scalar_one_or_none()
    if doctor is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "DOCTOR_NOT_FOUND", "message": "Active doctor not found."},
        )

    start_at = payload.scheduled_start
    end_at = start_at + timedelta(minutes=payload.duration_minutes)

    overlap_stmt = select(Appointment.id).where(
        and_(
            Appointment.doctor_id == doctor.id,
            Appointment.status.notin_(["cancelled", "no_show"]),
            Appointment.scheduled_start < end_at,
            Appointment.scheduled_end > start_at,
        )
    )
    if (await db.execute(overlap_stmt)).scalar_one_or_none() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "APPOINTMENT_CONFLICT",
                "message": "Doctor already has an appointment overlapping this time slot.",
            },
        )

    appt = Appointment(
        hospital_id=user.hospital_id,
        patient_id=patient.id,
        doctor_id=doctor.id,
        scheduled_start=start_at,
        scheduled_end=end_at,
        status="scheduled",
        reason=payload.reason.strip(),
        created_by=user.id,
    )
    db.add(appt)
    await db.commit()
    await db.refresh(appt)
    return AppointmentResponse.model_validate(appt)


@router.post("/appointments/{appointment_id}/cancel", response_model=AppointmentResponse)
async def cancel_appointment(
    appointment_id: str,
    user: User = Depends(require_roles("admin", "receptionist", "doctor", "patient")),
    db: AsyncSession = Depends(get_db),
) -> AppointmentResponse:
    appt = (
        await db.execute(
            select(Appointment).where(
                Appointment.id == appointment_id,
                Appointment.hospital_id == user.hospital_id,
            )
        )
    ).scalar_one_or_none()
    if appt is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "APPOINTMENT_NOT_FOUND", "message": "Appointment not found."},
        )

    roles = {r.name for r in user.roles}
    if roles == {"patient"}:
        patient = (await db.execute(select(Patient).where(Patient.id == appt.patient_id))).scalar_one_or_none()
        if patient is None or patient.user_id != user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={"code": "FORBIDDEN", "message": "Cannot cancel another patient's booking."},
            )

    appt.status = "cancelled"
    await db.commit()
    await db.refresh(appt)
    return AppointmentResponse.model_validate(appt)


@router.get("/queue", response_model=list[QueueResponse])
async def list_queue(
    user: User = Depends(require_roles("admin", "receptionist", "doctor")),
    db: AsyncSession = Depends(get_db),
) -> list[QueueResponse]:
    today = datetime.now(UTC).date()
    stmt = (
        select(QueueEntry)
        .where(
            QueueEntry.hospital_id == user.hospital_id,
            QueueEntry.queue_date == today,
        )
        .order_by(QueueEntry.token_number)
    )
    rows = (await db.execute(stmt)).scalars().all()
    return [QueueResponse.model_validate(q) for q in rows]


@router.post("/queue", response_model=QueueResponse, status_code=status.HTTP_201_CREATED)
async def check_in_to_queue(
    payload: QueueCreate,
    user: User = Depends(require_roles("admin", "receptionist")),
    db: AsyncSession = Depends(get_db),
) -> QueueResponse:
    today = datetime.now(UTC).date()
    max_token = (
        await db.execute(
            select(func.max(QueueEntry.token_number)).where(
                QueueEntry.doctor_id == payload.doctor_id,
                QueueEntry.queue_date == today,
            )
        )
    ).scalar_one_or_none()
    next_token = (max_token or 0) + 1

    entry = QueueEntry(
        hospital_id=user.hospital_id,
        appointment_id=payload.appointment_id,
        patient_id=payload.patient_id,
        doctor_id=payload.doctor_id,
        queue_date=today,
        token_number=next_token,
        status="waiting",
    )
    db.add(entry)
    await db.commit()
    await db.refresh(entry)
    return QueueResponse.model_validate(entry)
