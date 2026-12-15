<div align="center">
  <img src="apps/web/public/brand/caresense-mark.png" alt="CARE-SENSE AI Logo" width="96" height="96" />

  <h1>CARE-SENSE AI</h1>
  <p><strong>AI-Powered Hospital Operating System, Brain Tumour Decision-Support Lab &amp; Continuous Post-Operative Recovery Ecosystem</strong></p>

  <p>
    <img src="https://img.shields.io/badge/Next.js-16.5.1-000000?style=flat-square&logo=next.js" alt="Next.js 16.5.1" />
    <img src="https://img.shields.io/badge/React-19.3.1-149ECA?style=flat-square&logo=react" alt="React 19.3.1" />
    <img src="https://img.shields.io/badge/FastAPI-0.168-009688?style=flat-square&logo=fastapi" alt="FastAPI" />
    <img src="https://img.shields.io/badge/PyTorch-EfficientNet--B3%20%2B%20UNet-EE4C2C?style=flat-square&logo=pytorch" alt="PyTorch" />
    <img src="https://img.shields.io/badge/ML%20Runtime-Modal%20Serverless-7C3AED?style=flat-square" alt="Modal Serverless" />
    <img src="https://img.shields.io/badge/Mobile-Installable%20PWA-0D9488?style=flat-square" alt="Installable PWA" />
    <img src="https://img.shields.io/badge/Locales-EN%20%7C%20HI%20%7C%20BN-1E293B?style=flat-square" alt="EN HI BN" />
  </p>

  <p>
    <a href="#-screenshots">Screenshots</a> ·
    <a href="#-what-it-does">What It Does</a> ·
    <a href="#-tech-stack">Tech Stack</a> ·
    <a href="#-system-architecture--workflows">Workflows</a> ·
    <a href="#-mobile-application-pwa">Mobile PWA</a> ·
    <a href="#-local-development-setup">Local Setup</a> ·
    <a href="#-production-deployment-modal--render">Deployment</a>
  </p>
</div>

> **Clinical & Research Notice:** CARE-SENSE AI is a research and software demonstration platform. It is **not** a clinically validated medical device and must not be used for autonomous clinical diagnosis or treatment. All AI outputs require qualified clinician review before patient release.

---

## 🌟 What It Does

**CARE-SENSE AI** unifies hospital administration, longitudinal electronic medical records (EMR), neuro-imaging AI decision support, post-operative home recovery monitoring, and a multilingual patient care assistant inside one role-isolated platform:

| Domain / Portal | Route | Core Capabilities |
| :--- | :--- | :--- |
| **Doctor Workspace** | `/en/doctor` | Longitudinal patient EMR, SOAP consultation notes, ICD-10 diagnoses, prescriptions, **Brain Tumour MRI AI Lab** (upload, EfficientNet-B3 + U-Net inference, Gemini clinical commentary, clinician sign-off & release gate), and **Recovery Command Centre** (acknowledge/escalate/resolve alerts, versioned care plans). |
| **Patient Portal** | `/en/patient` | Post-operative daily check-ins (explicit pain, fatigue, temperature, SpO2, wound status — never defaults missing data to normal), doctor-approved care plans & multilingual daily tasks, released MRI reports, and **Multilingual Voice/Text Assistant** (`EN`, `HI`, `BN`) with `112/108` emergency bypass. |
| **Receptionist Desk** | `/en/receptionist` | Patient MRN registration, conflict-free appointment scheduling (`409` double-booking guard), OPD queue management, concurrency-safe ward/bed admissions & discharges, and Decimal-exact invoicing/payments. |
| **Hospital Admin** | `/en/admin` | Department & staff governance, live DB-driven 6-chart **Analytics Suite**, healthcare automation job runner (`AutomationJobLog`), HL7 FHIR R4 Bundle exporter (`/interop/fhir/patient/{id}/bundle`), and RBAC audit logs. |

> **Open Workspace Mode:** Direct portal entry across all 4 roles without a blocking login gate for rapid clinical walkthroughs, while backend FastAPI endpoints enforce strict `X-CareSense-Role` and hospital-scoped RBAC boundaries.

---

## 📸 Screenshots

