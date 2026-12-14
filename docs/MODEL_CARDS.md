# CARE-SENSE AI — Model Cards & AI Inventory

## 1. Brain Tumour MRI Classifier & Segmentation Adapter (`brain-tumour-mri-classifier`)
- **Active Version (`1.0.0-efficientnet-b3-unet`):** `active` (PyTorch weights loaded in `services/ml/artifacts/`).
  - **Classifier:** `tumor_classifier.pt` (EfficientNet-B3, 10,702,380 params, 4-class TTA over `glioma`, `meningioma`, `no_tumor`, `pituitary`).
  - **Segmentation:** `tumor_segmentation_unet.pt` (2D U-Net `base=24`, 4,367,641 params, `192x192` input, calibrated threshold `0.35` from `threshold.json`) generating a red tumor heatmap overlay and pixel-area volume estimate.
  - **AI Clinical Evaluation Layer:** Gemini multimodal evaluation (`GEMINI_API_KEY`) receives the uploaded MRI slice, optional U-Net overlay, and quantitative model probabilities/conflict flags to produce clinician decision-support commentary (never autonomous diagnosis).
  - **Reported Training/Test Metrics (from source model artifacts):** `94.27%` accuracy on 489-image patient-wise test set; `0.488` mean / `0.546` median 3D segmentation Dice on 100 held-out cases. Known plain-T1 domain limitation: on non-contrast plain T1 slices, U-Net may detect a tumor while the 2D classifier leans `no_tumor` (surfaced explicitly as a model conflict warning).
- **Legacy Placeholder (`0.1.0-unconfigured`):** Retained as `blocked_missing_artifact` to verify honest refusal when unconfigured.
- **Supported Input Contract:** Validated 2D `PNG` / `JPEG` MRI slices (`MAX_IMAGE_BYTES = 10 MB`, `MAX_IMAGE_PIXELS = 25,000,000`).
- **Mandatory Clinical Disclaimer:** *Preliminary AI-assisted findings. Not a medical diagnosis. Requires qualified clinician review.*

## 2. Recovery Intelligence Engine
- **Active System:** Deterministic Clinician-Configured Rules Engine (`clinical_rules` table). Every rule requires `clinician_approved_by` and fires transparent threshold alerts (`pain_score`, `temperature_c`, `spo2_percent`, `heart_rate_bpm`, `bp_systolic`, `medication_missed`).
- **ML Recovery Prediction:** **Not active (`blocked_missing_dataset`)** — no longitudinal de-identified post-operative outcomes dataset is present.
