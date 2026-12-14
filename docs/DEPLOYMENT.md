# CARE-SENSE AI — Production Deployment Guide

CARE-SENSE AI consists of a Next.js frontend (`apps/web`) and three Python backend services (`services/api`, `services/ml`, `services/worker`) backed by PostgreSQL, Redis, and S3-compatible object storage (MinIO).

---

## Option 1: Full-Stack Deployment via Docker Compose (Single VM / Cloud Host)

All services include multi-stage / slim non-root Dockerfiles and health checks.

1. Copy the environment template and set real production secrets:
   ```bash
   cp .env.example .env
   ```
   Update `.env`:
   - `ENVIRONMENT=production`
   - `SESSION_SECRET_PEPPER` (at least 32 random characters)
   - `POSTGRES_PASSWORD`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`
   - `CORS_ORIGINS=["https://your-domain.com"]`
   - `COOKIE_SECURE=true`

2. Build and start the stack:
   ```bash
   docker compose up --build -d
   ```

3. Seed demo data (optional, for evaluation environments):
   ```bash
   docker compose exec api python -m app.seed
   ```

---

## Option 2: Vercel (`apps/web`) + Managed Backend (`services/api`, `services/ml`, `services/worker`)

### 1. Deploy Backend Services (`api`, `ml`, `worker`)
Deploy `services/api`, `services/ml`, and `services/worker` on any Docker-compatible host (Render, Railway, Fly.io, AWS ECS, or a VPS) using their respective `Dockerfile`s:
- **`services/api/Dockerfile`**: Automatically runs `alembic upgrade head` on startup and binds `0.0.0.0:$PORT` (default `8000`).
- **`services/ml/Dockerfile`**: Serves `/health` on `0.0.0.0:$PORT` (default `8001`).
- **`services/worker/Dockerfile`**: Runs the Celery worker connected to `REDIS_URL`.

### 2. Deploy Frontend on Vercel (`apps/web`)
1. Import the repository in Vercel.
2. Under **Root Directory**, select **`apps/web`** (this uses `apps/web/vercel.json` with the native Next.js preset, App Router SSR, and `next-intl` middleware).
3. Add Environment Variables in Vercel:
   - `API_URL` = `https://your-api-domain.com` (recommended — enables same-origin `/api/*` proxy rewrites in `next.config.ts`)
   - or `NEXT_PUBLIC_API_URL` = `https://your-api-domain.com/api/v1` (ensure `CORS_ORIGINS` on the API includes your Vercel domain).
4. Click **Deploy**.
