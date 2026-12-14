# CARE-SENSE AI — Deployment Guide (Render & Vercel)

---

## Option 1: Render (Native Node + Python — Free Tier Ready)

### A. 1-Click Blueprint (`render.yaml`)
1. In Render Dashboard, click **New → Blueprint**.
2. Select your `Care-Sense-AI` repository (`main` branch).
3. Render automatically creates from [render.yaml](../render.yaml):
   - **`care-sense-ml`** (`Python 3`, `services/ml`)
   - **`care-sense-api`** (`Python 3`, `services/api`, auto-linked to `ML_SERVICE_URL`)
   - **`care-sense-web`** (`Node`, `apps/web`, auto-linked to `API_URL` via runtime `/api/[...path]` proxy)

### B. Manual `New Web Service` Setup (Free Tier)
Deploy **`care-sense-api`** first, then **`care-sense-web`** (and optionally **`care-sense-ml`**):

| Field | Backend API (`care-sense-api`) | Frontend Web (`care-sense-web`) | ML Service (`care-sense-ml`, optional) |
| --- | --- | --- | --- |
| **Language** | `Python 3` | `Node` | `Python 3` |
| **Branch** | `main` | `main` | `main` |
| **Root Directory** | `services/api` | `apps/web` | `services/ml` |
| **Build Command** | `pip install --upgrade pip && pip install .` | `rm -rf node_modules package-lock.json ../../node_modules ../../package-lock.json && npm install --include=optional --no-audit --no-fund && npm run build` | `pip install --upgrade pip && pip install .` |
| **Start Command** | `alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT` | `npm start` | `uvicorn main:app --host 0.0.0.0 --port $PORT` |
| **Compute** | Free (`512 MB RAM`) | Free (`512 MB RAM`) | Free (`512 MB RAM`) |
| **Env Vars** | `PYTHON_VERSION=3.12.8`, `ENVIRONMENT=production`, `SESSION_SECRET_PEPPER=<32+ chars>`, `COOKIE_SECURE=true`, `AUTO_SEED_DEMO=true` | `NODE_VERSION=22`, `NODE_OPTIONS=--max-old-space-size=384`, `API_URL=https://<your-api-service>.onrender.com` | `PYTHON_VERSION=3.12.8` |

---

## Option 2: Vercel Services (`vercel.json`)

CARE-SENSE AI also includes [vercel.json](../vercel.json) for Vercel Services (`web`, `api`, `ml`, `worker`).
- `services/ml` omits PyTorch on Vercel to stay within Vercel's 500 MB Python Lambda limit (`blocked_missing_artifact` unless an external PyTorch/ONNX inference host is attached).
- Set `ENVIRONMENT=production`, `SESSION_SECRET_PEPPER` (≥32 chars), `DATABASE_URL` (PostgreSQL), and `COOKIE_SECURE=true` in Vercel Environment Variables.
