from __future__ import annotations

import os
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from adapters.base import AdapterHealth, UnconfiguredModelAdapter
from adapters.brain_tumor_pytorch import (
    MAX_IMAGE_BYTES,
    TORCH_AVAILABLE,
    BrainTumorPyTorchAdapter,
)
from fastapi import FastAPI, File, HTTPException, Response, UploadFile, status
from fastapi.responses import JSONResponse

ARTIFACTS_DIR = Path(os.getenv("ML_ARTIFACTS_DIR", Path(__file__).resolve().parent / "artifacts"))
_READ_CHUNK_BYTES = 1024 * 1024


def _active_health(adapter: BrainTumorPyTorchAdapter, artifacts_dir: Path) -> AdapterHealth:
    health = adapter.health_check()
    if health.ready:
        return health
    if (artifacts_dir / "tumor_classifier.pt").exists():
        return health
    return UnconfiguredModelAdapter().health_check()


async def _read_bounded_upload(upload: UploadFile, max_bytes: int = MAX_IMAGE_BYTES) -> bytes:
    """Read an uploaded MRI image strictly into memory with an upper byte bound."""
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = await upload.read(_READ_CHUNK_BYTES)
        if not chunk:
            break
        total += len(chunk)
        if total > max_bytes:
            raise HTTPException(
                status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                detail={
                    "code": "PAYLOAD_TOO_LARGE",
                    "message": f"Uploaded MRI image exceeds maximum allowed size ({max_bytes // (1024 * 1024)} MB).",
                },
            )
        chunks.append(chunk)
    return b"".join(chunks)


def create_ml_app(
    artifacts_dir: Path | None = None,
    *,
    preloaded_adapter: BrainTumorPyTorchAdapter | None = None,
) -> FastAPI:
    resolved_dir = artifacts_dir or ARTIFACTS_DIR
    adapter = preloaded_adapter or BrainTumorPyTorchAdapter(resolved_dir)

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        if not adapter.health_check().ready:
            adapter.try_load_default()
        yield

    ml_app = FastAPI(title="CARE-SENSE AI ML Service", version="0.3.0", lifespan=lifespan)

    @ml_app.middleware("http")
    async def security_and_privacy_headers(request: Any, call_next: Any) -> Response:
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Cache-Control"] = "no-store"
        return response

    def _build_status_payload() -> dict[str, object]:
        status_info = _active_health(adapter, adapter.artifacts_dir)
        loaded = adapter.loaded
        return {
            "service": "care-sense-ml",
            "ready": status_info.ready,
            "status": status_info.status,
            "reason": status_info.reason,
            "runtime": {
                "torch_available": TORCH_AVAILABLE,
                "device": str(adapter.device) if adapter.device is not None else None,
            },
            "models": {
                "classifier_loaded": loaded is not None,
                "segmentation_loaded": bool(loaded and loaded.unet is not None),
                "classifier_sha256": loaded.classifier_sha256 if loaded else None,
                "unet_sha256": loaded.unet_sha256 if loaded else None,
            },
        }

    @ml_app.get("/health")
    def health() -> dict[str, object]:
        return _build_status_payload()

    @ml_app.get("/ready")
    def ready() -> JSONResponse:
        payload = _build_status_payload()
        code = status.HTTP_200_OK if payload["ready"] else status.HTTP_503_SERVICE_UNAVAILABLE
        return JSONResponse(status_code=code, content=payload)

    @ml_app.post("/predict")
    async def predict(file: UploadFile = File(...)) -> dict[str, object]:
        if not adapter.health_check().ready:
            adapter.try_load_default()
        if not adapter.health_check().ready:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail={
                    "code": "MODEL_NOT_READY",
                    "message": adapter.load_error
                    or "Trained Brain Tumour model artifacts are not loaded.",
                },
            )

        raw_bytes = await _read_bounded_upload(file)
        try:
            # Strict in-memory inference; uploaded medical image bytes are never stored or logged.
            return adapter.analyze_image(raw_bytes)
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={"code": "INVALID_IMAGE", "message": str(exc)},
            ) from exc

    return ml_app


app = create_ml_app()