### Landing Page & Interactive 3D Allen Human Brain Atlas
> Features smooth viewport-gated 3D WebGL rendering (283 anatomical structures, CC BY 4.0), Ghost Cortex toggle, region filtering, and one-click PWA **Install** button.

![CARE-SENSE AI Landing Hero](docs/screenshots/landing-hero.png)

<details>
<summary><strong>View More Landing Sections (Core Features, Differentiators &amp; Footer)</strong></summary>

| Core Features &amp; Differentiators | Footer &amp; PWA Install |
| :---: | :---: |
| ![Core Features](docs/screenshots/landing-features.png) | ![Footer & Install App](docs/screenshots/landing-footer.png) |

</details>

---

### Doctor Workspace & Brain Tumour MRI AI Lab
> Clinicians inspect longitudinal patient records, explore the 3D anatomical reference atlas, upload 2D PNG/JPEG MRI slices, run Modal-hosted PyTorch inference, and approve findings before patient release.

| Doctor Workspace Overview | Brain Tumour MRI AI Lab |
| :---: | :---: |
| ![Doctor Workspace](docs/screenshots/doctor-workspace.png) | ![Brain Tumour MRI AI Lab](docs/screenshots/mri-lab.png) |

---

### Mobile Application (Responsive Phone View & PWA)
> Production mobile app bar with slide-over menu drawer for instant **Workspace Domain** switching (`Doctor`, `Patient`, `Receptionist`, `Admin`), language switching, theme toggling, and home-screen installation.

| Mobile Landing (`390×844`) | Mobile Patient Portal (`390×844`) |
| :---: | :---: |
| <img src="docs/screenshots/mobile-landing.png" alt="Mobile Landing View" width="300" /> | <img src="docs/screenshots/mobile-patient.png" alt="Mobile Patient Portal" width="300" /> |

---

## 🧱 Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend (`apps/web`)** | Next.js `16.5.1` (App Router, Turbopack), React `19.3.1`, TypeScript (strict), Tailwind CSS v4, `shadcn/ui` (`@base-ui/react`), `next-intl` (`en`, `hi`, `bn`), TanStack Query v5, TanStack Table v9, Recharts, Motion, GSAP 3, Three.js (`@react-three/fiber`, `@react-three/drei`) |
| **Backend API (`services/api`)** | FastAPI `0.168+`, Pydantic v2, SQLAlchemy `2.1+` (async), Alembic `1.20+`, PostgreSQL 16+ (`asyncpg`) with zero-Docker async SQLite (`aiosqlite`) fallback, Pillow (magic-byte & decompression-bomb upload safety), HTTPX |
| **ML Inference (`services/ml`)** | Modal Serverless (`modal>=1.0.0`, 2 GB RAM, 1 CPU, scale-to-zero, Proxy Auth), PyTorch CPU (`EfficientNet-B3` 4-class TTA classifier + `2D U-Net` `base=24` lesion segmentation), FastAPI `/health`, `/ready`, `/predict`, SHA-256 artifact verification, Gemini multimodal clinical commentary (`GEMINI_API_KEY`) |
| **Background Worker (`services/worker`)** | Celery + Redis task skeleton for scheduled missed-check-in alerts & automation jobs (`AutomationJobLog`) |
| **Testing & Quality** | Vitest + React Testing Library + `vitest-axe` (WCAG accessibility), `tsc --noEmit`, ESLint, Pytest + `pytest-asyncio` + HTTPX, Ruff (lint + SAST) |

---

## 🔄 System Architecture & Workflows

```mermaid
flowchart LR
    Mobile["Mobile PWA / Browser<br/>(Next.js 16 · EN/HI/BN)"] -->|"Same-origin /api/v1"| Proxy["Next.js Runtime Proxy<br/>/api/[...path]"]
    Proxy -->|"X-CareSense-Role"| API["FastAPI Backend<br/>(services/api)"]
    API -->|"Async SQLAlchemy"| DB[("PostgreSQL / SQLite")]
    API -->|"Modal-Key + Modal-Secret<br/>Cold-start retry"| ModalML["Modal Serverless ML<br/>(EfficientNet-B3 + 2D U-Net)"]
    ModalML -->|"Mounted /vol/artifacts"| Vol[("Modal Volume<br/>caresense-ml-artifacts")]
    API -->|"Optional Multimodal Eval"| Gemini["Gemini API"]
    Worker["Celery Worker<br/>(services/worker)"] -->|"Run-due trigger"| API
```

