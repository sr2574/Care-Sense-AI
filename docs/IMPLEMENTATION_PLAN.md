# CARE-SENSE AI — Phased Implementation Plan & Risk Register

**Execution Rule:** Phases execute sequentially. No phase is marked `Verified` until its security, accessibility, automated test, and acceptance criteria gates pass.

---

## 1. Phase Roadmap & Dependencies

| Phase | Name | Primary Deliverables | Depends On |
| :--- | :--- | :--- | :--- |
| **0** | Research, Requirements & Architecture | `docs/research/market-research.md`, PRD, Architecture, Schema, RBAC, API, ML Strategy, Clinical Safety, Threat Model, Design System, Implementation Plan, Status Tracker | None |
| **1** | Project Foundation & Design System | Monorepo (`apps/web`, `services/api`, `services/worker`, `services/ml`), Docker Compose (Postgres, Redis, MinIO), Auth (Argon2id + HttpOnly cookies + RBAC), Design System tokens, EN/HI/BN i18n shell, Vitest + Pytest + CI | Phase 0 sign-off + Docker/Postgres/Redis availability |
| **2** | Core Hospital Management | Patients (MRN), Doctors, Departments, Appointments (no double-booking), Queues, Encounters, Prescriptions, Admissions/Beds (no concurrent double-assign), Discharges, Billing | Phase 1 |
| **3** | Complete Role-Based Portals | Distinct Admin, Doctor, Receptionist, and mobile-first Patient portals, role dashboards, notification centre, backend permission tests | Phase 2 |
| **4** | Brain Tumour AI Integration | Model Registry, format adapters, private MRI uploads, async inference jobs, Grad-CAM (if supported), mandatory Doctor review workflow & EMR linking | Phase 2 + Supplied trained model artifacts |
| **5** | Post-Operative Recovery Monitoring | Surgery records, recovery enrollment from discharge, daily check-ins, vitals/symptoms, timelines, Doctor Command Centre, Patient Recovery Dashboard | Phase 2 & 3 |
| **6** | Recovery Intelligence & Smart Care | Clinician-configured Rules Engine, alert escalation/resolution, Care Plans + versioning + daily tasks + medication adherence, replaceable ML recovery interface | Phase 5 |
| **7** | Multilingual Voice Assistant | EN/HI/BN assistant UI, speech-to-text / text-to-speech provider abstraction, deterministic tool-calling, transcript edit + confirmation, emergency bypass | Phase 3, 5, 6 |
| **8** | Healthcare Automation | Celery/ARQ scheduled jobs, appointment/medication/check-in/follow-up reminders, missed check-in detection, idempotent delivery logs | Phase 5, 6 |
| **9** | Advanced Analytics & Interoperability | Role analytics dashboards (Recharts + tabular fallback), FHIR R4 / ABDM bundle mappers, optional Orthanc/OHIF evaluation if DICOM supplied | Phase 3–8 |
| **10** | Security, Accessibility, Testing & Perf Hardening | Negative security tests, dependency/secret scans, WCAG 2.2 AA manual + axe audit, query/bundle profiling, full Playwright E2E Journeys A–E | Phase 1–9 |
| **11** | Deployment, Docs & Demonstration | Production Dockerfiles, CI/CD, synthetic seed data & demo accounts, complete `docs/*` sync & README with screenshots | Phase 10 |

---

## 2. Testing Strategy Across Phases

- **Frontend (`apps/web`):** Vitest + React Testing Library (forms, role guards, i18n EN/HI/BN rendering, state views) + `vitest-axe` / `@axe-core/playwright`.
- **Backend (`services/api`):** Pytest + HTTPX async client against real PostgreSQL test DB (transactions, double-booking exclusion, concurrent bed assignment lock, negative BOLA/IDOR & field-leakage tests).
- **ML (`services/ml`):** Adapter unit tests, input validation/corrupt-file tests, checksum validation, and output parity tests against original model scripts when supplied.
- **End-to-End (`Playwright`):** Full 18-step connected demonstration journeys covering Hospital Ops (Journey A), Surgical Recovery (Journey B), Brain Tumour AI (Journey C), Multilingual Assistant (Journey D), and Healthcare Automation (Journey E).

---

## 3. Technical & Clinical Risk Register

| ID | Risk | Impact | Likelihood | Mitigation |
| :--- | :--- | :--- | :--- | :--- |
| TR-01 | Host lacks Docker, PostgreSQL, Redis, Git | High | Confirmed in Phase 0 | Flagged in Phase 0 blockers; install Docker Desktop (or local Postgres/Redis + Git) before Phase 1 backend DB execution |
| TR-02 | Trained Brain Tumour model not yet provided | High | Confirmed in Phase 0 | Build complete registry, upload, async state machine, and adapter interface; isolate live inference behind adapter gate until artifacts arrive |
| TR-03 | Frontend scaffold alignment (Vite vs Next.js App Router) | Medium | Confirmed in Phase 0 | Present explicit ADR in `ARCHITECTURE.md` for user decision before Phase 1 |
| TR-04 | Hindi/Bengali medical voice transcription errors | High | Medium | Editable transcript + mandatory action confirmation + full text fallback + zero prescription/diagnosis authority |
| TR-05 | Concurrent appointment or bed double-booking under load | High | Medium | PostgreSQL `EXCLUDE USING gist` & partial unique index constraints backed by integration concurrency tests |
| TR-06 | Pickle/Joblib unsafe deserialization | Critical | Low–Medium | Isolate model execution in non-privileged `services/ml`, verify SHA-256 checksums, reject untrusted artifacts |

---

## 4. Recommended Phase 1 Implementation Tasks (Pending Approval)

1. Confirm Frontend Choice (**Option A: Next.js App Router in `apps/web`** vs **Option B: React + Vite SPA**) and confirm local Docker/PostgreSQL/Redis setup.
2. Initialize `care-sense-ai` monorepo folders (`apps/web`, `services/api`, `services/worker`, `services/ml`) + `docker-compose.yml` + `.env.example`.
3. Set up PostgreSQL + SQLAlchemy 2.0 + initial Alembic migration (`users`, `roles`, `sessions`, `hospitals`, `departments`, `audit_logs`).
4. Implement Argon2id auth, HttpOnly cookie sessions, RBAC dependencies, and negative auth tests.
5. Configure `next-intl` (EN/HI/BN) + design tokens (`Geist`, `Noto Sans Devanagari`, `Noto Sans Bengali`) + role-aware App Shell + CI pipeline.
