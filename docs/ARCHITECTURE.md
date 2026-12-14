# CARE-SENSE AI — System Architecture

**Pattern:** Modular Monolith API + Dedicated Background Worker + Isolated ML Inference Service + Decoupled Web Frontend  
**Core Principle:** FastAPI is the single authoritative gatekeeper for all business logic, RBAC, and PostgreSQL state.

---

## 1. High-Level System Architecture

```mermaid
flowchart LR
    User["Users (Admin / Doctor / Receptionist / Patient)"] --> Web["Frontend Web App\n(TypeScript, React, Tailwind, shadcn/ui, i18n)"]
    Web -->|HTTPS REST + HttpOnly Cookie| API["FastAPI Modular Monolith\n(Auth, RBAC, Domain Services, Audit Middleware)"]

    API --> PG[("PostgreSQL 16+\n(Relational Core + Alembic)")]
    API --> Storage[("Private Object Storage\n(MRI Scans, Wound Photos, Docs)")]
    API --> Redis[("Redis\n(Broker, Cache, Rate Limit)")]

    Redis --> Worker["Background Worker\n(Celery / ARQ: Reminders, Escalations, Rules)"]
    Worker --> PG
    Worker --> Notify["Notification Adapters\n(In-App, SMTP, Optional SMS/WhatsApp)"]

    API -->|Internal Auth + Job Dispatch| ML["Isolated ML Inference Service\n(Model Registry, Adapters, Grad-CAM)"]
    Worker --> ML
    ML --> Storage
    ML --> PG

    API -->|Restricted Tool Gateway| Speech["Multilingual Voice & NLU Layer\n(Azure / Bhashini / Local Fallback)"]
```

---

## 2. Architectural Decision Record: Frontend Framework Alignment

| Option | Details | Trade-offs | Recommendation |
| :--- | :--- | :--- | :--- |
| **Option A: Next.js App Router (`apps/web`) — Section 6.1 Spec** | Migrate UI setup into `apps/web` using Next.js App Router + `next-intl` + shadcn/ui + Motion + TanStack Query + TanStack Table + Recharts | Matches Master Spec Section 6.1 & 8 verbatim; provides SSR/RSC cookie forwarding, clean route groups per role (`/(admin)`, `/(doctor)`, `/(receptionist)`, `/(patient)`), and `next-intl` EN/HI/BN routing. Requires reorganizing the initial Vite root into `apps/web`. | **Recommended for Phase 1** (cleanest alignment with Master Spec) |
| **Option B: Retain React + Vite SPA** | Keep current Vite + React 19 + Tailwind v4 root (`src/`) and add React Router + `react-i18next` | Zero scaffold churn right now, fast local HMR, works without Node SSR server, but diverges from Section 6.1 (`Next.js App Router` + `next-intl`) and Section 8 (`apps/web`). | Fallback if user explicitly prefers Vite SPA |

*Note:* Existing `src/lib/motion.ts`, `src/components/ui/*` tokens, and theme definitions transfer cleanly into `apps/web/src/` if Option A is approved at Phase 0 review.

---

## 3. Domain Modules (Modular Monolith Boundaries)

Inside `services/api/app/modules/`, each domain owns its **router → service → repository → schemas** layers, communicating across domains via service interfaces or domain events rather than cross-table SQL spaghetti:

1. **`auth`**: Registration/staff provisioning, Argon2id hashing, secure HttpOnly session tokens, RBAC + resource-level policy dependencies, MFA hooks.
2. **`organization`**: Hospitals, departments, staff profiles, doctor schedules, audit log queries.
3. **`patients`**: Patient identity (MRN), contacts, allergies, medical history, longitudinal EMR timeline, consent records.
4. **`operations`**: Appointments (conflict-checked), waiting queues, wards/rooms/beds (lock-safe allocation), inpatient admissions, transfers, discharges, surgeries/procedures.
5. **`clinical`**: Outpatient encounters, SOAP notes, diagnoses, doctor-approved prescriptions.
6. **`billing`**: Fee schedules, invoices, line items (`NUMERIC(12,2)`), payment records, receipts.
7. **`imaging_ai`**: Private upload validation, imaging studies/files, model registry metadata, async inference job orchestration, prediction review sign-off.
8. **`recovery`**: Recovery programme enrollment, daily patient check-ins, vitals, symptoms, medication adherence, care plans (versioned), daily care tasks.
9. **`intelligence`**: Clinician-configured clinical rules engine, alert generation, alert acknowledgement/escalation/resolution, optional recovery ML interface.
10. **`assistant`**: Multilingual (EN/HI/BN) voice/text orchestration, strict intent schema validation, RBAC-scoped API execution, confirmation state machine, emergency keyword bypass.
11. **`automation`**: Scheduled jobs, notification preferences, idempotent delivery attempts, retry policies.
12. **`analytics` & `interop`**: Role-scoped aggregate queries + HL7 FHIR R4 / ABDM resource mappers.