### Key Clinical & Engineering Workflows

1. **Brain Tumour MRI Decision-Support Workflow**:
   - Doctor uploads a 2D MRI slice (`PNG` or `JPEG`, ≤ 10 MB, ≤ 25 MP) in `/doctor/mri-lab`.
   - `services/api` validates magic bytes & Pillow integrity, stores the private file with SHA-256 checksum, and dispatches the image in-memory to **Modal** (`POST /predict`) using `Modal-Key` and `Modal-Secret` proxy authentication headers and automatic cold-start retry backoff.
   - **Modal (`services/ml/modal_app.py`)** runs 4-view TTA classification (`glioma`, `meningioma`, `no_tumor`, `pituitary`) + 2D U-Net lesion segmentation (`threshold = 0.35`), returning probabilities, area/volume estimates, conflict flags (when U-Net detects a lesion on plain-T1 while classifier leans `no_tumor`), and a red heatmap overlay PNG—without storing or logging raw medical images inside the ML container.
   - Optional **Gemini API** evaluation enriches the clinician summary; findings remain gated behind mandatory **Clinician Review** (`approved` / `disagreed` / `needs_further_study`) before patient release.
2. **Post-Operative Recovery & Deterministic Rules Workflow**:
   - Patients submit daily check-ins (pain `0–10`, fatigue, temperature, SpO2, wound status, medication adherence).
   - Clinician-approved rules (`pain_score >= 7`, `temperature_c > 38.0`, `spo2_percent < 94.0`, missed medication) trigger transparent clinical alerts for doctor triage.
3. **Multilingual Voice & Text Assistant Workflow**:
   - Supports English, Hindi (`हिन्दी`), and Bengali (`বাংলা`) via Web Speech API + editable transcript + text fallback.
   - Emergency keywords immediately trigger `112 / 108` emergency bypass; autonomous prescription/diagnosis changes are refused; symptom check-ins require explicit user confirmation before writing to the DB.

---

## 📱 Mobile Application (PWA)

CARE-SENSE AI is installable directly onto **Android**, **iOS**, and **Desktop** devices as a Progressive Web App:

- **Web App Manifest** ([manifest.ts](apps/web/src/app/manifest.ts)): Served at `/manifest.webmanifest` with `display: "standalone"`, custom CARE-SENSE AI icons (`192x192`, `512x512`, `maskable`, `180x180` Apple Touch Icon), and home-screen portal shortcuts.
- **Privacy-First Service Worker** ([sw.js](apps/web/public/sw.js) + [offline.html](apps/web/public/offline.html)): Caches static shell assets (`/_next/static/`, `/icons/`, `/offline.html`) for fast mobile loads while **explicitly never caching `/api/` clinical or imaging responses**.
- **Mobile-First Navigation**:
  - Single-row mobile app bar (`apps/web/src/components/layout/app-shell.tsx`) with slide-over drawer for **Workspace Domain switching**, **Language (`EN/HI/BN`)**, **Theme**, **Install App**, and **Emergency Help**.
  - Landing navbar & footer include dedicated **Install** / **Install App** buttons ([pwa-install-button.tsx](apps/web/src/components/pwa-install-button.tsx)).

---

## 📁 Repository Structure

```text
Care-Sense-AI/
├── apps/
│   └── web/                    # Next.js 16 App Router PWA (EN/HI/BN) + Vitest + Dockerfile
│       ├── public/
│       │   ├── brand/          # CARE-SENSE AI logo & emblem marks
│       │   ├── icons/          # PWA icons (192, 512, maskable, apple-touch-icon)
│       │   ├── models/         # Allen Human Reference Brain Atlas (brain.glb, CC BY 4.0)
│       │   ├── offline.html    # Offline fallback page
│       │   └── sw.js           # Service worker (static assets only, zero PHI caching)
│       └── src/                # App routes, components, features, i18n, runtime API proxy
├── services/
│   ├── api/                    # FastAPI modular monolith + Alembic + Pytest + Ruff
│   ├── ml/                     # PyTorch Brain Tumour ML service + Modal deployment (modal_app.py)
│   └── worker/                 # Celery + Redis automation worker
├── docs/
│   ├── screenshots/            # Live desktop & mobile screenshots
│   ├── DEPLOYMENT.md           # Step-by-step Modal + Render + Vercel deployment guide
│   └── ...                     # Architecture, Schema, RBAC, Clinical Safety & Audit docs
├── .env.example                # Environment variable template
├── docker-compose.yml          # Full container stack (Postgres, Redis, MinIO, API, Worker, ML, Web)
├── render.yaml                 # Render Blueprint (care-sense-api + care-sense-web)
└── Makefile                    # Standard developer commands
```

