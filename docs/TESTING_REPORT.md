# CARE-SENSE AI — Testing & Performance Baseline Report

**Last Verified:** 2026-12-14

## 1. Automated Test Execution Summary

| Suite | Scope | Command | Exact Observed Result |
| :--- | :--- | :--- | :--- |
| Frontend Route Types | Next.js App Router typegen | `npx.cmd next typegen` | Passed (`code 0`) |
| Frontend Typecheck | Strict TypeScript across `apps/web` | `npx.cmd tsc --noEmit` | Passed (`code 0`, 0 errors) |
| Frontend Lint | ESLint + React 19 Compiler rules + Next Core Web Vitals (`public/draco/**` excluded) | `npm.cmd run lint` | Passed (`code 0`, 0 errors, 0 warnings) |
| Frontend Unit + A11y | Vitest v5.1.2 + RTL + `vitest-axe` (`foundation.test.tsx`, `hms.test.tsx`, `ui-enhancement.test.tsx`) | `npx.cmd vitest run` | Passed (`3` test files, `14/14` tests passed, `0` axe violations) |
| Frontend Production Build | Next.js 16.5.1 (Turbopack) | `npm.cmd run build` | Passed (`code 0`, all routes built cleanly) |
| Backend Lint & SAST | Ruff (`app`, `tests`) | `ruff check app tests` | Passed (`code 0`) |
| Backend Integration | Pytest + HTTPX async (`test_auth_rbac.py`, `test_hms.py`, `test_phases_3_to_9.py`) | `pytest -v` | Passed (`11/11` tests passed in `30.47s`) |
| ML Service | Adapter health honesty (`test_adapters.py`) | `python -m pytest -v` | Passed (`1/1` test passed in `0.03s`) |
| Live Server HTTP Probes | `127.0.0.1:8000` & `127.0.0.1:3000` (`analytics/overview`, `patients`, `/models/brain.glb`, portals in `EN`/`HI`/`BN`) | `urllib.request` live probes | Passed (`HTTP 200` on `/api/v1/health`, `/api/v1/analytics/overview`, `/api/v1/patients`, `/models/brain.glb` `11977312` bytes, and all 9 sampled SSR routes) |

## 2. Production Bundle & Performance Measurements
- `.next/static/chunks` count: `35` JS chunks totaling `2956.1 KB` across all routes.
- Heavy WebGL (`three`, `@react-three/fiber`, `@react-three/drei`) code for `BrainViewer3D` and `CareContinuumSection` is dynamically imported with `{ ssr: false }`, and the self-hosted `brain.glb` (`11,977,312` bytes) and `public/draco/*` decoders are loaded only on the landing page and MRI Lab route.
- `useDebounce` (220–250ms) throttles live search inputs across Receptionist, Doctor, and `⌘K` Command Palette queries with React Query `AbortSignal` cancellation.
- **Measurement Limitation:** Live interactive Chrome DevTools browser DOM rendering verification was blocked on this host because `chrome_devtools` remote debugging (`DevToolsActivePort`) was unavailable (`ENOENT`). Multi-user PostgreSQL + Redis load benchmarks also remain outside host scope.
