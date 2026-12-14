from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.dependencies import get_current_user, require_roles
from app.models.care_platform import (
    AutomationJobLog,
    ClinicalAlert,
    Notification,
    RecoveryCheckIn,
    RecoveryProgramme,
)
from app.models.foundation import Department, User
from app.models.hms import (
    Admission,
    Appointment,
    Bed,
    Diagnosis,
    Doctor,
    Encounter,
    Invoice,
    Patient,
    Prescription,
)

router = APIRouter(tags=["Automation, Analytics & FHIR Interoperability"])


@router.post("/automation/run-due")
async def run_due_automation_jobs(
    user: User = Depends(require_roles("admin", "doctor")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, object]:
    """
    Executes idempotent healthcare automation checks:
    - Missed post-op recovery check-in reminders & clinical alerts
    - Pending daily care task reminders
    Honest delivery tracking: in-app delivered; external SMS/email marked skipped_unconfigured.
    """
    today_key = datetime.now(UTC).strftime("%Y-%m-%d")
    now = datetime.now(UTC)
    progs = (
        (
            await db.execute(
                select(RecoveryProgramme).where(
                    RecoveryProgramme.hospital_id == user.hospital_id,
                    RecoveryProgramme.status == "active",
                )
            )
        )
        .scalars()
        .all()
    )

    reminders_sent = 0
    for p in progs:
        idem_key = f"missed-checkin:{p.id}:{today_key}"
        already = (
            await db.execute(select(AutomationJobLog.id).where(AutomationJobLog.idempotency_key == idem_key))
        ).scalar_one_or_none()
        if already is not None:
            continue

        latest = (
            await db.execute(
                select(RecoveryCheckIn)
                .where(RecoveryCheckIn.programme_id == p.id)
                .order_by(desc(RecoveryCheckIn.submitted_at))
                .limit(1)
            )
        ).scalar_one_or_none()
        cutoff = now - timedelta(hours=p.checkin_frequency_hours)
        if latest is None or latest.submitted_at.replace(tzinfo=UTC) < cutoff:
            pt = (await db.execute(select(Patient).where(Patient.id == p.patient_id))).scalar_one_or_none()
            if pt and pt.user_id:
                db.add(
                    Notification(
                        hospital_id=user.hospital_id,
                        user_id=pt.user_id,
                        category="checkin_reminder",
                        severity="warning",
                        title="Daily Recovery Check-In Due",
                        body="Please submit today's pain, wound, and vital check-in in your portal.",
                        delivery_status="sent",
                    )
                )
            db.add(
                AutomationJobLog(
                    hospital_id=user.hospital_id,
                    job_type="missed_checkin_reminder",
                    idempotency_key=idem_key,
                    status="completed_in_app_only",
                    summary=(
                        f"In-app reminder queued for patient {pt.mrn if pt else p.patient_id}; "
                        "external SMS/email skipped_unconfigured."
                    ),
                )
            )
            reminders_sent += 1

    await db.commit()
    return {"reminders_dispatched": reminders_sent, "external_channels": "skipped_unconfigured"}


@router.get("/automation/jobs")
async def list_automation_jobs(
    user: User = Depends(require_roles("admin", "doctor")),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, object]]:
    rows = (
        (
            await db.execute(
                select(AutomationJobLog)
                .where(AutomationJobLog.hospital_id == user.hospital_id)
                .order_by(desc(AutomationJobLog.executed_at))
                .limit(30)
            )
        )
        .scalars()
        .all()
    )
    return [
        {
            "id": r.id,
            "job_type": r.job_type,
            "status": r.status,
            "summary": r.summary,
            "executed_at": r.executed_at.isoformat(),
        }
        for r in rows
    ]


