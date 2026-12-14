# CARE-SENSE AI — Clinical Safety & Guardrails Specification

**Classification:** Research and Demonstration Software — **NOT** a clinically validated or CDSCO/FDA-cleared medical device.

---

## 1. Non-Negotiable Clinical Safety Rules

1. **Mandatory AI Imaging Disclaimer:** Every Brain Tumour AI result screen, card, and exported report must prominently display:
   > **Preliminary AI-assisted findings. Not a medical diagnosis. Requires qualified clinician review.**
2. **Pre-Review Patient Hold:** Unreviewed AI imaging predictions (`status != 'reviewed'` or `released_to_patient == false`) are **strictly blocked** from the Patient Portal and patient notifications to prevent uncontextualized distress from potentially serious findings.
3. **Human-in-the-Loop Prescriptions & Care Plans:**
   - Only authenticated `doctor` accounts may create or modify prescriptions and clinical diagnoses.
   - AI-suggested care plan drafts or summaries remain in `draft` until explicitly approved by an authorized clinician.
4. **No Universal Hardcoded Clinical Thresholds:** Clinical alert rules require explicit clinician approval/configuration per hospital protocol or patient recovery programme (`clinician_approved_by` FK).
5. **Measurement vs. Submission Time Separation:** Every patient-entered vital/symptom records both `measured_at` (when the patient took the measurement) and `submitted_at` (when it reached the platform), plus `source_type` (`patient_manual` vs `device_import`).
6. **Missing Data ≠ Normal Health:** Missed daily recovery check-ins must be surfaced as `Missed / Unobserved` in the Doctor Command Centre and trigger gentle follow-up workflows.
7. **Deterministic Emergency Escalation (Never AI-Dependent):**
   - A static, multilingual (English, Hindi, Bengali) **Emergency Help & Urgent Care Banner** is always reachable in the Patient Portal without requiring AI, voice, or backend LLM availability.
   - If the multilingual assistant detects emergency red-flag keywords (e.g., severe chest pain, breathing difficulty, sudden neurological deficit, uncontrolled bleeding), it immediately bypasses routine Q&A and displays local emergency numbers (`112` / `108` in India + hospital emergency desk contact) and urgent-care instructions.
8. **Multilingual Voice Assistant Restrictions:**
   - Uses a strict allow-listed tool schema (view appointments, view approved prescriptions, log patient-reported symptoms/vitals with confirmation, check today's tasks, navigate UI).
   - Never generates autonomous diagnoses, dosage changes, or raw SQL/backend commands.
   - Explicit microphone permission, visible recording indicator, editable transcript before submission, and full text-input fallback are mandatory.
9. **Honest Notification Semantics:** A delivered notification (`delivery_attempts.status = 'sent'`) never marks a clinical alert as reviewed; alerts remain `open` until a clinician explicitly records `acknowledged` / `resolved`.

---

## 2. Initial Clinical Risk Register

| ID | Risk | Severity | Mitigation |
| :--- | :--- | :--- | :--- |
| CR-01 | Patient views unreviewed serious MRI AI finding | Critical | Backend `released_to_patient` gate + role check; Doctor sign-off required |
| CR-02 | Preprocessing mismatch causes silent wrong MRI prediction | High | Mandatory training-script parity tests + SHA-256 locked preprocessing config |
| CR-03 | Voice assistant mishears Hindi/Bengali dosage or symptom | High | Editable transcript step + mandatory confirmation modal before any state write; zero prescription writes allowed |
| CR-04 | Missed check-in assumed stable during post-op complications | High | Scheduled missed-check-in detector flags unobserved patients for clinical follow-up |
| CR-05 | Emergency patient relies on AI chat during acute crisis | Critical | Static non-AI Emergency CTA + deterministic red-flag keyword bypass to `112`/`108` & hospital emergency number |
| CR-06 | Synthetic demo metrics mistaken for real clinical accuracy | Medium | Explicit `"Demonstration / Synthetic Data"` labeling across UI and docs |
