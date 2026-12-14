# CARE-SENSE AI — Security Architecture & Threat Model

**Standards Reference:** OWASP API Security Top 10 (2023), OWASP ASVS Level 2, India DPDP Act privacy-by-design principles.

---

## 1. Threat Model & Mitigations

| Threat Category | Attack Scenario | Controls & Architectural Mitigations |
| :--- | :--- | :--- |
| **BOLA / IDOR (API1)** | Patient A or Doctor B requests `/api/v1/patients/{other_id}/emr` or `/imaging/files/{id}` | Centralized resource-level authorization dependencies verifying `user_id` ownership or active clinician care relationship; negative integration tests in CI |
| **Broken Authentication (API2)** | Credential stuffing, session hijacking, weak password hashes | Argon2id password hashing; opaque high-entropy session tokens stored hashed in `sessions`; `HttpOnly`, `Secure`, `SameSite=Lax` cookies; sliding-window login rate limits & lockout; optional TOTP MFA for clinical staff |
| **Excessive Data Exposure / Field Leakage (API3)** | Receptionist receives clinical notes or AI findings in `/patients/{id}` payload | Strict Pydantic response DTOs per role (`PatientReceptionView` vs `PatientClinicalView`); field-level filtering in service layer |
| **Unrestricted File Upload & RCE (API8 / Deserialization)** | Attacker uploads disguised executable, polyglot image, decompression bomb, or malicious `.pkl` model | Reject files failing magic-byte verification, max byte limit, and Pillow pixel-count (`MAX_IMAGE_PIXELS`) decompression-bomb checks; randomize UUID storage keys; store in private S3/MinIO bucket (never public URLs); isolate ML model loading to non-privileged `services/ml` with SHA-256 verification |
| **Prompt Injection & Unsafe AI Tool Execution** | Malicious text in voice transcript or patient notes tricks assistant into reading another patient's record or altering prescriptions | Deterministic JSON-schema tool whitelist only; assistant executes strictly under caller's RBAC token; no SQL/shell tools; confirmation gate before mutations; model output treated as untrusted input |
| **SQL Injection & Mass Assignment** | Unsanitized query parameters or extra JSON keys overwriting `role` / `is_approved` | SQLAlchemy 2.0 parameterized queries only; Pydantic schemas forbid extra fields (`extra="forbid"`) and separate create/update schemas from privileged fields |
| **CSRF / XSS / Misconfigured CORS** | Cross-origin script steals token or submits state-changing request | No auth tokens in `localStorage`; strict explicit CORS origin allowlist; CSP & `X-Content-Type-Options: nosniff` / `X-Frame-Options: DENY` headers; React JSX auto-escaping + zero `dangerouslySetInnerHTML` for user/clinical text |
| **Audit Tampering & PHI Leakage in Logs** | Compromised app code alters audit logs or dumps patient PHI into stdout logs | Append-only `audit_logs` & `access_logs` (DB role lacks `UPDATE`/`DELETE`); structured logger redacts `password`, `token`, `phone`, `mrn`, clinical payloads |

---

## 2. Medical File Security Pipeline
1. Client requests upload slot or streams multipart upload to FastAPI (`POST /api/v1/imaging/studies/{id}/files`).
2. FastAPI validates `doctor` role + patient authorization, `Content-Length` cap, magic bytes (`PNG`/`JPEG`), and safe image decoding bounds (protecting against decompression bombs).
3. File is hashed (`SHA-256`), assigned a non-guessable UUID object key (`studies/{study_id}/{uuid}.png`), and written to **private** S3-compatible storage (encryption at rest enabled in deployed infra).
4. Retrieval uses short-lived authenticated proxy streaming or time-limited pre-signed URLs (e.g., 60–120s TTL) after verifying caller authorization and writing an `access_logs` record.

---

## 3. Security Verification Plan (Phase 10 Gate)
- **Automated Scanners:** `pip-audit` / `safety`, `npm audit`, `gitleaks` / secret scanning, `bandit` / `ruff` SAST in GitHub Actions.
- **Negative Security Test Suite (Pytest + HTTPX):** Automated tests verifying 401/403 on cross-patient IDOR, receptionist-to-clinical-note access, patient access to unreviewed AI predictions, malformed/oversized file uploads, rate-limit enforcement, and assistant tool-injection attempts.
- **Residual Risk Policy:** Document any known environment/deployment residual risks honestly in `docs/SECURITY_AUDIT.md` and `docs/KNOWN_LIMITATIONS.md`.
