# CARE-SENSE AI — Model Cards & AI Inventory

## 1. Brain Tumour MRI Classifier Adapter (`brain-tumour-mri-classifier`)
- **Status:** `blocked_missing_artifact` (No trained weights supplied yet)
- **Intended Task:** 2D Brain MRI classification decision-support for qualified clinicians.
- **Supported Input Contract:** Validated 2D `PNG` / `JPEG` MRI slices (`MAX_IMAGE_BYTES = 10 MB`, `MAX_IMAGE_PIXELS = 25,000,000`).
- **Explainability:** Grad-CAM disabled (`supports_gradcam = false`) until a verified convolutional model is loaded and tested.
- **Evaluation Metrics:** *Not reported* — no weights or test dataset have been supplied. Zero accuracy or confidence numbers are fabricated.
- **Mandatory Clinical Disclaimer:** *Preliminary AI-assisted findings. Not a medical diagnosis. Requires qualified clinician review.*

## 2. Recovery Intelligence Engine
- **Active System:** Deterministic Clinician-Configured Rules Engine (`clinical_rules` table). Every rule requires `clinician_approved_by` and fires transparent threshold alerts (`pain_score`, `temperature_c`, `spo2_percent`, `heart_rate_bpm`, `bp_systolic`, `medication_missed`).
- **ML Recovery Prediction:** **Not active (`blocked_missing_dataset`)** — no longitudinal de-identified post-operative outcomes dataset is present.
