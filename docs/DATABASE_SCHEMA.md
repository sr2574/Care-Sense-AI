# CARE-SENSE AI — Relational Database Architecture

**Engine:** PostgreSQL 16+  
**ORM & Migrations:** SQLAlchemy 2.0 (`Mapped` / `mapped_column`, `asyncpg`) + Alembic  
**Key Principles:** UUID primary keys, strict foreign keys, `NUMERIC(12,2)` for currency, separate clinical measurement vs. submission timestamps, append-only clinical auditability, and DB-level concurrency guards.

---

## 1. Entity Relationship Overview

```mermaid
erDiagram
    HOSPITALS ||--o{ DEPARTMENTS : has
    HOSPITALS ||--o{ USERS : employs
    USERS ||--o{ USER_ROLES : holds
    ROLES ||--o{ USER_ROLES : grants
    USERS ||--o| DOCTORS : profile
    DEPARTMENTS ||--o{ DOCTORS : assigns
    USERS ||--o| PATIENTS : account

    PATIENTS ||--o{ ALLERGIES : has
    PATIENTS ||--o{ APPOINTMENTS : books
    DOCTORS ||--o{ APPOINTMENTS : attends
    APPOINTMENTS ||--o| ENCOUNTERS : produces
    ENCOUNTERS ||--o{ PRESCRIPTIONS : issues
    ENCOUNTERS ||--o{ DIAGNOSES : records

    PATIENTS ||--o{ ADMISSIONS : enters
    WARDS ||--o{ BEDS : contains
    ADMISSIONS ||--o{ BED_ASSIGNMENTS : occupies
    BEDS ||--o{ BED_ASSIGNMENTS : allocated_to
    ADMISSIONS ||--o{ SURGERIES : undergoes

    PATIENTS ||--o{ IMAGING_STUDIES : owns
    IMAGING_STUDIES ||--o{ IMAGING_FILES : contains
    IMAGING_STUDIES ||--o{ INFERENCE_JOBS : runs
    MODEL_REGISTRY ||--o{ MODEL_VERSIONS : tracks
    MODEL_VERSIONS ||--o{ INFERENCE_JOBS : executes
    INFERENCE_JOBS ||--o| MODEL_PREDICTIONS : outputs
    MODEL_PREDICTIONS ||--o{ PREDICTION_REVIEWS : reviewed_by

    PATIENTS ||--o{ RECOVERY_PROGRAMMES : enrolled_in
    SURGERIES ||--o{ RECOVERY_PROGRAMMES : triggers
    RECOVERY_PROGRAMMES ||--o{ RECOVERY_CHECKINS : logs
    RECOVERY_CHECKINS ||--o{ VITAL_MEASUREMENTS : includes
    RECOVERY_PROGRAMMES ||--o{ CARE_PLANS : defines
    CARE_PLANS ||--o{ CARE_PLAN_VERSIONS : versions
    CARE_PLANS ||--o{ CARE_TASKS : schedules
    RECOVERY_PROGRAMMES ||--o{ CLINICAL_ALERTS : triggers

    PATIENTS ||--o{ INVOICES : billed
    INVOICES ||--o{ INVOICE_ITEMS : contains
    INVOICES ||--o{ PAYMENTS : settles
```

---

## 2. Core Domain Tables & Constraints

### 2.1 Identity & Organization
- `hospitals` (`id` UUID PK, `name`, `code` UNIQUE, `timezone`, `address`, `created_at`, `updated_at`)
- `users` (`id` UUID PK, `hospital_id` FK, `email` UNIQUE, `phone`, `password_hash` Argon2id, `preferred_locale` `en|hi|bn`, `is_active`, `mfa_enabled`, `failed_login_attempts`, `locked_until`, `created_at`, `updated_at`)
- `roles` (`id` UUID PK, `name` UNIQUE: `admin|doctor|receptionist|patient`)
- `permissions` & `role_permissions` (granular `domain:action:scope`)
- `user_roles` (`user_id` FK, `role_id` FK, PK `(user_id, role_id)`)
- `sessions` (`id` UUID PK, `user_id` FK, `token_hash` UNIQUE, `expires_at`, `revoked_at`, `ip_address`, `user_agent`)
- `departments` (`id` UUID PK, `hospital_id` FK, `name`, `code`, `is_active`)
- `doctors` (`id` UUID PK, `user_id` FK UNIQUE, `department_id` FK, `registration_no` UNIQUE, `specialization`, `qualifications`, `max_daily_appointments`)
- `doctor_schedules` (`id` UUID PK, `doctor_id` FK, `day_of_week` 0–6, `start_time`, `end_time`, `slot_minutes`, `is_active`)

