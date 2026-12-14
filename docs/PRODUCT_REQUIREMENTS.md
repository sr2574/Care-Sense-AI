# CARE-SENSE AI — Product Requirements Document (PRD)

**Product Name:** CARE-SENSE AI  
**Positioning:** AI-Powered Hospital Operating System and Continuous Patient Care Ecosystem  
**Release Classification:** Research & Demonstration Platform (Not a clinically validated medical device)  
**Primary Market:** Indian Healthcare Institutions (English, Hindi, Bengali)

---

## 1. Executive Concept & Core Mission

CARE-SENSE AI bridges inside-hospital clinical operations with post-discharge home recovery in a single auditable platform:
- **Hospital Operations:** Registration, appointments, waiting queues, outpatient encounters, inpatient admissions/beds, prescriptions, and billing.
- **Medical Imaging Intelligence:** Asynchronous, model-registry-driven Brain Tumour MRI classification with mandatory clinician verification before clinical/patient release.
- **Hospital-to-Home Recovery:** Post-operative programme enrollment, elderly-accessible daily check-ins, clinician-configured rules engine alerts, doctor-approved personalized care plans, automated reminders, and a restricted multilingual (EN/HI/BN) voice & text assistant.

---

## 2. Problem Statement Traceability Matrix

| # | Healthcare Problem | CARE-SENSE AI Solution & Module Mapping |
| :--- | :--- | :--- |
| 1 | Fragmented patient information across departments | Unified longitudinal EMR (`Module 1: HMS`) tying demographics, allergies, encounters, admissions, prescriptions, imaging, and recovery in PostgreSQL |
| 2 | Limited visibility into patient health after discharge | Post-Operative Recovery Programmes & Daily Patient Check-Ins (`Module 3`) seeded directly from inpatient discharge |
| 3 | Delayed identification of post-op complications | Clinician-Configurable Rules Engine (`Module 4`) flagging abnormal vitals, symptom escalation, and missed check-ins into Doctor Recovery Command Centre |
| 4 | Manual recovery monitoring & follow-up processes | Automated scheduling & notification worker (`Module 7`) for check-in, medication, and follow-up reminders |
| 5 | Disconnected medical AI vs. hospital workflows | Integrated Brain Tumour AI Lab (`Module 2`) linked directly to patient studies, async job tracking, and clinician sign-off into the EMR |
| 6 | Poor medication adherence & missed follow-ups | Doctor-approved Care Plans (`Module 5`), daily task checklists, adherence tracking, and multi-channel reminders (`Module 7`) |
| 7 | Language barriers in healthcare tech | Full i18n (`English`, `Hindi`, `Bengali`) across UI + multilingual voice/text assistant (`Module 6`) |
| 8 | Excessive repetitive administrative work | Receptionist queue/appointment/bed/billing workflows + automated discharge-to-recovery transitions (`Modules 1, 7`) |
| 9 | Poor visualization of recovery trends | Accessible Recharts recovery trend visualizations & chronological patient timelines (`Modules 3, 8`) |
| 10 | Disconnected clinical and operational info | Role-specific unified dashboards (`Module 8`) powered by one relational data model |
| 11 | Low accessibility for elderly & non-technical users | Mobile-first Patient Portal (`WCAG 2.2 AA`), large touch targets (`>= 44px`), voice + text alternatives, plain-language instructions |
| 12 | Lack of centralized, auditable clinical review workflows | Immutable audit logs, care-plan versioning, alert acknowledgement/resolution trails, and mandatory AI finding sign-off (`Modules 2, 4, 5`) |

---

## 3. Scope Classification: Mandatory vs. Optional

