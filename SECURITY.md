# Security Policy

## Supported Versions

Security fixes are actively applied to the latest `main` branch across `apps/web`, `services/api`, `services/ml`, and `services/worker`.

| Component | Supported |
| :--- | :--- |
| `main` branch (Web, API, ML, Worker) | ✅ Yes |
| Older feature branches / forks | ❌ No |

---

## Reporting a Vulnerability

**Please do NOT open public GitHub issues for security vulnerabilities, exposed secrets, or patient-privacy (PHI) issues.**

Instead, please report security findings privately through **GitHub Security Advisories** (**Security → Advisories → Report a vulnerability** on this repository) or contact the repository maintainers directly via GitHub.

Please include:
- Affected workspace/file/endpoint (e.g., `services/api`, `services/ml`, `apps/web`)
- Steps to reproduce or proof-of-concept
- Potential impact (especially RBAC/BOLA bypass, PHI leakage, or unsafe file upload)

We aim to acknowledge reports within **72 hours** and coordinate remediation before public disclosure.

---

## Security & Clinical Safety Architecture

CARE-SENSE AI enforces defense-in-depth controls documented in [docs/SECURITY_AUDIT.md](docs/SECURITY_AUDIT.md) and [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md):

- **Role & Resource Isolation:** Deny-by-default RBAC across `admin`, `doctor`, `receptionist`, and `patient`, plus BOLA/IDOR ownership checks.
- **Upload Safety:** 2D MRI uploads enforce 10 MB size bounds, PNG/JPEG magic-byte inspection, and Pillow decompression-bomb limits (`25,000,000` pixels).
- **Isolated ML Execution:** Modal ML endpoints require `Modal-Key` / `Modal-Secret` proxy authentication, process images strictly in memory with zero disk storage or PHI logging, and verify model weights via SHA-256 checksums.
- **Zero PHI Browser Caching:** The PWA Service Worker (`apps/web/public/sw.js`) explicitly bypasses all `/api/` requests.

> **Important Note:** CARE-SENSE AI currently runs in **Open Workspace Mode** for demonstration purposes (password login screen disabled by design). Re-enable full session authentication and MFA before any real clinical deployment.
