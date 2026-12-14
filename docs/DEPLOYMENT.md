# CARE-SENSE AI — Vercel Services Deployment Guide

CARE-SENSE AI deploys as a single **Vercel Services** project defined in [vercel.json](../vercel.json):

| Service | Root | Runtime / Framework | Visibility | Bindings |
| --- | --- | --- | --- | --- |
| `web` | `apps/web` | Next.js (`16.5.1`) | Public (`/(.*)`) | `API_URL` → `api` |
| `api` | `services/api` | FastAPI (`app/main.py`) | Public (`/api`, `/api/(.*)`) | `ML_SERVICE_URL` → `ml` |
| `ml` | `services/ml` | FastAPI (`main.py`) | Internal only | — |
| `worker` | `services/worker` | Python (`main.py`) | Internal only | `API_URL` → `api` |

## Local Development (`vercel dev`)

Run all services together locally with injected service bindings:

```bash
vercel dev
```

## Production Environment Variables (Vercel Project Settings)

Set these in your Vercel project (**do not** manually set `API_URL` or `ML_SERVICE_URL` — Vercel injects them from `bindings`):

- `ENVIRONMENT=production`
- `SESSION_SECRET_PEPPER` (at least 32 random characters)
- `DATABASE_URL` (PostgreSQL connection string, e.g. Neon/Supabase/Vercel Postgres; without it, `services/api` falls back to ephemeral `/tmp/care_sense_dev.db` SQLite for demo evaluation)
- `COOKIE_SECURE=true`

> **Note:** On Vercel, `web` runs a clean `npm install --include=optional` without the Windows-generated `package-lock.json` so Linux native bindings (`lightningcss-linux-x64-gnu`, `@tailwindcss/oxide-linux-x64-gnu`) are installed properly during builds.