### 3.1 Mandatory Core Capabilities (Release 1 Scope)
1. **Authentication & RBAC:** 4 distinct roles (`Admin`, `Doctor`, `Receptionist`, `Patient`) with backend resource-level authorization, Argon2id password hashing, and HttpOnly cookie sessions.
2. **Core Hospital Management:** Patients (unique MRN), Doctors, Departments, Appointments (double-booking prevention), Queues, Outpatient Encounters, Prescriptions (doctor-only), Inpatient Admissions/Wards/Beds (concurrency-safe allocation), Discharges, and Billing/Invoices (Decimal currency).
3. **Brain Tumour AI Lab (Architecture + Adapter):** Model Registry, async inference job state machine, secure private MRI image upload (PNG/JPEG), model adapter interface (activating live inference once trained model artifacts are supplied), preliminary disclaimer, and clinician review workflow.
4. **Post-Operative Recovery Monitoring:** Recovery programme enrollment, daily check-ins (vitals, pain, symptoms, adherence, wound notes/authorized photo), chronological timeline, Doctor Recovery Command Centre, and Patient Recovery Dashboard.
5. **Recovery Intelligence & Smart Care:** Clinician-configurable rules engine + alert escalation/resolution + doctor-approved Care Plans with daily tasks & version history.
6. **Multilingual UI & Restricted Voice Assistant:** English, Hindi, and Bengali UI + restricted tool-calling assistant with explicit microphone consent, transcript editing, text fallback, and confirmation prompts.
7. **Healthcare Automation:** Redis + Celery/ARQ worker handling appointment, medication, follow-up, and missed-check-in reminders with idempotency and delivery logs.
8. **Role-Specific Dashboards & Analytics:** Distinct dashboards for Admin, Doctor, Receptionist, and Patient.

### 3.2 Optional / Advanced Capabilities (Gated on External Infrastructure or Assets)
- **Full DICOM / PACS / OHIF / Orthanc Integration:** Deferred unless DICOM studies and Orthanc/GPU container hosting are supplied.
- **ML-Based Recovery Risk Prediction:** Replaceable prediction interface only until real de-identified longitudinal post-op outcome datasets are supplied (synthetic demos must be explicitly labeled).
- **External Cloud Speech (Azure Speech / Bhashini):** Provider abstraction included; requires user API credentials. Browser Web Speech + text fallback available for local demo.
- **External SMS / WhatsApp / Email Delivery:** Provider interfaces + delivery tracking; real dispatch disabled unless provider credentials are configured (no fake external delivery).
- **Staff MFA & ABDM Sandbox Connector:** Schema/extension points designed; full ABHA/HIE-CM integration deferred until sandbox keys and compliance review.

---

## 4. User Personas & Portal Differentiation

1. **Hospital Administrator:** Operational command—hospital KPIs, department/staff setup, bed utilization, financial summaries, automation rules, model registry governance, and audit logs (blocked from unrestricted clinical note snooping without clinical justification).
2. **Doctor:** Clinical & recovery command—schedule, assigned patients, longitudinal EMR, consultations, prescriptions, surgery/discharge, Brain MRI submission & AI review queue, recovery command centre, clinical alerts, and care plan authoring.
3. **Receptionist:** Front-desk operations—patient registration, appointment scheduling/rescheduling, live waiting queue, bed/admission coordination, and billing/receipts (strictly blocked from clinical notes, prescriptions internals, and AI imaging findings).
4. **Patient:** Simple, calm mobile-first care companion—appointments, approved prescriptions & discharge instructions, daily recovery check-ins, today's care tasks, medication reminders, clinician-released reports, and English/Hindi/Bengali voice/text assistant.

---

## 5. Missing Assets & External Dependencies Identified in Phase 0

1. **Trained Brain Tumour Model Artifacts:** No `.h5`, `.keras`, `.pt`, `.pth`, `.onnx`, `.pkl`, or preprocessing scripts exist in the repository yet.
2. **UI Reference Images / Branding Assets:** No Figma exports, screenshots, or logos exist in the repository yet (a provisional clinical design system will be used until supplied).
3. **Host Infrastructure Tools:** `Docker`, `PostgreSQL`, `Redis`, and `Git` are not currently installed on the local Windows PATH (`Python 3.13.14` and `Node v22.16.0` are installed).
4. **External Service Credentials:** No Azure Speech, Bhashini, SMTP, SMS/WhatsApp, or Google Stitch GCP Project ID credentials are configured yet.
5. **De-identified Clinical Recovery Dataset:** Not supplied; recovery risk scoring will rely exclusively on the deterministic clinician-configured rules engine.
