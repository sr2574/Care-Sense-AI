import operator as op_lib
from datetime import UTC, date, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.dependencies import get_current_user, require_roles
from app.models.care_platform import (
    AlertAction,
    CarePlan,
    CarePlanVersion,
    CareTask,
    ClinicalAlert,
    ClinicalRule,
    Notification,
    RecoveryCheckIn,
    RecoveryProgramme,
    Surgery,
    VitalMeasurement,
)
from app.models.foundation import User
from app.models.hms import Doctor, Patient

router = APIRouter(tags=["Recovery Monitoring, Rules Engine & Care Plans"])

COMPARATORS = {
    ">": op_lib.gt,
    ">=": op_lib.ge,
    "<": op_lib.lt,
    "<=": op_lib.le,
    "==": op_lib.eq,
}


class StrictSchema(BaseModel):
    model_config = ConfigDict(extra="forbid")


class SurgeryCreate(StrictSchema):
    patient_id: str
    procedure_name: str = Field(min_length=2, max_length=200)
    snomed_code: str | None = None
    performed_at: datetime
    post_op_notes: str | None = None


class ProgrammeCreate(StrictSchema):
    patient_id: str
    surgery_id: str | None = None
    protocol_name: str = Field(min_length=2, max_length=160)
    start_date: date
    expected_end_date: date
    checkin_frequency_hours: int = Field(default=24, ge=4, le=168)
    monitoring_instructions: str = Field(min_length=5, max_length=2000)


class CheckInCreate(StrictSchema):
    programme_id: str
    pain_score: int = Field(ge=0, le=10)
    fatigue_score: int = Field(ge=0, le=10)
    sleep_quality: str = Field(default="fair", max_length=32)
    appetite_status: str = Field(default="normal", max_length=32)
    mobility_status: str = Field(default="assisted", max_length=32)
    wound_status: str = Field(default="clean_dry", max_length=40)
    medication_taken: bool = True
    symptoms: list[str] = Field(default_factory=list)
    notes: str | None = None
    temperature_c: float | None = Field(default=None, ge=33.0, le=43.0)
    bp_systolic: float | None = Field(default=None, ge=50.0, le=260.0)
    bp_diastolic: float | None = Field(default=None, ge=30.0, le=160.0)
    heart_rate_bpm: float | None = Field(default=None, ge=25.0, le=220.0)
    spo2_percent: float | None = Field(default=None, ge=50.0, le=100.0)
    measured_at: datetime | None = None
    source_type: str = Field(default="patient_manual", pattern="^(patient_manual|device_import)$")


class ClinicalRuleCreate(StrictSchema):
    name: str = Field(min_length=3, max_length=160)
    metric_key: str = Field(
        pattern="^(pain_score|temperature_c|spo2_percent|heart_rate_bpm|bp_systolic|medication_missed)$"
    )
    operator: str = Field(pattern="^(>|>=|<|<=|==)$")
    threshold_value: float
    severity: str = Field(pattern="^(low|medium|high|critical)$")


class AlertActionCreate(StrictSchema):
    notes: str = Field(min_length=2, max_length=1000)


class CareTaskInput(StrictSchema):
    task_type: str = Field(pattern="^(medication|wound|diet|activity|exercise|rest|followup)$")
    title_en: str = Field(min_length=2, max_length=160)
    title_hi: str | None = None
    title_bn: str | None = None
    instructions_en: str = Field(min_length=2, max_length=500)
    instructions_hi: str | None = None
    instructions_bn: str | None = None
    schedule_label: str = Field(min_length=2, max_length=80)


class CarePlanCreate(StrictSchema):
    patient_id: str
    programme_id: str | None = None
    title: str = Field(min_length=2, max_length=160)
    wound_care: str = Field(min_length=2, max_length=1000)
    diet_instructions: str = Field(min_length=2, max_length=1000)
    activity_restrictions: str = Field(min_length=2, max_length=1000)
    exercise_plan: str = Field(min_length=2, max_length=1000)
    rest_guidance: str = Field(min_length=2, max_length=1000)
    tasks: list[CareTaskInput] = Field(default_factory=list)


