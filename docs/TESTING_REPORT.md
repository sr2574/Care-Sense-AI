# CARE-SENSE AI — Testing & Performance Baseline Report

**Last Verified:** 2026-12-12

## 1. Automated Test Execution Summary

| Suite | Scope | Command | Exact Observed Result |
| :--- | :--- | :--- | :--- |
| Frontend Typecheck | Strict TypeScript across `apps/web` | `npx tsc --noEmit` | Passed (`code 0`, 0 errors) |
| Frontend Lint | ESLint + React 19 hooks + Next Core Web Vitals | `npm run lint` | Passed (`code 0`, 0 errors, 0 warnings) |
| Frontend Unit + A11y | Vitest v5.1.2 + RTL + `vitest-axe` (`foundation.test.tsx`, `hms.test.tsx`, `ui-enhancement.test.tsx`) | `npx vitest run` | Passed (`3` test files, `11/11` tests passed, `0` axe violations) |
| Frontend Production Build | Next.js 16.5.1 (Turbopack) | `npm run build` | Passed (`code 0`, all 8 routes built; WebGL split into separate chunk) |
| Backend Lint & SAST | Ruff (`app`, `tests`) | `ruff check app tests` | Passed (`code 0`, all checks passed; auto-generated migration file excluded from `app tests`) |
| Backend Integration | Pytest + HTTPX async (`test_auth_rbac.py`, `test_hms.py`, `test_phases_3_to_9.py`) | `pytest -v` | Passed (`11/11` tests passed in `16.81s`) |
| ML Service | Adapter health honesty (`test_adapters.py`) | `python -m pytest -v` | Passed (`1/1` test passed in `0.02s`) |
| Live Server HTTP Probes | `127.0.0.1:8000` & `127.0.0.1:3000` | `urllib.request` probe across API & `/en`, `/hi`, `/bn`, portals | Passed (`13/13` requests returned HTTP `200`) |

## 2. Production Bundle & Performance Measurements
- `.next/static/chunks` count: `30` JS chunks totaling `2594.0 KB` across all routes.
- Heavy WebGL (`three`, `@react-three/fiber`, `@react-three/drei`) code is isolated via `next/dynamic(..., { ssr: false })` inside `CareContinuumSection` (`917.3 KB` isolated chunk), never loaded on `/doctor`, `/receptionist`, `/patient`, or `/admin`.
- `useDebounce` (220–250ms) throttles live search inputs across Receptionist, Doctor, and `⌘K` Command Palette queries with React Query `AbortSignal` cancellation.
- **Measurement Limitation:** Multi-user PostgreSQL + Redis load benchmarks and real Chrome Web Vitals trace runs remain outside host scope (`docker`, `psql`, `redis-server`, and remote Chrome DevTools debugger unavailable locally).
