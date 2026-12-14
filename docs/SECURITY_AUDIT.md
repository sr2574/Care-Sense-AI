# CARE-SENSE AI — Security Audit & Residual Risks

**Scope:** Phases 1–10 backend & frontend implementation verified via automated checks.

## Verified Security Controls
1. **Role-Based & Resource-Level Authorization:** Backend enforces `require_roles(...)` and `patient.user_id == user.id` isolation across EMR, prescriptions, imaging files, recovery check-ins, care plans, and FHIR exports (`test_auth_rbac.py`, `test_hms.py`, `test_phases_3_to_9.py`).
2. **Medical Upload Protection:** `imaging_router.py` enforces PNG/JPEG magic-byte inspection, `10 MB` size limit, `Image.MAX_IMAGE_PIXELS = 25_000_000` decompression-bomb guard, SHA-256 checksums, private local directory storage (`.private_storage/`), and RBAC-gated streaming (`403` for non-doctors) with `AccessLog` recording.
3. **AI & Assistant Safety:** `assistant_router.py` enforces a deterministic intent allowlist, refuses autonomous prescription/diagnosis queries, gates symptom check-in writes behind `/assistant/confirm`, and bypasses AI for emergency red flags (`112 / 108`).
4. **Input & Header Hygiene:** Pydantic `extra="forbid"` rejects mass-assignment fields; SQLAlchemy parameterized queries only; response headers include `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, and `X-Trace-Id`.
5. **Static Analysis:** `ruff` (including Bandit `S` rules) passes with 0 errors.

## Residual Risks & Intentional Demonstration Trade-offs
1. **Open Workspace / Login-Free Mode (High in Production):** Per explicit user instruction (`"remove the entire login based system"`), the authentication gate was replaced with a header-based role workspace selector (`X-CareSense-Role`). **Before any real clinical deployment**, restore session/cookie authentication + MFA for staff.
2. **Local SQLite & Private Disk Storage:** Local dev uses SQLite (`care_sense_dev.db`) and `.private_storage/` rather than encrypted managed PostgreSQL + S3 KMS because `docker`, `psql`, and `redis-server` are not installed on this host.
3. **External Dependency Scanning:** Full container image / `pip-audit` / Playwright pentest checks remain recommended prior to production staging.
