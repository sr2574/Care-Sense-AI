from __future__ import annotations

import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, File, HTTPException, UploadFile, status

from adapters.base import AdapterHealth, UnconfiguredModelAdapter
from adapters.brain_tumor_pytorch import BrainTumorPyTorchAdapter

ARTIFACTS_DIR = Path(os.getenv("ML_ARTIFACTS_DIR", Path(__file__).resolve().parent / "artifacts"))

_unconfigured = UnconfiguredModelAdapter()
_pytorch_adapter = BrainTumorPyTorchAdapter(ARTIFACTS_DIR)


def _active_health() -> AdapterHealth:
    health = _pytorch_adapter.health_check()
    if health.ready:
        return health
    if (ARTIFACTS_DIR / "tumor_classifier.pt").exists():
        return health
    return _unconfigured.health_check()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    _pytorch_adapter.try_load_default()
    yield


app = FastAPI(title="CARE-SENSE AI ML Service", version="0.2.0", lifespan=lifespan)


@app.get("/health")
def health() -> dict[str, object]:
    status_info = _active_health()
    return {
        "service": "care-sense-ml",
        "ready": status_info.ready,
        "status": status_info.status,
        "reason": status_info.reason,
    }


@app.post("/predict")
async def predict(file: UploadFile = File(...)) -> dict[str, object]:
    if not _pytorch_adapter.health_check().ready:
        _pytorch_adapter.try_load_default()
    if not _pytorch_adapter.health_check().ready:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "code": "MODEL_NOT_READY",
                "message": _pytorch_adapter.load_error
                or "Trained Brain Tumour model artifacts are not loaded.",
            },
        )

    raw_bytes = await file.read()
    try:
        return _pytorch_adapter.analyze_image(raw_bytes)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "INVALID_IMAGE", "message": str(exc)},
        ) from exc
