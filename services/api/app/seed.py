import asyncio
import os
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import AsyncSessionLocal, Base, engine
from app.core.security import hash_password
from app.models.care_platform import (
    CarePlan,
    CarePlanVersion,
    CareTask,
    ClinicalRule,
    ModelRegistry,
    ModelVersion,
    Notification,
    RecoveryCheckIn,
    RecoveryProgramme,
    Surgery,
    VitalMeasurement,
)
from app.models.foundation import Department, Hospital, Role, User
from app.models.hms import (
    Appointment,
    Bed,
    Diagnosis,
    Doctor,
    Encounter,
    Invoice,
    InvoiceItem,
    Patient,
    Ward,
)

DEMO_ROLES = [
    ("admin", "Hospital operational administrator"),
    ("doctor", "Licensed attending clinician"),
    ("receptionist", "Hospital front-desk & billing coordinator"),
    ("patient", "Registered patient portal user"),
]

DEMO_DEPARTMENTS = [
    ("NEURO", "Neurosurgery & Neurology"),
    ("GENMED", "General Medicine"),
    ("RAD", "Radiology & Diagnostic Imaging"),
]

DEMO_ACCOUNTS = [
    ("admin@caresense.demo", "Dr. Ananya Sen (Admin)", "admin", "en"),
    ("doctor@caresense.demo", "Dr. Arindam Chatterjee", "doctor", "en"),
    ("reception@caresense.demo", "Riya Sharma", "receptionist", "hi"),
    ("patient@caresense.demo", "Subhajit Das (Demo Patient)", "patient", "bn"),
]