async def evaluate_rules_for_checkin(
    db: AsyncSession,
    *,
    programme: RecoveryProgramme,
    metrics: dict[str, float | None],
) -> list[ClinicalAlert]:
    rules = (
        (
            await db.execute(
                select(ClinicalRule).where(
                    ClinicalRule.hospital_id == programme.hospital_id,
                    ClinicalRule.is_active.is_(True),
                )
            )
        )
        .scalars()
        .all()
    )

    doc = (await db.execute(select(Doctor).where(Doctor.id == programme.assigned_doctor_id))).scalar_one_or_none()
    patient = (await db.execute(select(Patient).where(Patient.id == programme.patient_id))).scalar_one_or_none()

    created_alerts: list[ClinicalAlert] = []
    for rule in rules:
        value = metrics.get(rule.metric_key)
        if value is None:
            continue
        cmp_fn = COMPARATORS.get(rule.operator)
        if cmp_fn is not None and cmp_fn(value, rule.threshold_value):
            summary = f"{rule.name}: {rule.metric_key}={value} ({rule.operator} {rule.threshold_value})"
            alert = ClinicalAlert(
                hospital_id=programme.hospital_id,
                patient_id=programme.patient_id,
                programme_id=programme.id,
                rule_id=rule.id,
                assigned_doctor_id=programme.assigned_doctor_id,
                severity=rule.severity,
                trigger_summary=summary,
                status="open",
            )
            db.add(alert)
            created_alerts.append(alert)
            if doc is not None:
                db.add(
                    Notification(
                        hospital_id=programme.hospital_id,
                        user_id=doc.user_id,
                        category="clinical_alert",
                        severity=rule.severity,
                        title=f"Recovery Alert ({rule.severity.upper()})",
                        body=(f"{patient.full_name if patient else 'Patient'}: {summary}. Requires clinician review."),
                    )
                )
    return created_alerts


@router.post("/surgeries", status_code=status.HTTP_201_CREATED)
async def create_surgery(
    payload: SurgeryCreate,
    user: User = Depends(require_roles("doctor")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, object]:
    doc = (await db.execute(select(Doctor).where(Doctor.user_id == user.id))).scalar_one_or_none()
    if doc is None:
        raise HTTPException(status_code=403, detail={"code": "DOCTOR_REQUIRED", "message": "Doctor profile required."})

    surgery = Surgery(
        hospital_id=user.hospital_id,
        patient_id=payload.patient_id,
        lead_surgeon_id=doc.id,
        procedure_name=payload.procedure_name.strip(),
        snomed_code=payload.snomed_code,
        performed_at=payload.performed_at,
        post_op_notes=payload.post_op_notes,
    )
    db.add(surgery)
    await db.commit()
    await db.refresh(surgery)
    return {"id": surgery.id, "procedure_name": surgery.procedure_name}


@router.get("/recovery/programmes")
async def list_recovery_programmes(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, object]]:
    roles = {r.name for r in user.roles}
    if not (roles & {"doctor", "patient", "admin"}):
        raise HTTPException(status_code=403, detail={"code": "FORBIDDEN", "message": "Access denied."})

    stmt = select(RecoveryProgramme).where(RecoveryProgramme.hospital_id == user.hospital_id)
    if roles == {"patient"}:
        patient = (await db.execute(select(Patient).where(Patient.user_id == user.id))).scalar_one_or_none()
        if patient is None:
            return []
        stmt = stmt.where(RecoveryProgramme.patient_id == patient.id)

    rows = (await db.execute(stmt.order_by(desc(RecoveryProgramme.created_at)))).scalars().all()
    return [
        {
            "id": p.id,
            "patient_id": p.patient_id,
            "assigned_doctor_id": p.assigned_doctor_id,
            "protocol_name": p.protocol_name,
            "start_date": p.start_date.isoformat(),
            "expected_end_date": p.expected_end_date.isoformat(),
            "checkin_frequency_hours": p.checkin_frequency_hours,
            "monitoring_instructions": p.monitoring_instructions,
            "status": p.status,
        }
        for p in rows
    ]