---

## 💻 Local Development Setup

### Prerequisites
- **Node.js** `>= 20` (`v22` recommended)
- **Python** `>= 3.12` (`uv` or `venv`)

### 1. Install Dependencies
```powershell
# Frontend workspace
npm install --include=optional

# Backend API
python -m venv services/api/.venv
services/api/.venv/Scripts/pip install -e "services/api[dev]"

# ML Service (slim or with PyTorch CPU + Modal)
python -m venv services/ml/.venv
services/ml/.venv/Scripts/pip install --extra-index-url https://download.pytorch.org/whl/cpu -e "services/ml[pytorch,modal,dev]"
```

### 2. Run Database Migrations & Seed Demo Data
```powershell
cd services/api
.\.venv\Scripts\alembic.exe upgrade head
.\.venv\Scripts\python.exe -m app.seed
```

### 3. Start Services Locally
Run in separate terminals:
```powershell
# Terminal 1 — ML Service (port 8001)
cd services/ml
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8001

# Terminal 2 — FastAPI Backend (port 8000, SQLite fallback)
cd services/api
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload

# Terminal 3 — Next.js Frontend (port 3000)
cd apps/web
npm run dev
```
Open **http://localhost:3000** (or directly `/en/doctor`, `/en/patient`, `/en/receptionist`, `/en/admin`).

---

## ☁️ Production Deployment (Modal + Render)

Render's free tier (512 MB RAM) cannot hold PyTorch + EfficientNet-B3 + 2D U-Net weights, so the **ML service deploys independently on Modal** (`2 GB RAM`, `1 CPU`, scale-to-zero, Proxy Auth) while **API & Web** run on **Render** (or Vercel).

```powershell
# 1. Authenticate Modal
services\ml\.venv\Scripts\modal.exe setup

# 2. Sync & SHA-256 verify trained weights into Modal Volume
services\ml\.venv\Scripts\modal.exe run services/ml/modal_app.py --from-drive

# 3. Deploy Modal ML service & create proxy auth tokens
services\ml\.venv\Scripts\modal.exe deploy services/ml/modal_app.py
services\ml\.venv\Scripts\modal.exe workspace proxy-tokens create
```
Then set `ML_SERVICE_URL`, `ML_MODAL_KEY`, and `ML_MODAL_SECRET` in Render's `care-sense-api` environment. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for the complete step-by-step guide and full environment variable reference.

---

## ✅ Verification Commands

| Workspace | Command |
| :--- | :--- |
| **Frontend (`apps/web`)** | `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` |
| **Backend (`services/api`)** | `ruff check app tests`, `pytest -v` |
| **ML Service (`services/ml`)** | `pytest -v` |

---

## 📚 Key Documentation

- [DEPLOYMENT.md](docs/DEPLOYMENT.md) — Modal ML + Render + Vercel deployment guide
- [ARCHITECTURE.md](docs/ARCHITECTURE.md) — Modular monolith & service boundaries
- [DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md) — Longitudinal EMR, Recovery & Imaging schema
- [ROLE_PERMISSION_MATRIX.md](docs/ROLE_PERMISSION_MATRIX.md) — RBAC rules across all 4 portals
- [CLINICAL_SAFETY.md](docs/CLINICAL_SAFETY.md) — AI guardrails, disclaimers & clinician sign-off
- [MODEL_CARDS.md](docs/MODEL_CARDS.md) — EfficientNet-B3 + 2D U-Net metrics & known limitations
- [SECURITY_AUDIT.md](docs/SECURITY_AUDIT.md) · [ACCESSIBILITY_AUDIT.md](docs/ACCESSIBILITY_AUDIT.md) · [TESTING_REPORT.md](docs/TESTING_REPORT.md)