---

## 4. Proposed Repository Structure

```text
care-sense-ai/
├── apps/
│   └── web/                      # Next.js App Router (EN/HI/BN via next-intl)
│       ├── src/
│       │   ├── app/[locale]/     # (auth), (admin), (doctor), (receptionist), (patient)
│       │   ├── components/       # ui/, layout/, clinical/, charts/, shared/
│       │   ├── features/         # Domain-colocated UI modules
│       │   ├── hooks/
│       │   ├── lib/              # Design tokens, motion, formatting, i18n helpers
│       │   ├── services/         # Generated OpenAPI TypeScript client + TanStack Query hooks
│       │   └── schemas/          # Shared Zod validation schemas
│       ├── messages/             # en.json, hi.json, bn.json
│       └── tests/                # Vitest + RTL + axe + Playwright
├── services/
│   ├── api/                      # FastAPI modular monolith
│   │   ├── app/
│   │   │   ├── core/             # Config, security, DB session, logging, RBAC deps
│   │   │   ├── modules/          # 12 domain modules listed above
│   │   │   ├── models/           # SQLAlchemy 2.0 mapped models
│   │   │   ├── middleware/       # Trace ID, security headers, rate limit, audit
│   │   │   └── integrations/     # S3 storage, speech providers, email/SMS adapters
│   │   ├── migrations/           # Alembic migrations
│   │   └── tests/                # Pytest + HTTPX + negative security tests
│   ├── ml/                       # Isolated Brain Tumour & Recovery ML service
│   │   ├── adapters/             # BaseModelAdapter + Keras/PyTorch/ONNX/Sklearn adapters
│   │   ├── preprocessing/        # Verified model-specific transforms
│   │   ├── inference/            # Inference runner + Grad-CAM (when supported)
│   │   └── tests/
│   └── worker/                   # Celery / ARQ async jobs & scheduled reminders
├── packages/
│   └── shared-config/            # Shared lint/TS/OpenAPI scripts
├── infrastructure/               # Dockerfiles, Nginx/Caddy, S3/MinIO init
├── docs/                         # Phase 0–11 documentation deliverables
├── .github/workflows/            # CI (typecheck, lint, pytest, vitest, playwright, security)
└── docker-compose.yml            # PostgreSQL, Redis, MinIO, API, Worker, ML, Web
```

---

## 5. Key Data Flows & Interoperability

1. **Discharge → Recovery Flow:** Doctor finalizes discharge summary (`operations`) → triggers `recovery` enrollment + `care_plan` activation → seeds `automation` reminder schedules for medications, daily check-ins, and follow-ups.
2. **Check-in → Alert Escalation Flow:** Patient submits daily check-in (`recovery`) with `measured_at` and `submitted_at` → `intelligence` rules engine evaluates clinician-approved thresholds and missed-check-in schedules → creates `clinical_alert` → notifies assigned clinician (`automation`) → Doctor acknowledges and adjusts care plan.
3. **MRI → Clinical Review Flow:** Doctor uploads MRI (`imaging_ai`) → magic-byte/size validation → private object storage → async `inference_job` sent to `services/ml` → stored as `AWAITING_REVIEW` with preliminary banner → Doctor approves/disagrees → only clinician-reviewed report becomes visible to Patient.
4. **FHIR R4 / ABDM Readiness:** Internal relational entities include code-mapping hooks (`snomed_code`, `loinc_code`, `icd10_code`, `abha_id_hash/masked`) and an explicit `consent_records` table so `interop` exporters can emit FHIR R4 `Patient`, `Encounter`, `Observation`, `MedicationRequest`, and `DiagnosticReport` bundles in Phase 9.