### 2.2 Patient & Longitudinal Clinical Records
- `patients` (`id` UUID PK, `user_id` FK NULLABLE, `hospital_id` FK, `mrn` UNIQUE, `full_name`, `dob`, `sex`, `blood_group`, `phone`, `address`, `abha_reference` NULLABLE, `status`, `created_at`, `updated_at`)
- `patient_contacts` / `emergency_contacts` (`id` UUID PK, `patient_id` FK, `name`, `relationship`, `phone`, `is_primary`)
- `allergies` (`id` UUID PK, `patient_id` FK, `allergen`, `severity`, `reaction`, `recorded_by` FK, `is_active`)
- `medical_histories` (`id` UUID PK, `patient_id` FK, `condition_name`, `icd10_code`, `diagnosed_date`, `notes`, `recorded_by` FK)
- `encounters` (`id` UUID PK, `patient_id` FK, `doctor_id` FK, `appointment_id` FK NULLABLE, `encounter_type`, `chief_complaint`, `status`, `started_at`, `closed_at`)
- `clinical_notes` (`id` UUID PK, `encounter_id` FK, `author_id` FK, `note_type`, `subjective`, `objective`, `assessment`, `plan`, `version` INT, `supersedes_id` FK NULLABLE, `created_at`) — *append-only versioning; never silently overwrite.*
- `diagnoses` (`id` UUID PK, `encounter_id` FK, `patient_id` FK, `icd10_code`, `snomed_code`, `description`, `is_primary`, `recorded_by` FK)
- `observations` (`id` UUID PK, `encounter_id` FK, `patient_id` FK, `loinc_code`, `metric_name`, `value_numeric`, `value_text`, `unit`, `measured_at`)
- `prescriptions` & `prescription_items` (`id` UUID PK, `encounter_id` FK, `patient_id` FK, `doctor_id` FK, `status`, `issued_at`, `notes`; items: `medication_name`, `dosage`, `frequency`, `duration_days`, `instructions`, `is_approved`)
- `medical_documents` (`id` UUID PK, `patient_id` FK, `uploaded_by` FK, `document_type`, `storage_key` UNIQUE, `mime_type`, `sha256_checksum`, `size_bytes`, `visibility_scope`)

### 2.3 Appointments & Hospital Operations
- `appointments` (`id` UUID PK, `hospital_id` FK, `patient_id` FK, `doctor_id` FK, `scheduled_start`, `scheduled_end`, `status`, `reason`, `created_by` FK)
  - **Concurrency Guard:** PostgreSQL `EXCLUDE USING gist (doctor_id WITH =, tstzrange(scheduled_start, scheduled_end) WITH &&) WHERE (status NOT IN ('cancelled', 'no_show'))` prevents overlapping bookings at the DB layer.
- `queue_entries` (`id` UUID PK, `hospital_id` FK, `appointment_id` FK, `doctor_id` FK, `queue_date`, `token_number`, `status`, `checked_in_at`) — UNIQUE `(doctor_id, queue_date, token_number)`.
- `wards` & `rooms` & `beds` (`beds`: `id` UUID PK, `ward_id` FK, `room_id` FK, `bed_code` UNIQUE per ward, `status` `available|occupied|maintenance`)
- `admissions` (`id` UUID PK, `patient_id` FK, `admitting_doctor_id` FK, `admitted_at`, `discharged_at`, `status`, `discharge_summary_id`)
- `bed_assignments` (`id` UUID PK, `admission_id` FK, `bed_id` FK, `assigned_at`, `released_at`, `assigned_by` FK)
  - **Concurrency Guard:** Partial unique index `CREATE UNIQUE INDEX uq_active_bed_assignment ON bed_assignments(bed_id) WHERE released_at IS NULL` guarantees a bed cannot be concurrently allocated twice.
- `transfers` & `discharges` & `surgeries` (`surgeries`: `id` UUID PK, `patient_id` FK, `admission_id` FK, `lead_surgeon_id` FK, `procedure_name`, `snomed_code`, `performed_at`, `post_op_notes`)

### 2.4 Medical AI (Brain Tumour Lab)
- `model_registry` (`id` UUID PK, `slug` UNIQUE, `display_name`, `clinical_task`, `framework`, `provenance`, `limitations`)
- `model_versions` (`id` UUID PK, `model_id` FK, `version`, `artifact_format`, `input_width`, `input_height`, `class_mapping` JSONB, `preprocessing_config` JSONB, `evaluation_metadata` JSONB, `sha256_checksum`, `status` `active|deprecated|disabled`)
- `imaging_studies` (`id` UUID PK, `patient_id` FK, `ordered_by` FK, `modality`, `body_part`, `study_date`, `clinical_indication`, `status`)
- `imaging_files` (`id` UUID PK, `study_id` FK, `storage_key` UNIQUE, `mime_type`, `file_size`, `sha256_checksum`, `width`, `height`, `uploaded_by` FK)
- `inference_jobs` (`id` UUID PK, `study_id` FK, `file_id` FK, `model_version_id` FK, `requested_by` FK, `status` `pending|processing|completed|failed|cancelled|awaiting_review|reviewed`, `started_at`, `completed_at`, `error_message`, `idempotency_key` UNIQUE)
- `model_predictions` (`id` UUID PK, `job_id` FK UNIQUE, `predicted_class`, `probabilities` JSONB, `uncertainty_note`, `explainability_storage_key` NULLABLE, `disclaimer_text`, `created_at`)
- `prediction_reviews` (`id` UUID PK, `prediction_id` FK, `reviewer_doctor_id` FK, `decision` `approved|disagreed|needs_further_study`, `review_notes`, `released_to_patient` BOOLEAN DEFAULT FALSE, `reviewed_at`)

