# Contributing to CARE-SENSE AI

Thank you for your interest in contributing to **CARE-SENSE AI**!

> **Clinical & Data Safety Notice:** Never commit real Protected Health Information (PHI), real patient MRI scans, API keys, `.env` secrets, or `.pt` model checkpoints to this repository. Use synthetic demonstration data only.

---

## 1. Repository Workspaces

- `apps/web`: Next.js 16 + React 19 + TypeScript + Tailwind CSS v4 + `next-intl` (`en`, `hi`, `bn`) + Vitest
- `services/api`: FastAPI + SQLAlchemy 2.1 (async) + Alembic + Pytest + Ruff
- `services/ml`: Isolated PyTorch Brain Tumour classifier/segmentation service + Modal deployment (`modal_app.py`)
- `services/worker`: Celery + Redis background task worker

---

## 2. Development Setup

See [README.md](README.md) for full quick-start instructions. Summary:

```powershell
# Frontend
npm install --include=optional

# Backend API
python -m venv services/api/.venv
services/api/.venv/Scripts/pip install -e "services/api[dev]"
cd services/api && .\.venv\Scripts\alembic.exe upgrade head && .\.venv\Scripts\python.exe -m app.seed

# ML Service
python -m venv services/ml/.venv
services/ml/.venv/Scripts/pip install -e "services/ml[dev]"
```

---

## 3. Required Checks Before Opening a Pull Request

Run all checks relevant to the workspace(s) you modified:

- **Frontend (`apps/web`)**:
  - `npm run typecheck`
  - `npm run lint`
  - `npm test`
  - `npm run build`
- **Backend (`services/api`)**:
  - `ruff check app tests`
  - `pytest -v`
- **ML (`services/ml`)**:
  - `pytest -v`

---

## 4. Non-Negotiable Engineering & Clinical Guardrails

1. **No Mocked/Fabricated Clinical AI Predictions:** Never fake tumour predictions, confidence scores, or recovery ML scores when artifacts/datasets are unavailable.
2. **Preserve Clinician-in-the-Loop Gates:** AI MRI outputs must carry the mandatory preliminary disclaimer and remain gated behind doctor review (`released_to_patient`).
3. **Maintain RBAC & Privacy Boundaries:** Never weaken role isolation (`admin`, `doctor`, `receptionist`, `patient`), and never cache `/api/` responses in the PWA service worker.
4. **Accessibility:** Ensure UI changes pass `vitest-axe` with zero violations and preserve `>= 44px` touch targets and `EN / HI / BN` translations.

---

## 5. Pull Request Process

1. Fork or branch from `main` with a clear, focused scope.
2. Write clear commit messages describing *what* changed and *why*.
3. Complete the checklist in [PULL_REQUEST_TEMPLATE.md](.github/PULL_REQUEST_TEMPLATE.md).
