# CARE-SENSE AI

**AI-Powered Hospital Operating System and Continuous Patient Care Ecosystem**

> **Research & Demonstration Notice:** CARE-SENSE AI is a research and software demonstration platform. It is **not** a clinically validated medical device and must not be used for autonomous clinical diagnosis or treatment.

---

## 1. Overview & Differentiators

CARE-SENSE AI unifies hospital administration, longitudinal electronic medical records (EMR), medical imaging AI decision-support interfaces, post-operative home recovery monitoring, doctor-approved care plans, healthcare automation, and a multilingual (English, Hindi, Bengali) care assistant inside one connected platform.

## 2. Technology Stack

- **Frontend (`apps/web`):** Next.js `16.5.1` (App Router), React `19.3.1`, TypeScript (strict), Tailwind CSS v4, `shadcn/ui` (`@base-ui/react`), `next-intl` (`en`, `hi`, `bn`), TanStack Query, TanStack Table, Recharts, Motion (`reducedMotion="user"`), Vitest + RTL + `vitest-axe`.
- **Backend (`services/api`):** FastAPI `0.168.0`, Pydantic v2, SQLAlchemy `2.1.10` (async), Alembic `1.20.1`, PostgreSQL 16+ (with SQLite async fallback for zero-Docker local runs), Pillow (upload safety), Pytest + HTTPX + Ruff.
- **Worker & ML (`services/worker`, `services/ml`):** Celery + Redis task skeleton; isolated model adapter service (`BaseModelAdapter` + `UnconfiguredModelAdapter`).

## 3. Repository Structure

```text
care-sense-ai/
├── .github/
│   └── workflows/ci.yml    # CI pipelines for web, api, ml, and worker
├── apps/
│   └── web/                # Next.js App Router frontend (EN/HI/BN) + Dockerfile
├── services/
│   ├── api/                # FastAPI modular monolith + pyproject.toml + Alembic + Pytest + Dockerfile
│   ├── worker/             # Celery background automation worker + pyproject.toml + Dockerfile
│   └── ml/                 # Isolated Brain Tumour & Recovery ML adapter service + pyproject.toml + Dockerfile
├── docs/                   # Architecture, Schema, RBAC, Safety, Security & Audit docs
├── .editorconfig           # Shared formatting rules across languages
├── .env.example            # Environment variable template (no real secrets)
├── docker-compose.yml      # Postgres, Redis, MinIO, API, Worker, ML, Web
└── Makefile                # Standard developer workflow commands
```

## 4. Quick Start (Local Development)

### Backend (`services/api`)
```powershell
cd services/api
.venv\Scripts\alembic.exe upgrade head
.venv\Scripts\python.exe -m app.seed
.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

### Frontend (`apps/web`)
```powershell
cd apps/web
npm run build
npx next start -H 127.0.0.1 -p 3000
```

Open **http://localhost:3000** — **Open Workspace Mode** lets you enter any of the 4 portals directly (`/en/doctor`, `/en/patient`, `/en/receptionist`, `/en/admin`) with no login screen.

## 5. Verification Commands

- Frontend: `tsc --noEmit`, `npm run lint`, `vitest run`, `npm run build`
- Backend: `ruff check app tests`, `pytest -v`
- ML Service: `pytest -v`

## 6. Key Documentation

- [PRODUCT_REQUIREMENTS.md](docs/PRODUCT_REQUIREMENTS.md)
- [ARCHITECTURE.md](docs/ARCHITECTURE.md)
- [DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md)
- [ROLE_PERMISSION_MATRIX.md](docs/ROLE_PERMISSION_MATRIX.md)
- [CLINICAL_SAFETY.md](docs/CLINICAL_SAFETY.md)
- [MODEL_CARDS.md](docs/MODEL_CARDS.md)
- [SECURITY_AUDIT.md](docs/SECURITY_AUDIT.md)
- [ACCESSIBILITY_AUDIT.md](docs/ACCESSIBILITY_AUDIT.md)
- [TESTING_REPORT.md](docs/TESTING_REPORT.md)
- [DEMO_GUIDE.md](docs/DEMO_GUIDE.md)
- [KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md)
- [PROJECT_STATUS.md](docs/PROJECT_STATUS.md)