### 2.5 Recovery & Smart Care
- `recovery_programmes` (`id` UUID PK, `patient_id` FK, `surgery_id` FK NULLABLE, `assigned_doctor_id` FK, `protocol_name`, `start_date`, `expected_end_date`, `checkin_frequency_hours`, `status`)
- `recovery_checkins` (`id` UUID PK, `programme_id` FK, `patient_id` FK, `pain_score` 0–10, `fatigue_score`, `sleep_quality`, `appetite_status`, `mobility_status`, `wound_status`, `wound_photo_key`, `notes`, `measured_at`, `submitted_at`, `source_type` `patient_manual|device_import`)
- `vital_measurements` (`id` UUID PK, `checkin_id` FK NULLABLE, `patient_id` FK, `vital_type` `temperature|bp_systolic|bp_diastolic|heart_rate|spo2`, `value_numeric`, `unit`, `measured_at`, `submitted_at`, `source_type`)
- `symptom_reports` & `recovery_assessments` (linked to `checkin_id` and `programme_id`, explicitly tagging `is_synthetic_demo` / `source_engine`)
- `care_plans` & `care_plan_versions` (`care_plans`: `id` UUID PK, `patient_id` FK, `programme_id` FK, `author_doctor_id` FK, `status` `draft|approved|archived`, `approved_at`, `current_version`)
- `care_tasks` & `task_completions` (`care_tasks`: `task_type` `medication|wound|diet|activity|exercise|rest|followup`, `title_i18n` JSONB, `instructions_i18n` JSONB, `schedule_cron`)
- `medication_schedules` & `medication_adherence` (`scheduled_for`, `status` `taken|missed|delayed`, `recorded_at`)

### 2.6 Automation & Clinical Escalation
- `automation_rules` (`id` UUID PK, `hospital_id` FK, `rule_type`, `clinician_approved_by` FK, `config` JSONB, `is_active`)
- `scheduled_jobs` (`id` UUID PK, `job_type`, `payload` JSONB, `run_at`, `status`, `idempotency_key` UNIQUE, `attempts`)
- `notifications` (`id` UUID PK, `user_id` FK, `channel` `in_app|email|sms|whatsapp`, `locale`, `title`, `body`, `contains_phi` BOOLEAN, `status`, `read_at`)
- `notification_preferences` & `delivery_attempts` (`provider_response`, `attempt_number`, `status`, `attempted_at`)
- `clinical_alerts` (`id` UUID PK, `patient_id` FK, `programme_id` FK, `rule_id` FK, `severity` `low|medium|high|critical`, `trigger_summary`, `status` `open|acknowledged|escalated|resolved`, `assigned_doctor_id` FK, `created_at`)
- `alert_acknowledgements` & `alert_escalations` (`actor_id` FK, `action_notes`, `acted_at`)

### 2.7 Financial & Governance
- `invoices` (`id` UUID PK, `hospital_id` FK, `patient_id` FK, `invoice_number` UNIQUE, `status` `draft|issued|partial|paid|void`, `subtotal`, `tax_amount`, `total_amount` `NUMERIC(12,2)`)
- `invoice_items` (`id` UUID PK, `invoice_id` FK, `service_type`, `description`, `quantity`, `unit_price`, `line_total` `NUMERIC(12,2)`)
- `payments` (`id` UUID PK, `invoice_id` FK, `amount` `NUMERIC(12,2)`, `payment_method`, `reference_no`, `recorded_by` FK, `paid_at`)
- `consent_records` (`id` UUID PK, `patient_id` FK, `purpose`, `granted` BOOLEAN, `granted_at`, `revoked_at`, `scope` JSONB)
- `audit_logs` & `access_logs` (`id` BIGSERIAL PK, `trace_id`, `actor_user_id` FK, `actor_role`, `action`, `resource_type`, `resource_id`, `ip_address`, `metadata` JSONB, `created_at`) — *append-only table; no UPDATE/DELETE permissions for application DB user.*

---

## 3. Indexing & Migration Strategy
- **Core Indexes:** Composite indexes on `(patient_id, created_at DESC)`, `(doctor_id, scheduled_start)`, `(status, created_at DESC)` for alert & inference queues, and partial indexes on active bed assignments and unread notifications.
- **Migrations:** All schema changes managed via `alembic revision --autogenerate` + peer-reviewed SQL checks; migrations execute strictly as an atomic pre-start container/CI step (`alembic upgrade head`).
