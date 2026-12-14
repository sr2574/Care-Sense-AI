# CARE-SENSE AI — Medical Imaging & Recovery AI Integration Strategy

**Scope:** Brain Tumour Medical AI Lab (Module 2) + Recovery Intelligence (Module 4)  
**Core Rule:** Never fabricate predictions, preprocessing parameters, class labels, or model accuracy. All unverified ML dependencies remain cleanly isolated behind typed interfaces.

---

## 1. Brain Tumour Medical AI Lab (`services/ml`)

### 1.1 Supported Model Adapter Interface
Because trained model artifacts have not yet been supplied in Phase 0, `services/ml` defines an abstract `BaseModelAdapter` contract supporting pluggable format adapters once verified models are provided:

```python
class BaseModelAdapter(Protocol):
    format_name: str  # ".h5" | ".keras" | ".pt" | ".pth" | ".onnx" | ".pkl" | ".joblib" | "saved_model"
    def load(self, artifact_path: Path, expected_sha256: str, config: ModelVersionConfig) -> None: ...
    def health_check(self) -> AdapterHealth: ...
    def validate_input(self, image_bytes: bytes) -> ValidatedImage: ...
    def preprocess(self, image: ValidatedImage) -> np.ndarray | torch.Tensor: ...
    def predict(self, tensor: Any) -> RawPrediction: ...
    def interpret_output(self, raw: RawPrediction, class_mapping: dict[int, str]) -> PredictionResult: ...
    def explain(self, image: ValidatedImage, tensor: Any, target_class_idx: int) -> ExplainabilityArtifact | None: ...
```

### 1.2 Mandatory Model Verification Protocol (Before Activating Any Supplied Model)
When model artifacts and training notebooks are supplied in Phase 4, the team will:
1. Compute and register the artifact's **SHA-256 checksum** in `model_versions`.
2. Inspect the original training code/notebook for exact input dimensions (e.g., `224x224`, `256x256`), color channels (`RGB` vs grayscale), normalization (`[0, 1]`, `[-1, 1]`, or ImageNet mean/std), and exact index-to-label class map.
3. Verify `.pkl` / `.joblib` models are **never** loaded in the privileged FastAPI process; if required, run them only inside an isolated, read-only, non-root `services/ml` worker with checksum verification and prefer safer formats (`ONNX` / `safetensors`) when convertible.
4. Run parity tests comparing `services/ml` adapter outputs against the original training/inference script on known reference fixtures.

### 1.3 Inference Job State Machine
`pending` → `processing` → `completed` → `awaiting_review` → `reviewed` (or `failed` / `cancelled` with structured error metadata).

### 1.4 Explainable AI & Visualization Boundaries
- **Grad-CAM:** Generated *only* if the model architecture exposes spatial convolutional feature maps (`GradCAM` supported = `true` in `model_versions`). Overlaid optionally on the preserved original MRI slice with explicit caption: *"Attention heatmap (Grad-CAM) for research review — does not represent verified tumour boundaries or segmentation."*
- **No Fake Segmentation:** Never draw fictional bounding boxes or segmentation polygons for classification-only models.
- **Format Honesty:** Phase 1–4 supports validated 2D MRI images (`PNG` / `JPEG`) unless DICOM infrastructure (`pydicom`, `Orthanc`, `OHIF`) is explicitly added and verified.

---

## 2. Recovery Intelligence (Module 4)

### 2.1 System A — Deterministic Clinical Rules Engine (Mandatory)
Operates independently of ML datasets using explicit, clinician-approved protocols stored in `automation_rules` (`clinician_approved_by IS NOT NULL`):
- **Patient-Specific & Procedure-Specific Thresholds:** Configurable bounds per vital sign (e.g., fever, tachycardia, low SpO2, elevated BP) and pain delta rules configured by the attending clinician.
- **Repeated Abnormal Observations:** Escalates severity if consecutive check-ins exceed warning bands.
- **Missed Check-In Detection:** Background scheduler creates a missed-check-in alert when expected check-in windows lapse (missing data is treated as **unobserved / requires follow-up**, never as healthy).
- **Medication Adherence Triggers:** Alerts care team when critical post-op medication doses are repeatedly missed.

### 2.2 System B — ML Recovery Risk Prediction Interface (Blocked Pending Dataset)
- Define a `RecoveryRiskPredictor` protocol (candidate families: Logistic Regression, Random Forest, Gradient Boosting, XGBoost/LightGBM) targeting a concrete outcome (e.g., 30-day unplanned readmission or post-op complication review).
- Enforce patient-level train/test splitting, calibration curves, AUROC/AUPRC, and model cards when real de-identified data is supplied.
- **Current Phase 0 Status:** **Blocked** — no clinical recovery dataset is available. Any synthetic demonstration curves in UI must carry an explicit `"SYNTHETIC DEMONSTRATION DATA — NOT CLINICAL PREDICTION"` badge, and Doctor Command Centre prioritization will rely solely on the deterministic Rules Engine.
