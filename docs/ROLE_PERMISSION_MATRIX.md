# CARE-SENSE AI — Role Permission Matrix & Authorization Policy

**Enforcement Principle:** Deny-by-default on every FastAPI endpoint and service method. Frontend visibility is purely UX convenience and never a security boundary.

---

## 1. Role Definitions & Isolation Boundaries

1. **Hospital Administrator (`admin`):** Operational, staffing, bed capacity, billing oversight, automation rules, model registry governance, and audit trail review. **Explicit Restriction:** Admin role alone does *not* grant unrestricted clinical note, prescription body, or raw MRI viewing privileges unless a break-glass/audit-logged governance action is explicitly authorized.
2. **Doctor (`doctor`):** Clinical care, consultations, diagnoses, prescriptions, surgeries, MRI inference submission & review, recovery programme enrollment, clinical alert review, and care plan approval—scoped strictly to assigned patients, department-shared consults, or on-call escalations.
3. **Receptionist (`receptionist`):** Patient registration/demographics, appointment scheduling, waiting queue management, admission/bed coordination, and billing/receipts. **Explicit Restriction:** Blocked from clinical SOAP notes, diagnoses, MRI images, unreviewed AI findings, and recovery symptom notes.
4. **Patient (`patient`):** Personal health portal—own appointments, approved prescriptions, discharge summaries, recovery check-ins, care tasks, clinician-released reports, and multilingual assistant. **Explicit Restriction:** Strictly isolated to `patient.user_id == current_user.id` (unless an explicit verified `consent_records` representative link exists).

---

## 2. Domain Permission Matrix

Legend: **C** = Create, **R** = Read, **U** = Update, **D** = Soft-Delete/Archive, **A** = Approve/Review, **Own/Assigned** = Resource-scoped check enforced in SQL/service layer, **Denied** = HTTP `403 Forbidden`.

| Domain / Resource | Admin | Doctor | Receptionist | Patient | Backend Enforcement Rule |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Departments & Wards/Beds Config** | C R U D | R | R (Availability) | Denied | Hospital-scoped admin check |
| **Staff & Doctor Accounts / Roles** | C R U D | R (Directory) | R (Availability) | R (Doctor public profile) | Admin cannot forge doctor clinical signatures |
| **Patient Demographics & Contacts** | R (Summary) | R U (Assigned) | C R U | R U (Own limited fields) | Receptionist sees demographics/insurance only |
| **Appointments & Waiting Queue** | R (Analytics) | R U (Own schedule) | C R U (Cancel/Reschedule) | C (Request) R U (Cancel own) | DB exclusion constraint prevents double-booking |
| **Inpatient Admissions & Bed Allocation** | R | C R U (Clinical admit/discharge) | C R U (Bed coordination) | R (Own admission status) | Partial unique index prevents double bed allocation |
| **Outpatient Encounters & Clinical Notes** | Denied (Metadata only) | C R (Assigned; append-only notes) | Denied | R (Approved summary only) | Field-level filtering; clinical notes append-only |
| **Diagnoses & Surgeries** | Denied | C R U (Assigned) | Denied | R (Own confirmed) | Doctor registration verified |
| **Prescriptions** | Denied | C R (Assigned; printable) | Denied | R (Own approved) | AI assistant strictly **Denied** from create/modify |
| **Billing, Invoices & Payments** | R (Oversight) | R (Encounter charges) | C R U (Invoices & Payments) | R (Own invoices/receipts) | No raw card data stored; server-calculated totals |
| **Model Registry & Versions** | C R U (Governance) | R (Active models) | Denied | Denied | Checksum & status validation |
| **MRI Imaging Upload & Inference Jobs** | Denied (Counts only) | C R (Submit & view assigned) | Denied | R (**Only** clinician-released report) | Signed short-lived storage URLs; never public |
| **AI Prediction Clinical Review** | Denied | A (Approve / Disagree) | Denied | Denied | Only `doctor` role can sign off findings |
| **Recovery Programmes & Care Plans** | R (Aggregate counts) | C R U A (Assigned) | Denied | R (Own active plan) | Care plans immutable once approved; new versions created |
| **Daily Recovery Check-Ins & Vitals** | Denied | R (Assigned) | Denied | C R (Own) | Records `measured_at` + `submitted_at` |
| **Clinical Rules & Clinical Alerts** | R (System rules config) | C R U A (Acknowledge / Resolve) | Denied | R (Own urgent guidance only) | Rules require `clinician_approved_by` |
| **Multilingual Voice Assistant** | Denied | R/Invoke (Own clinical scope) | Denied | R/Invoke (Own patient scope) | Tool execution inherits caller's exact RBAC & scope |
| **Audit & Access Logs** | R (Hospital-scoped) | Denied | Denied | R (Own data-access log summary) | Append-only; `UPDATE`/`DELETE` revoked at DB role |

---

## 3. Resource-Level (BOLA / IDOR) Verification Checklist

Every endpoint accepting `{patient_id}`, `{study_id}`, `{checkin_id}`, or `{invoice_id}` must pass a centralized authorization dependency:
1. Verify valid session & active user.
2. Verify role permission for the route action.
3. Verify resource ownership or active care relationship (`doctor_patient_assignments`, active `appointment`, active `admission`, or `recovery_programme.assigned_doctor_id == doctor.id`).
4. Log sensitive clinical reads (`imaging_files`, `clinical_notes`, `model_predictions`) into `access_logs` with `trace_id`.