@router.post("/recovery/programmes", status_code=status.HTTP_201_CREATED)
async def enroll_recovery_programme(
    payload: ProgrammeCreate,
    user: User = Depends(require_roles("doctor")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, object]:
    doc = (await db.execute(select(Doctor).where(Doctor.user_id == user.id))).scalar_one_or_none()
    if doc is None:
        raise HTTPException(status_code=403, detail={"code": "DOCTOR_REQUIRED", "message": "Doctor profile required."})

    patient = (
        await db.execute(
            select(Patient).where(Patient.id == payload.patient_id, Patient.hospital_id == user.hospital_id)
        )
    ).scalar_one_or_none()
    if patient is None:
        raise HTTPException(status_code=404, detail={"code": "PATIENT_NOT_FOUND", "message": "Patient not found."})

    prog = RecoveryProgramme(
        hospital_id=user.hospital_id,
        patient_id=patient.id,
        surgery_id=payload.surgery_id,
        assigned_doctor_id=doc.id,
        protocol_name=payload.protocol_name.strip(),
        start_date=payload.start_date,
        expected_end_date=payload.expected_end_date,
        checkin_frequency_hours=payload.checkin_frequency_hours,
        monitoring_instructions=payload.monitoring_instructions.strip(),
    )
    db.add(prog)
    await db.commit()
    await db.refresh(prog)
    return {"id": prog.id, "protocol_name": prog.protocol_name, "status": prog.status}


@router.post("/recovery/checkins", status_code=status.HTTP_201_CREATED)
async def submit_recovery_checkin(
    payload: CheckInCreate,
    user: User = Depends(require_roles("patient", "doctor")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, object]:
    prog = (
        await db.execute(
            select(RecoveryProgramme).where(
                RecoveryProgramme.id == payload.programme_id,
                RecoveryProgramme.hospital_id == user.hospital_id,
            )
        )
    ).scalar_one_or_none()
    if prog is None:
        raise HTTPException(
            status_code=404, detail={"code": "PROGRAMME_NOT_FOUND", "message": "Recovery programme not found."}
        )

    roles = {r.name for r in user.roles}
    if roles == {"patient"}:
        patient = (await db.execute(select(Patient).where(Patient.id == prog.patient_id))).scalar_one_or_none()
        if patient is None or patient.user_id != user.id:
            raise HTTPException(
                status_code=403, detail={"code": "FORBIDDEN", "message": "Cannot submit check-in for another patient."}
            )

    now = datetime.now(UTC)
    measured = payload.measured_at or now
    checkin = RecoveryCheckIn(
        programme_id=prog.id,
        patient_id=prog.patient_id,
        pain_score=payload.pain_score,
        fatigue_score=payload.fatigue_score,
        sleep_quality=payload.sleep_quality,
        appetite_status=payload.appetite_status,
        mobility_status=payload.mobility_status,
        wound_status=payload.wound_status,
        medication_taken=payload.medication_taken,
        symptoms=payload.symptoms,
        notes=payload.notes,
        source_type=payload.source_type,
        measured_at=measured,
        submitted_at=now,
    )
    db.add(checkin)
    await db.flush()

    vital_specs = [
        ("temperature_c", payload.temperature_c, "C"),
        ("bp_systolic", payload.bp_systolic, "mmHg"),
        ("bp_diastolic", payload.bp_diastolic, "mmHg"),
        ("heart_rate_bpm", payload.heart_rate_bpm, "bpm"),
        ("spo2_percent", payload.spo2_percent, "%"),
    ]
    for v_type, v_val, unit in vital_specs:
        if v_val is not None:
            db.add(
                VitalMeasurement(
                    checkin_id=checkin.id,
                    patient_id=prog.patient_id,
                    vital_type=v_type,
                    value_numeric=v_val,
                    unit=unit,
                    source_type=payload.source_type,
                    measured_at=measured,
                    submitted_at=now,
                )
            )

    alerts = await evaluate_rules_for_checkin(
        db,
        programme=prog,
        metrics={
            "pain_score": float(payload.pain_score),
            "temperature_c": payload.temperature_c,
            "spo2_percent": payload.spo2_percent,
            "heart_rate_bpm": payload.heart_rate_bpm,
            "bp_systolic": payload.bp_systolic,
            "medication_missed": 1.0 if not payload.medication_taken else 0.0,
        },
    )
    await db.commit()
    return {
        "id": checkin.id,
        "measured_at": measured.isoformat(),
        "submitted_at": now.isoformat(),
        "alerts_triggered": len(alerts),
    }


@router.get("/recovery/patients/{patient_id}/timeline")
async def get_recovery_timeline(
    patient_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, object]:
    roles = {r.name for r in user.roles}
    if not (roles & {"doctor", "patient"}):
        raise HTTPException(status_code=403, detail={"code": "FORBIDDEN", "message": "Access denied."})

    patient = (
        await db.execute(select(Patient).where(Patient.id == patient_id, Patient.hospital_id == user.hospital_id))
    ).scalar_one_or_none()
    if patient is None:
        raise HTTPException(status_code=404, detail={"code": "PATIENT_NOT_FOUND", "message": "Patient not found."})
    if "doctor" not in roles and patient.user_id != user.id:
        raise HTTPException(status_code=403, detail={"code": "FORBIDDEN", "message": "Access denied."})

    checkins = (
        (
            await db.execute(
                select(RecoveryCheckIn)
                .where(RecoveryCheckIn.patient_id == patient.id)
                .order_by(desc(RecoveryCheckIn.measured_at))
                .limit(30)
            )
        )
        .scalars()
        .all()
    )
    vitals = (
        (
            await db.execute(
                select(VitalMeasurement)
                .where(VitalMeasurement.patient_id == patient.id)
                .order_by(VitalMeasurement.measured_at)
            )
        )
        .scalars()
        .all()
    )
    alerts = (
        (
            await db.execute(
                select(ClinicalAlert)
                .where(ClinicalAlert.patient_id == patient.id)
                .order_by(desc(ClinicalAlert.created_at))
            )
        )
        .scalars()
        .all()
    )

    vitals_by_checkin: dict[str, dict[str, float]] = {}
    for v in vitals:
        if v.checkin_id:
            vitals_by_checkin.setdefault(v.checkin_id, {})[v.vital_type] = v.value_numeric

    return {
        "checkins": [
            {
                "id": c.id,
                "pain_score": c.pain_score,
                "fatigue_score": c.fatigue_score,
                "wound_status": c.wound_status,
                "medication_taken": c.medication_taken,
                "symptoms": c.symptoms,
                "notes": c.notes,
                "source_type": c.source_type,
                "measured_at": c.measured_at.isoformat(),
                "submitted_at": c.submitted_at.isoformat(),
                "vitals": vitals_by_checkin.get(c.id, {}),
            }
            for c in checkins
        ],
        "alerts": [
            {
                "id": a.id,
                "severity": a.severity,
                "trigger_summary": a.trigger_summary,
                "status": a.status,
                "created_at": a.created_at.isoformat(),
            }
            for a in alerts
        ],
    }


@router.get("/recovery/doctor/command-centre")
async def doctor_recovery_command_centre(
    user: User = Depends(require_roles("doctor")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, object]:
    progs = (
        (
            await db.execute(
                select(RecoveryProgramme)
                .where(
                    RecoveryProgramme.hospital_id == user.hospital_id,
                    RecoveryProgramme.status == "active",
                )
                .order_by(desc(RecoveryProgramme.created_at))
            )
        )
        .scalars()
        .all()
    )

    now = datetime.now(UTC)
    patient_ids = [p.patient_id for p in progs]
    patients = (
        (await db.execute(select(Patient).where(Patient.id.in_(patient_ids)))).scalars().all() if patient_ids else []
    )
    patient_map = {pt.id: pt for pt in patients}

    programme_rows: list[dict[str, object]] = []
    missed_count = 0
    for p in progs:
        latest_checkin = (
            await db.execute(
                select(RecoveryCheckIn)
                .where(RecoveryCheckIn.programme_id == p.id)
                .order_by(desc(RecoveryCheckIn.submitted_at))
                .limit(1)
            )
        ).scalar_one_or_none()
        cutoff = now - timedelta(hours=p.checkin_frequency_hours)
        is_missed = latest_checkin is None or latest_checkin.submitted_at.replace(tzinfo=UTC) < cutoff
        if is_missed:
            missed_count += 1
        pt = patient_map.get(p.patient_id)
        programme_rows.append(
            {
                "programme_id": p.id,
                "patient_id": p.patient_id,
                "patient_name": pt.full_name if pt else "Unknown",
                "mrn": pt.mrn if pt else "-",
                "protocol_name": p.protocol_name,
                "checkin_status": "missed_unobserved" if is_missed else "reported",
                "last_checkin_at": latest_checkin.submitted_at.isoformat() if latest_checkin else None,
            }
        )

    alerts = (
        (
            await db.execute(
                select(ClinicalAlert)
                .where(ClinicalAlert.hospital_id == user.hospital_id)
                .order_by(desc(ClinicalAlert.created_at))
                .limit(50)
            )
        )
        .scalars()
        .all()
    )

    return {
        "active_programmes": len(progs),
        "missed_checkins_count": missed_count,
        "open_alerts_count": sum(1 for a in alerts if a.status in {"open", "escalated"}),
        "patients": programme_rows,
        "alerts": [
            {
                "id": a.id,
                "patient_id": a.patient_id,
                "patient_name": patient_map[a.patient_id].full_name if a.patient_id in patient_map else a.patient_id,
                "severity": a.severity,
                "trigger_summary": a.trigger_summary,
                "status": a.status,
                "created_at": a.created_at.isoformat(),
            }
            for a in alerts
        ],
    }


@router.get("/clinical-alerts/rules")
async def list_clinical_rules(
    user: User = Depends(require_roles("doctor", "admin")),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, object]]:
    rows = (await db.execute(select(ClinicalRule).where(ClinicalRule.hospital_id == user.hospital_id))).scalars().all()
    return [
        {
            "id": r.id,
            "name": r.name,
            "metric_key": r.metric_key,
            "operator": r.operator,
            "threshold_value": r.threshold_value,
            "severity": r.severity,
            "is_active": r.is_active,
        }
        for r in rows
    ]


@router.post("/clinical-alerts/rules", status_code=status.HTTP_201_CREATED)
async def create_clinical_rule(
    payload: ClinicalRuleCreate,
    user: User = Depends(require_roles("doctor")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, object]:
    doc = (await db.execute(select(Doctor).where(Doctor.user_id == user.id))).scalar_one_or_none()
    if doc is None:
        raise HTTPException(status_code=403, detail={"code": "DOCTOR_REQUIRED", "message": "Doctor profile required."})

    rule = ClinicalRule(
        hospital_id=user.hospital_id,
        name=payload.name.strip(),
        metric_key=payload.metric_key,
        operator=payload.operator,
        threshold_value=payload.threshold_value,
        severity=payload.severity,
        clinician_approved_by=doc.id,
    )
    db.add(rule)
    await db.commit()
    await db.refresh(rule)
    return {"id": rule.id, "name": rule.name}


@router.post("/clinical-alerts/{alert_id}/{action_type}")
async def act_on_clinical_alert(
    alert_id: str,
    action_type: str,
    payload: AlertActionCreate,
    user: User = Depends(require_roles("doctor")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, object]:
    if action_type not in {"acknowledge", "escalate", "resolve"}:
        raise HTTPException(status_code=400, detail={"code": "INVALID_ACTION", "message": "Unsupported action."})

    alert = (
        await db.execute(
            select(ClinicalAlert).where(
                ClinicalAlert.id == alert_id,
                ClinicalAlert.hospital_id == user.hospital_id,
            )
        )
    ).scalar_one_or_none()
    if alert is None:
        raise HTTPException(status_code=404, detail={"code": "ALERT_NOT_FOUND", "message": "Alert not found."})

    status_map = {
        "acknowledge": "acknowledged",
        "escalate": "escalated",
        "resolve": "resolved",
    }
    alert.status = status_map[action_type]
    db.add(
        AlertAction(
            alert_id=alert.id,
            actor_user_id=user.id,
            action_type=action_type,
            notes=payload.notes.strip(),
        )
    )
    await db.commit()
    return {"id": alert.id, "status": alert.status}


@router.post("/care-plans", status_code=status.HTTP_201_CREATED)
async def create_care_plan(
    payload: CarePlanCreate,
    user: User = Depends(require_roles("doctor")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, object]:
    doc = (await db.execute(select(Doctor).where(Doctor.user_id == user.id))).scalar_one_or_none()
    if doc is None:
        raise HTTPException(status_code=403, detail={"code": "DOCTOR_REQUIRED", "message": "Doctor profile required."})

    plan = CarePlan(
        hospital_id=user.hospital_id,
        patient_id=payload.patient_id,
        programme_id=payload.programme_id,
        author_doctor_id=doc.id,
        title=payload.title.strip(),
        status="approved",
        current_version=1,
    )
    db.add(plan)
    await db.flush()

    db.add(
        CarePlanVersion(
            care_plan_id=plan.id,
            version=1,
            wound_care=payload.wound_care.strip(),
            diet_instructions=payload.diet_instructions.strip(),
            activity_restrictions=payload.activity_restrictions.strip(),
            exercise_plan=payload.exercise_plan.strip(),
            rest_guidance=payload.rest_guidance.strip(),
            approved_by_doctor_id=doc.id,
        )
    )
    for t in payload.tasks:
        db.add(
            CareTask(
                care_plan_id=plan.id,
                patient_id=payload.patient_id,
                task_type=t.task_type,
                title_i18n={
                    "en": t.title_en,
                    "hi": t.title_hi or t.title_en,
                    "bn": t.title_bn or t.title_en,
                },
                instructions_i18n={
                    "en": t.instructions_en,
                    "hi": t.instructions_hi or t.instructions_en,
                    "bn": t.instructions_bn or t.instructions_en,
                },
                schedule_label=t.schedule_label,
            )
        )
    await db.commit()
    return {"id": plan.id, "title": plan.title, "status": plan.status}


@router.get("/care-plans/patient/{patient_id}")
async def get_patient_care_plans(
    patient_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, object]]:
    roles = {r.name for r in user.roles}
    if not (roles & {"doctor", "patient"}):
        raise HTTPException(status_code=403, detail={"code": "FORBIDDEN", "message": "Access denied."})

    patient = (
        await db.execute(select(Patient).where(Patient.id == patient_id, Patient.hospital_id == user.hospital_id))
    ).scalar_one_or_none()
    if patient is None:
        raise HTTPException(status_code=404, detail={"code": "PATIENT_NOT_FOUND", "message": "Patient not found."})
    if "doctor" not in roles and patient.user_id != user.id:
        raise HTTPException(status_code=403, detail={"code": "FORBIDDEN", "message": "Access denied."})

    plans = (
        (
            await db.execute(
                select(CarePlan).where(CarePlan.patient_id == patient.id).order_by(desc(CarePlan.created_at))
            )
        )
        .scalars()
        .all()
    )
    out: list[dict[str, object]] = []
    for p in plans:
        ver = (
            await db.execute(
                select(CarePlanVersion)
                .where(CarePlanVersion.care_plan_id == p.id)
                .order_by(desc(CarePlanVersion.version))
                .limit(1)
            )
        ).scalar_one_or_none()
        tasks = (await db.execute(select(CareTask).where(CareTask.care_plan_id == p.id))).scalars().all()
        out.append(
            {
                "id": p.id,
                "title": p.title,
                "status": p.status,
                "version": p.current_version,
                "details": (
                    {
                        "wound_care": ver.wound_care,
                        "diet_instructions": ver.diet_instructions,
                        "activity_restrictions": ver.activity_restrictions,
                        "exercise_plan": ver.exercise_plan,
                        "rest_guidance": ver.rest_guidance,
                    }
                    if ver
                    else None
                ),
                "tasks": [
                    {
                        "id": t.id,
                        "task_type": t.task_type,
                        "title_i18n": t.title_i18n,
                        "instructions_i18n": t.instructions_i18n,
                        "schedule_label": t.schedule_label,
                        "is_completed_today": t.is_completed_today,
                    }
                    for t in tasks
                ],
            }
        )
    return out


@router.post("/care-plans/tasks/{task_id}/toggle")
async def toggle_care_task(
    task_id: str,
    user: User = Depends(require_roles("patient", "doctor")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, object]:
    task = (await db.execute(select(CareTask).where(CareTask.id == task_id))).scalar_one_or_none()
    if task is None:
        raise HTTPException(status_code=404, detail={"code": "TASK_NOT_FOUND", "message": "Task not found."})

    roles = {r.name for r in user.roles}
    if roles == {"patient"}:
        patient = (await db.execute(select(Patient).where(Patient.id == task.patient_id))).scalar_one_or_none()
        if patient is None or patient.user_id != user.id:
            raise HTTPException(
                status_code=403, detail={"code": "FORBIDDEN", "message": "Cannot modify another patient's task."}
            )

    task.is_completed_today = not task.is_completed_today
    task.last_completed_at = datetime.now(UTC) if task.is_completed_today else None
    await db.commit()
    return {"id": task.id, "is_completed_today": task.is_completed_today}
