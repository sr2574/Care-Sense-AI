# CARE-SENSE AI — Known Limitations & Blockers

1. **Login-Free Mode Active by User Request:** Authentication/password login was intentionally removed so all 4 portals are directly accessible for demonstration. Re-enable session authentication and staff MFA before production clinical use.
2. **Trained Brain Tumour Model Not Supplied:** No `.h5`, `.keras`, `.pt`, `.pth`, `.onnx`, or preprocessing scripts were provided; `services/ml` and `imaging_router.py` intentionally report `blocked_missing_artifact` rather than faking predictions.
3. **No Clinical Recovery Outcomes Dataset:** Recovery prioritization relies strictly on the deterministic clinician-configured Rules Engine; ML readmission prediction remains inactive (`blocked_missing_dataset`).
4. **Local Infrastructure Gaps on Host:** `docker`, `psql`, and `redis-server` are not installed on the development host, so local runtime uses async SQLite (`care_sense_dev.db`) and in-process task triggers rather than live PostgreSQL/Redis/Celery containers.
5. **External Notification & Speech Providers:** SMTP, SMS, WhatsApp Business, Azure Speech, and Bhashini keys are not configured; external notification channels honestly log `skipped_unconfigured`, and browser voice uses Web Speech API where supported with full text fallback.
6. **Compliance Disclaimer:** Not clinically validated; ABDM/DPDP/HIPAA compliance requires legal review, formal security audits, and production infrastructure hardening.
