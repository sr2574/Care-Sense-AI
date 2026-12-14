# CARE-SENSE AI — Deployment & Demonstration Guide

## 1. Docker Compose Deployment (PostgreSQL + Redis + MinIO + API + Worker + ML + Web)
1. Copy `.env.example` to `.env` and populate strong random `SESSION_SECRET_PEPPER`, PostgreSQL credentials, and S3 keys.
2. Start infrastructure & services:
   ```bash
   docker compose up --build -d
   ```
3. Run Alembic migrations and optional synthetic demo seed:
   ```bash
   docker compose exec api alembic upgrade head
   docker compose exec api python -m app.seed
   ```

## 2. Demonstration User Journeys (Login-Free Open Workspace Mode)
Open **http://localhost:3000** and explore all 4 role portals directly:
- **Journey A — Hospital Operations (`/en/receptionist` → `/en/doctor`):** Register a patient (auto MRN), book an appointment (test `409` overlap guard), issue a queue token, inspect ward/bed availability, record an encounter/prescription, and record a payment.
- **Journey B — Surgical Recovery (`/en/patient` → `/en/doctor`):** Submit a daily recovery check-in (`pain >= 7` or `temp > 38.0°C`) in the Patient Portal → observe clinician-configured Rules Engine alerts & vital chart in the Doctor Recovery Command Centre → acknowledge/resolve the alert.
- **Journey C — Brain Tumour AI Lab (`/en/doctor`):** Upload a 2D PNG/JPEG MRI slice into private storage, inspect the honest `blocked_missing_artifact` model registry status, and review the mandatory preliminary disclaimer.
- **Journey D — Multilingual Assistant (`/en/patient`):** Switch to English, हिन्दी, or বাংলা; test appointment/task queries, emergency bypass (`112 / 108`), prescription-change refusal, and confirmation-gated symptom logging.
- **Journey E — Automation & FHIR (`/en/admin` & `/en/doctor`):** Trigger `Run Due Check-In Reminders` in Admin Portal (creating in-app notifications with idempotency) and preview a valid **HL7 FHIR R4 Bundle** in Doctor Portal.