async def seed_foundation(db: AsyncSession, demo_password: str | None = None) -> None:
    resolved_password = demo_password or os.getenv("DEMO_SEED_PASSWORD", "CareSenseDemo!2026")
    hospital_stmt = select(Hospital).where(Hospital.code == "CS-BLR-01")
    hospital = (await db.execute(hospital_stmt)).scalar_one_or_none()
    if hospital is None:
        hospital = Hospital(
            name="CARE-SENSE Demonstration Medical Centre",
            code="CS-BLR-01",
            timezone="Asia/Kolkata",
            address="Kolkata / Bengaluru Demo Campus",
        )
        db.add(hospital)
        await db.flush()

    role_map: dict[str, Role] = {}
    for role_name, desc_text in DEMO_ROLES:
        role = (await db.execute(select(Role).where(Role.name == role_name))).scalar_one_or_none()
        if role is None:
            role = Role(name=role_name, description=desc_text)
            db.add(role)
            await db.flush()
        role_map[role_name] = role

    dept_map: dict[str, Department] = {}
    for dept_code, dept_name in DEMO_DEPARTMENTS:
        dept = (
            await db.execute(
                select(Department).where(
                    Department.hospital_id == hospital.id,
                    Department.code == dept_code,
                )
            )
        ).scalar_one_or_none()
        if dept is None:
            dept = Department(hospital_id=hospital.id, code=dept_code, name=dept_name)
            db.add(dept)
            await db.flush()
        dept_map[dept_code] = dept

    user_map: dict[str, User] = {}
    for email, full_name, role_name, locale in DEMO_ACCOUNTS:
        existing = (await db.execute(select(User).where(User.email == email))).scalar_one_or_none()
        if existing is None:
            existing = User(
                hospital_id=hospital.id,
                email=email,
                full_name=full_name,
                password_hash=hash_password(resolved_password),
                preferred_locale=locale,
                roles=[role_map[role_name]],
            )
            db.add(existing)
            await db.flush()
        user_map[role_name] = existing

    doc_user = user_map["doctor"]
    doctor = (await db.execute(select(Doctor).where(Doctor.user_id == doc_user.id))).scalar_one_or_none()
    if doctor is None:
        doctor = Doctor(
            hospital_id=hospital.id,
            user_id=doc_user.id,
            department_id=dept_map["NEURO"].id,
            registration_no="WBMC-2019-48210",
            specialization="Neurosurgery & Post-Op Recovery",
            qualifications="MBBS, MS, MCh (Neurosurgery)",
        )
        db.add(doctor)
        await db.flush()

    for ward_code, ward_name, ward_type, bed_codes in [
        ("NEURO-ICU", "Neurosurgery ICU", "icu", ["ICU-01", "ICU-02"]),
        ("GEN-WARD-A", "Post-Op Surgical Ward A", "general", ["A-101", "A-102", "A-103"]),
    ]:
        ward = (
            await db.execute(select(Ward).where(Ward.hospital_id == hospital.id, Ward.code == ward_code))
        ).scalar_one_or_none()
        if ward is None:
            ward = Ward(
                hospital_id=hospital.id,
                code=ward_code,
                name=ward_name,
                ward_type=ward_type,
            )
            db.add(ward)
            await db.flush()
            for b_code in bed_codes:
                db.add(Bed(ward_id=ward.id, bed_code=b_code, status="available"))

    patient_user = user_map["patient"]
    patient = (await db.execute(select(Patient).where(Patient.mrn == "MRN-2026-00001"))).scalar_one_or_none()
    if patient is None:
        patient = Patient(
            hospital_id=hospital.id,
            user_id=patient_user.id,
            mrn="MRN-2026-00001",
            full_name="Subhajit Das (Demo Patient)",
            date_of_birth=date(1972, 4, 15),
            sex="male",
            blood_group="O+",
            phone="+91-9830000001",
            emergency_contact_name="Anjali Das",
            emergency_contact_phone="+91-9830000002",
            address="Salt Lake Sector V, Kolkata (Synthetic Demo)",
        )
        db.add(patient)
        await db.flush()

        start_dt = datetime.now(UTC) + timedelta(hours=2)
        db.add(
            Appointment(
                hospital_id=hospital.id,
                patient_id=patient.id,
                doctor_id=doctor.id,
                scheduled_start=start_dt,
                scheduled_end=start_dt + timedelta(minutes=20),
                status="scheduled",
                reason="Post-craniotomy neurological follow-up (Synthetic Demo)",
                created_by=user_map["receptionist"].id,
            )
        )

        inv = Invoice(
            hospital_id=hospital.id,
            patient_id=patient.id,
            invoice_number="INV-2026-0001",
            status="issued",
            subtotal=Decimal("1200.00"),
            tax_amount=Decimal("0.00"),
            total_amount=Decimal("1200.00"),
            paid_amount=Decimal("0.00"),
            items=[
                InvoiceItem(
                    service_type="consultation",
                    description="Neurosurgery Specialist Consultation (Demo)",
                    quantity=1,
                    unit_price=Decimal("1200.00"),
                    line_total=Decimal("1200.00"),
                )
            ],
        )
        db.add(inv)

    # Phase 4 Model Registry (honestly marked blocked until trained weights are supplied)
    reg = (
        await db.execute(select(ModelRegistry).where(ModelRegistry.slug == "brain-tumour-mri-classifier"))
    ).scalar_one_or_none()
    if reg is None:
        reg = ModelRegistry(
            slug="brain-tumour-mri-classifier",
            display_name="Brain Tumour MRI Classifier Adapter",
            clinical_task="2D Brain MRI 4-class classification + U-Net lesion segmentation",
            framework="PyTorch (EfficientNet-B3 + 2D U-Net)",
            provenance="Trained BraTS/BRISC 4-class classifier + 2D U-Net segmentation weights",
            limitations="Not clinically validated; preliminary decision-support requiring clinician review.",
        )
        db.add(reg)
        await db.flush()
        db.add(
            ModelVersion(
                model_id=reg.id,
                version="0.1.0-unconfigured",
                artifact_format="onnx",
                input_width=224,
                input_height=224,
                sha256_checksum=None,
                supports_gradcam=False,
                status="blocked_missing_artifact",
            )
        )

    import hashlib
    import json
    from pathlib import Path

    artifacts_dir = Path(__file__).resolve().parents[2] / "ml" / "artifacts"
    clf_path = artifacts_dir / "tumor_classifier.pt"
    manifest_path = artifacts_dir / "manifest.json"
    trained_sha: str | None = os.getenv("TRAINED_CLASSIFIER_SHA256") or None
    if trained_sha is None and manifest_path.exists():
        try:
            manifest = json.loads(manifest_path.read_text(encoding="utf-8-sig"))
            trained_sha = manifest.get("tumor_classifier_sha256")
        except (OSError, ValueError):
            trained_sha = None
    if trained_sha is None and clf_path.exists():
        h = hashlib.sha256()
        with clf_path.open("rb") as f:
            for chunk in iter(lambda: f.read(1024 * 1024), b""):
                h.update(chunk)
        trained_sha = h.hexdigest()

    if trained_sha:
        reg.clinical_task = "2D Brain MRI 4-class classification + U-Net lesion segmentation"
        reg.framework = "PyTorch (EfficientNet-B3 + 2D U-Net)"
        reg.provenance = "Trained BraTS/BRISC 4-class classifier + 2D U-Net segmentation weights"
        reg.limitations = (
            "Not clinically validated; preliminary AI decision-support requiring clinician review."
        )
        active_ver = (
            await db.execute(
                select(ModelVersion).where(
                    ModelVersion.model_id == reg.id,
                    ModelVersion.version == "1.0.0-efficientnet-b3-unet",
                )
            )
        ).scalar_one_or_none()
        if active_ver is None:
            db.add(
                ModelVersion(
                    model_id=reg.id,
                    version="1.0.0-efficientnet-b3-unet",
                    artifact_format="pytorch",
                    input_width=224,
                    input_height=224,
                    class_mapping={
                        "0": "glioma",
                        "1": "meningioma",
                        "2": "no_tumor",
                        "3": "pituitary",
                    },
                    preprocessing_config={
                        "classifier": "EfficientNet-B3 4-view TTA (224/256 grayscale->RGB)",
                        "segmentation": "2D U-Net base=24 (192x192, threshold=0.35)",
                    },
                    evaluation_metadata={
                        "classifier_test_accuracy": 0.9427,
                        "segmentation_3d_mean_dice": 0.488,
                        "source": "Google Drive trained BrainTumorAI weights",
                    },
                    sha256_checksum=trained_sha,
                    supports_gradcam=True,
                    status="active",
                )
            )

    # Phase 5 & 6 Clinician-Approved Rules, Recovery Programme, Check-Ins & Care Plan
    existing_rule = (
        await db.execute(select(ClinicalRule).where(ClinicalRule.hospital_id == hospital.id).limit(1))
    ).scalar_one_or_none()
    if existing_rule is None:
        for r_name, metric, op, thresh, sev in [
            ("Severe Post-Op Pain Protocol", "pain_score", ">=", 7.0, "high"),
            ("Post-Op Fever Threshold", "temperature_c", ">", 38.0, "high"),
            ("Low Oxygen Saturation Protocol", "spo2_percent", "<", 94.0, "critical"),
            ("Missed Medication Adherence", "medication_missed", "==", 1.0, "medium"),
        ]:
            db.add(
                ClinicalRule(
                    hospital_id=hospital.id,
                    name=r_name,
                    metric_key=metric,
                    operator=op,
                    threshold_value=thresh,
                    severity=sev,
                    clinician_approved_by=doctor.id,
                )
            )

    existing_prog = (
        await db.execute(select(RecoveryProgramme).where(RecoveryProgramme.patient_id == patient.id).limit(1))
    ).scalar_one_or_none()
    if existing_prog is None:
        surgery = Surgery(
            hospital_id=hospital.id,
            patient_id=patient.id,
            lead_surgeon_id=doctor.id,
            procedure_name="Supratentorial Craniotomy (Synthetic Demo)",
            performed_at=datetime.now(UTC) - timedelta(days=4),
            post_op_notes="Uncomplicated closure; cleared for home recovery tracking.",
        )
        db.add(surgery)
        await db.flush()

        prog = RecoveryProgramme(
            hospital_id=hospital.id,
            patient_id=patient.id,
            surgery_id=surgery.id,
            assigned_doctor_id=doctor.id,
            protocol_name="Post-Craniotomy 14-Day Home Recovery",
            start_date=(datetime.now(UTC) - timedelta(days=2)).date(),
            expected_end_date=(datetime.now(UTC) + timedelta(days=12)).date(),
            checkin_frequency_hours=24,
            monitoring_instructions="Report temperature, pain score, wound status, and medication adherence daily.",
        )
        db.add(prog)
        await db.flush()

        for day_offset, pain, temp, spo2 in [(2, 5, 37.1, 98.0), (1, 3, 36.8, 98.0)]:
            measured = datetime.now(UTC) - timedelta(days=day_offset)
            ci = RecoveryCheckIn(
                programme_id=prog.id,
                patient_id=patient.id,
                pain_score=pain,
                fatigue_score=4,
                sleep_quality="good",
                appetite_status="normal",
                mobility_status="independent",
                wound_status="clean_dry",
                medication_taken=True,
                symptoms=[],
                notes="Synthetic demo baseline check-in",
                source_type="patient_manual",
                measured_at=measured,
                submitted_at=measured,
            )
            db.add(ci)
            await db.flush()
            db.add(
                VitalMeasurement(
                    checkin_id=ci.id,
                    patient_id=patient.id,
                    vital_type="temperature_c",
                    value_numeric=temp,
                    unit="C",
                    measured_at=measured,
                    submitted_at=measured,
                )
            )
            db.add(
                VitalMeasurement(
                    checkin_id=ci.id,
                    patient_id=patient.id,
                    vital_type="spo2_percent",
                    value_numeric=spo2,
                    unit="%",
                    measured_at=measured,
                    submitted_at=measured,
                )
            )

        cp = CarePlan(
            hospital_id=hospital.id,
            patient_id=patient.id,
            programme_id=prog.id,
            author_doctor_id=doctor.id,
            title="Post-Operative Home Precaution & Medication Plan",
        )
        db.add(cp)
        await db.flush()
        db.add(
            CarePlanVersion(
                care_plan_id=cp.id,
                version=1,
                wound_care="Keep incision dry and clean; do not apply unprescribed ointments.",
                diet_instructions="High-protein light home meals with adequate hydration.",
                activity_restrictions="Avoid bending forward, heavy lifting, or driving for 4 weeks.",
                exercise_plan="Gentle 10-minute indoor walking twice daily as tolerated.",
                rest_guidance="Sleep with head elevated 30 degrees.",
                approved_by_doctor_id=doctor.id,
            )
        )
        db.add(
            CareTask(
                care_plan_id=cp.id,
                patient_id=patient.id,
                task_type="medication",
                title_i18n={
                    "en": "Take prescribed morning medication",
                    "hi": "सुबह की निर्धारित दवा लें",
                    "bn": "সকালের নির্ধারিত ওষুধ খান",
                },
                instructions_i18n={
                    "en": "Follow your doctor-approved prescription after breakfast.",
                    "hi": "नाश्ते के बाद डॉक्टर द्वारा स्वीकृत दवा लें।",
                    "bn": "সকালের খাবারের পর ডাক্তারের অনুমোদিত ওষুধ খান।",
                },
                schedule_label="08:30 AM Daily",
            )
        )
        db.add(
            CareTask(
                care_plan_id=cp.id,
                patient_id=patient.id,
                task_type="wound",
                title_i18n={
                    "en": "Check incision site & submit daily check-in",
                    "hi": "घाव की जांच करें और दैनिक रिपोर्ट भरें",
                    "bn": "ক্ষতস্থান পরীক্ষা করুন এবং দৈনিক চেক-ইন জমা দিন",
                },
                instructions_i18n={
                    "en": "Watch for redness, swelling, or discharge.",
                    "hi": "लालिमा, सूजन या स्राव के लिए देखें।",
                    "bn": "লালচে ভাব, ফোলা বা স্রাব আছে কি না দেখুন।",
                },
                schedule_label="07:00 PM Daily",
            )
        )

        db.add(
            Notification(
                hospital_id=hospital.id,
                user_id=patient_user.id,
                category="care_plan",
                severity="info",
                title="Recovery Care Plan Active",
                body="Your post-operative recovery plan and daily tasks are ready.",
            )
        )
        db.add(
            Notification(
                hospital_id=hospital.id,
                user_id=doc_user.id,
                category="recovery",
                severity="info",
                title="Active Post-Op Patient Enrolled",
                body="Subhajit Das (Demo Patient) is enrolled in 14-day home recovery tracking.",
            )
        )

    # Synthetic multi-patient baseline cohorts (never modifying bed occupancy)
    demo_cohorts = [
        (
            "MRN-2026-00002",
            "Ananya Mukherjee (Synthetic Demo)",
            date(1993, 9, 12),
            "female",
            "A+",
            "+91-9830000012",
            "Post-operative meningioma evaluation",
            "D32.0",
            "Benign neoplasm of cerebral meninges",
        ),
        (
            "MRN-2026-00003",
            "Rohan Kulkarni (Synthetic Demo)",
            date(1981, 2, 24),
            "male",
            "B+",
            "+91-9830000013",
            "Recurrent migraine and imaging consult",
            "G93.6",
            "Cerebral oedema",
        ),
        (
            "MRN-2026-00004",
            "Meera Nair (Synthetic Demo)",
            date(1964, 11, 5),
            "female",
            "AB+",
            "+91-9830000014",
            "Perioperative hypertension stabilization",
            "I10",
            "Essential (primary) hypertension",
        ),
    ]
    for idx, (mrn, p_name, dob_val, sex_val, bg, ph, cc, icd, dx_desc) in enumerate(demo_cohorts, start=1):
        exists_pt = (await db.execute(select(Patient).where(Patient.mrn == mrn))).scalar_one_or_none()
        if exists_pt is None:
            cohort_created = datetime.now(UTC) - timedelta(days=idx * 25)
            pt_row = Patient(
                hospital_id=hospital.id,
                mrn=mrn,
                full_name=p_name,
                date_of_birth=dob_val,
                sex=sex_val,
                blood_group=bg,
                phone=ph,
                address="Synthetic Demo Cohort Record",
                created_at=cohort_created,
            )
            db.add(pt_row)
            await db.flush()
            enc_row = Encounter(
                hospital_id=hospital.id,
                patient_id=pt_row.id,
                doctor_id=doctor.id,
                chief_complaint=cc,
            )
            db.add(enc_row)
            await db.flush()
            db.add(
                Diagnosis(
                    encounter_id=enc_row.id,
                    patient_id=pt_row.id,
                    icd10_code=icd,
                    description=dx_desc,
                    is_primary=True,
                    recorded_by=doc_user.id,
                )
            )
            slot = datetime.now(UTC) + timedelta(days=idx, hours=idx)
            db.add(
                Appointment(
                    hospital_id=hospital.id,
                    patient_id=pt_row.id,
                    doctor_id=doctor.id,
                    scheduled_start=slot,
                    scheduled_end=slot + timedelta(minutes=20),
                    status="scheduled",
                    reason=f"{cc} (Synthetic Demo)",
                    created_by=user_map["receptionist"].id,
                )
            )

    await db.commit()


async def main() -> None:
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    async with AsyncSessionLocal() as db:
        await seed_foundation(db)


if __name__ == "__main__":
    asyncio.run(main())
