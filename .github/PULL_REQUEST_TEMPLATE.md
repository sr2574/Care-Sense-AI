## Summary

<!-- Briefly describe what this PR changes and why. -->

## Workspace(s) Modified

- [ ] `apps/web` (Next.js / PWA / UI)
- [ ] `services/api` (FastAPI / Alembic / RBAC)
- [ ] `services/ml` (PyTorch / Modal inference)
- [ ] `services/worker` (Celery automation)
- [ ] `docs/` / Community & CI files

## Verification Checklist

- [ ] Frontend: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`
- [ ] Backend: `ruff check app tests`, `pytest -v`
- [ ] ML: `pytest -v`
- [ ] Accessibility: Verified `vitest-axe` passes with 0 violations (if UI changed)

## Clinical Safety & Privacy Checklist

- [ ] No real PHI, real patient MRI scans, `.env` secrets, or `.pt` weights committed
- [ ] Mandatory AI disclaimers & clinician review gates (`released_to_patient`) preserved
- [ ] RBAC boundaries across `admin`, `doctor`, `receptionist`, and `patient` preserved
- [ ] PWA Service Worker (`sw.js`) does not cache `/api/` clinical endpoints