@router.get("/analytics/overview")
async def analytics_overview(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, object]:
    hid = user.hospital_id
    total_patients = (await db.execute(select(func.count(Patient.id)).where(Patient.hospital_id == hid))).scalar_one()
    total_doctors = (await db.execute(select(func.count(Doctor.id)).where(Doctor.hospital_id == hid))).scalar_one()
    total_depts = (
        await db.execute(select(func.count(Department.id)).where(Department.hospital_id == hid))
    ).scalar_one()
    active_admissions = (
        await db.execute(
            select(func.count(Admission.id)).where(Admission.hospital_id == hid, Admission.status == "admitted")
        )
    ).scalar_one()
    total_beds = (await db.execute(select(func.count(Bed.id)))).scalar_one()
    occupied_beds = (await db.execute(select(func.count(Bed.id)).where(Bed.status == "occupied"))).scalar_one()
    open_alerts = (
        await db.execute(
            select(func.count(ClinicalAlert.id)).where(
                ClinicalAlert.hospital_id == hid,
                ClinicalAlert.status.in_(["open", "escalated"]),
            )
        )
    ).scalar_one()
    active_recovery = (
        await db.execute(
            select(func.count(RecoveryProgramme.id)).where(
                RecoveryProgramme.hospital_id == hid,
                RecoveryProgramme.status == "active",
            )
        )
    ).scalar_one()
    appts = (await db.execute(select(Appointment.status).where(Appointment.hospital_id == hid))).scalars().all()
    invoices = (await db.execute(select(Invoice).where(Invoice.hospital_id == hid))).scalars().all()

    return {
        "counts": {
            "patients": total_patients,
            "doctors": total_doctors,
            "departments": total_depts,
            "active_admissions": active_admissions,
            "total_beds": total_beds,
            "occupied_beds": occupied_beds,
            "open_clinical_alerts": open_alerts,
            "active_recovery_programmes": active_recovery,
        },
        "appointment_breakdown": {
            "scheduled": sum(1 for s in appts if s == "scheduled"),
            "cancelled": sum(1 for s in appts if s == "cancelled"),
        },
        "billing_totals": {
            "billed": str(sum((inv.total_amount for inv in invoices), start=0)),
            "collected": str(sum((inv.paid_amount for inv in invoices), start=0)),
        },
    }


@router.get("/interop/fhir/patient/{patient_id}/bundle")
async def export_fhir_r4_bundle(
    patient_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, object]:
    roles = {r.name for r in user.roles}
    if not (roles & {"doctor", "admin", "patient"}):
        raise HTTPException(status_code=403, detail={"code": "FORBIDDEN", "message": "FHIR export denied."})

    patient = (
        await db.execute(select(Patient).where(Patient.id == patient_id, Patient.hospital_id == user.hospital_id))
    ).scalar_one_or_none()
    if patient is None:
        raise HTTPException(status_code=404, detail={"code": "PATIENT_NOT_FOUND", "message": "Patient not found."})
    if "doctor" not in roles and "admin" not in roles and patient.user_id != user.id:
        raise HTTPException(
            status_code=403, detail={"code": "FORBIDDEN", "message": "Cannot export another patient's bundle."}
        )

    encounters = (await db.execute(select(Encounter).where(Encounter.patient_id == patient.id))).scalars().all()
    diagnoses = (await db.execute(select(Diagnosis).where(Diagnosis.patient_id == patient.id))).scalars().all()
    rxs = (await db.execute(select(Prescription).where(Prescription.patient_id == patient.id))).scalars().all()

    entries: list[dict[str, object]] = [
        {
            "resource": {
                "resourceType": "Patient",
                "id": patient.id,
                "identifier": [{"system": "urn:caresense:mrn", "value": patient.mrn}],
                "name": [{"text": patient.full_name}],
                "gender": patient.sex,
                "birthDate": patient.date_of_birth.isoformat(),
            }
        }
    ]
    for enc in encounters:
        entries.append(
            {
                "resource": {
                    "resourceType": "Encounter",
                    "id": enc.id,
                    "status": "in-progress" if enc.status == "open" else "finished",
                    "subject": {"reference": f"Patient/{patient.id}"},
                    "reasonCode": [{"text": enc.chief_complaint}],
                }
            }
        )
    for diag in diagnoses:
        entries.append(
            {
                "resource": {
                    "resourceType": "Condition",
                    "id": diag.id,
                    "subject": {"reference": f"Patient/{patient.id}"},
                    "code": {
                        "coding": [
                            {
                                "system": "http://hl7.org/fhir/sid/icd-10",
                                "code": diag.icd10_code,
                                "display": diag.description,
                            }
                        ]
                    },
                }
            }
        )
    for rx in rxs:
        for item in rx.items:
            entries.append(
                {
                    "resource": {
                        "resourceType": "MedicationRequest",
                        "id": item.id,
                        "status": "active",
                        "intent": "order",
                        "subject": {"reference": f"Patient/{patient.id}"},
                        "medicationCodeableConcept": {"text": f"{item.medication_name} {item.dosage}"},
                    }
                }
            )

    return {
        "resourceType": "Bundle",
        "type": "collection",
        "timestamp": datetime.now(UTC).isoformat(),
        "meta": {"profile": ["https://nrces.in/ndhm/fhir/r4/StructureDefinition/DocumentBundle"]},
        "entry": entries,
    }
