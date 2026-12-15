import asyncio
import hashlib
import io
import json
import logging
import os
import tempfile
import uuid
from datetime import UTC, datetime
from pathlib import Path
from urllib.parse import urljoin, urlparse

import httpx
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from PIL import Image, UnidentifiedImageError
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.database import get_db
from app.core.dependencies import get_current_user, require_roles, write_audit_log
from app.core.logging import trace_id_ctx
from app.models.care_platform import (
    ImagingFile,
    ImagingStudy,
    InferenceJob,
    ModelPrediction,
    ModelRegistry,
    ModelVersion,
    Notification,
    PredictionReview,
)
from app.models.foundation import AccessLog, User
from app.models.hms import Doctor, Patient
from app.modules.mri_ai_evaluator import evaluate_mri_with_gemini

logger = logging.getLogger(__name__)
router = APIRouter(tags=["Brain Tumour AI Lab"])

_TRANSIENT_ML_STATUS_CODES = {502, 503, 504}

PRIVATE_STORAGE_DIR = Path(
    os.getenv(
        "PRIVATE_STORAGE_DIR",
        str(Path(tempfile.gettempdir()) / "caresense_private_storage" / "imaging")
        if os.getenv("VERCEL")
        else str(Path(__file__).resolve().parents[3] / ".private_storage" / "imaging"),
    )
)
MAX_IMAGE_BYTES = 10 * 1024 * 1024  # 10 MB
Image.MAX_IMAGE_PIXELS = 25_000_000  # Decompression-bomb guard
PRELIMINARY_DISCLAIMER = (
    "Preliminary AI-assisted findings. Not a medical diagnosis. Requires qualified clinician review."
)


class StrictSchema(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ModelRegisterRequest(StrictSchema):
    slug: str = Field(min_length=2, max_length=80)
    display_name: str = Field(min_length=2, max_length=160)
    clinical_task: str = Field(min_length=2, max_length=120)
    framework: str = Field(min_length=2, max_length=64)
    provenance: str = Field(min_length=2, max_length=500)
    limitations: str = Field(min_length=2, max_length=500)
    version: str = Field(default="1.0.0", max_length=40)
    artifact_format: str = Field(default="onnx", max_length=32)
    input_width: int = Field(default=224, ge=32, le=2048)
    input_height: int = Field(default=224, ge=32, le=2048)
    sha256_checksum: str | None = None
    supports_gradcam: bool = False


class InferenceJobCreate(StrictSchema):
    study_id: str
    file_id: str
    model_version_id: str


class PredictionReviewCreate(StrictSchema):
    decision: str = Field(pattern="^(approved|disagreed|needs_further_study)$")
    review_notes: str = Field(min_length=3, max_length=2000)
    released_to_patient: bool = False


def _validate_medical_image(raw_bytes: bytes) -> tuple[str, int, int]:
    if not raw_bytes or len(raw_bytes) > MAX_IMAGE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "code": "INVALID_FILE_SIZE",
                "message": "Uploaded image must be between 1 byte and 10 MB.",
            },
        )

    is_png = raw_bytes.startswith(b"\x89PNG\r\n\x1a\n")
    is_jpeg = raw_bytes.startswith(b"\xff\xd8\xff")
    if not (is_png or is_jpeg):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "code": "UNSUPPORTED_IMAGE_FORMAT",
                "message": "Only verified PNG or JPEG 2D MRI images are supported.",
            },
        )

    try:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            img.verify()
        with Image.open(io.BytesIO(raw_bytes)) as img:
            width, height = img.size
            mime = "image/png" if img.format == "PNG" else "image/jpeg"
            return mime, width, height
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "CORRUPT_IMAGE", "message": "Failed image safety/integrity check."},
        ) from exc


async def _run_local_ml_fallback(image_path: Path) -> dict[str, object] | None:
    """Fallback for local single-API runs when services/ml HTTP server on 8001 is not started."""
    ml_dir = Path(__file__).resolve().parents[3] / "ml"
    py_win = ml_dir / ".venv" / "Scripts" / "python.exe"
    py_nix = ml_dir / ".venv" / "bin" / "python"
    py_exe = py_win if py_win.exists() else py_nix
    weights = ml_dir / "artifacts" / "tumor_classifier.pt"
    if not py_exe.exists() or not weights.exists():
        return None

    script = (
        "import json, pathlib, sys; "
        "from adapters.brain_tumor_pytorch import BrainTumorPyTorchAdapter; "
        "a = BrainTumorPyTorchAdapter(pathlib.Path(sys.argv[1])); "
        "a.try_load_default(); "
        "print(json.dumps(a.analyze_image(pathlib.Path(sys.argv[2]).read_bytes())))"
    )
    proc = await asyncio.create_subprocess_exec(
        str(py_exe),
        "-c",
        script,
        str(ml_dir / "artifacts"),
        str(image_path),
        cwd=str(ml_dir),
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
    )
    stdout, _stderr = await asyncio.wait_for(proc.communicate(), timeout=60.0)
    if proc.returncode != 0 or not stdout:
        return None
    try:
        return json.loads(stdout.decode("utf-8"))
    except ValueError:
        return None


def _resolve_ml_client_config() -> tuple[str, dict[str, str], bool, float, float, int]:
    settings = get_settings()
    base_url = (os.getenv("ML_SERVICE_URL") or settings.ml_service_url).strip()
    modal_key = (
        os.getenv("ML_MODAL_KEY")
        or settings.ml_modal_key
        or os.getenv("MODAL_KEY")
        or ""
    ).strip()
    modal_secret = (
        os.getenv("ML_MODAL_SECRET")
        or settings.ml_modal_secret
        or os.getenv("MODAL_SECRET")
        or ""
    ).strip()
    headers = {"Modal-Key": modal_key, "Modal-Secret": modal_secret} if (modal_key and modal_secret) else {}
    hostname = (urlparse(base_url).hostname or "").lower()
    is_local = hostname in {"127.0.0.1", "localhost", "ml"}
    req_timeout = float(os.getenv("ML_REQUEST_TIMEOUT_SECONDS") or settings.ml_request_timeout_seconds)
    health_timeout = float(os.getenv("ML_HEALTH_TIMEOUT_SECONDS") or settings.ml_health_timeout_seconds)
    retries = int(os.getenv("ML_COLD_START_RETRIES") or settings.ml_cold_start_retries)
    return base_url, headers, is_local, req_timeout, health_timeout, max(0, retries)


@router.get("/models/runtime-health")
async def get_ml_runtime_health(
    _user: User = Depends(require_roles("admin", "doctor")),
) -> dict[str, object]:
    """Probes the configured ML service (/ready, falling back to /health) using Modal proxy auth when set."""
    base_url, auth_headers, _is_local, _req_timeout, health_timeout, _retries = _resolve_ml_client_config()
    ready_url = urljoin(base_url.rstrip("/") + "/", "ready")
    health_url = urljoin(base_url.rstrip("/") + "/", "health")
    timeout = httpx.Timeout(connect=10.0, read=health_timeout, write=10.0, pool=10.0)
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            resp = await client.get(ready_url, headers=auth_headers)
            target = ready_url
            if resp.status_code == 404:
                resp = await client.get(health_url, headers=auth_headers)
                target = health_url
        if resp.status_code == 200:
            payload = resp.json()
            return {
                "reachable": True,
                "ready": bool(payload.get("ready", True)),
                "target": target,
                "auth_configured": bool(auth_headers),
                "ml": payload,
            }
        if resp.status_code in {401, 403}:
            return {
                "reachable": True,
                "ready": False,
                "target": target,
                "auth_configured": bool(auth_headers),
                "status_code": resp.status_code,
                "reason": "Modal proxy authentication failed. Verify ML_MODAL_KEY and ML_MODAL_SECRET.",
            }
        try:
            payload = resp.json()
        except ValueError:
            payload = None
        return {
            "reachable": True,
            "ready": False,
            "target": target,
            "auth_configured": bool(auth_headers),
            "status_code": resp.status_code,
            "ml": payload,
        }
    except httpx.HTTPError as exc:
        return {
            "reachable": False,
            "ready": False,
            "target": ready_url,
            "auth_configured": bool(auth_headers),
            "reason": type(exc).__name__,
        }


@router.get("/models")
async def list_models(
    user: User = Depends(require_roles("admin", "doctor")),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, object]]:
    models = (await db.execute(select(ModelRegistry).order_by(ModelRegistry.slug))).scalars().all()
    versions = (await db.execute(select(ModelVersion))).scalars().all()
    by_model: dict[str, list[dict[str, object]]] = {}
    for v in versions:
        by_model.setdefault(v.model_id, []).append(
            {
                "id": v.id,
                "version": v.version,
                "artifact_format": v.artifact_format,
                "input_width": v.input_width,
                "input_height": v.input_height,
                "sha256_checksum": v.sha256_checksum,
                "supports_gradcam": v.supports_gradcam,
                "status": v.status,
            }
        )
    return [
        {
            "id": m.id,
            "slug": m.slug,
            "display_name": m.display_name,
            "clinical_task": m.clinical_task,
            "framework": m.framework,
            "provenance": m.provenance,
            "limitations": m.limitations,
            "versions": by_model.get(m.id, []),
        }
        for m in models
    ]


@router.post("/models", status_code=status.HTTP_201_CREATED)
async def register_model(
    payload: ModelRegisterRequest,
    user: User = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, object]:
    reg = (await db.execute(select(ModelRegistry).where(ModelRegistry.slug == payload.slug))).scalar_one_or_none()
    if reg is None:
        reg = ModelRegistry(
            slug=payload.slug.strip(),
            display_name=payload.display_name.strip(),
            clinical_task=payload.clinical_task.strip(),
            framework=payload.framework.strip(),
            provenance=payload.provenance.strip(),
            limitations=payload.limitations.strip(),
        )
        db.add(reg)
        await db.flush()

    mv = ModelVersion(
        model_id=reg.id,
        version=payload.version,
        artifact_format=payload.artifact_format,
        input_width=payload.input_width,
        input_height=payload.input_height,
        sha256_checksum=payload.sha256_checksum,
        supports_gradcam=payload.supports_gradcam,
        status="active" if payload.sha256_checksum else "blocked_missing_artifact",
    )
    db.add(mv)
    await db.commit()
    return {"model_id": reg.id, "version_id": mv.id, "status": mv.status}


@router.get("/imaging/studies")
async def list_imaging_studies(
    user: User = Depends(require_roles("doctor")),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, object]]:
    studies = (
        (
            await db.execute(
                select(ImagingStudy)
                .where(ImagingStudy.hospital_id == user.hospital_id)
                .order_by(desc(ImagingStudy.created_at))
            )
        )
        .scalars()
        .all()
    )

    study_ids = [s.id for s in studies]
    files = (
        (await db.execute(select(ImagingFile).where(ImagingFile.study_id.in_(study_ids)))).scalars().all()
        if study_ids
        else []
    )
    jobs = (
        (
            await db.execute(
                select(InferenceJob).where(InferenceJob.study_id.in_(study_ids)).order_by(desc(InferenceJob.created_at))
            )
        )
        .scalars()
        .all()
        if study_ids
        else []
    )
    job_ids = [j.id for j in jobs]
    predictions = (
        (await db.execute(select(ModelPrediction).where(ModelPrediction.job_id.in_(job_ids)))).scalars().all()
        if job_ids
        else []
    )
    pred_by_job = {p.job_id: p for p in predictions}
    pred_ids = [p.id for p in predictions]
    reviews = (
        (
            await db.execute(
                select(PredictionReview)
                .where(PredictionReview.prediction_id.in_(pred_ids))
                .order_by(desc(PredictionReview.reviewed_at))
            )
        )
        .scalars()
        .all()
        if pred_ids
        else []
    )
    latest_review_by_pred: dict[str, PredictionReview] = {}
    for rev in reviews:
        latest_review_by_pred.setdefault(rev.prediction_id, rev)

    files_by_study: dict[str, list[dict[str, object]]] = {}
    for f in files:
        files_by_study.setdefault(f.study_id, []).append(
            {
                "id": f.id,
                "mime_type": f.mime_type,
                "file_size": f.file_size,
                "width": f.width,
                "height": f.height,
                "sha256_checksum": f.sha256_checksum,
            }
        )
    jobs_by_study: dict[str, list[dict[str, object]]] = {}
    for j in jobs:
        pred = pred_by_job.get(j.id)
        rev = latest_review_by_pred.get(pred.id) if pred else None
        jobs_by_study.setdefault(j.study_id, []).append(
            {
                "id": j.id,
                "model_version_id": j.model_version_id,
                "status": j.status,
                "error_message": j.error_message,
                "created_at": j.created_at.isoformat(),
                "completed_at": j.completed_at.isoformat() if j.completed_at else None,
                "prediction": (
                    {
                        "id": pred.id,
                        "predicted_class": pred.predicted_class,
                        "probabilities": pred.probabilities,
                        "uncertainty_note": pred.uncertainty_note,
                        "disclaimer_text": pred.disclaimer_text,
                        "created_at": pred.created_at.isoformat(),
                    }
                    if pred
                    else None
                ),
                "review": (
                    {
                        "id": rev.id,
                        "decision": rev.decision,
                        "review_notes": rev.review_notes,
                        "released_to_patient": rev.released_to_patient,
                        "reviewed_at": rev.reviewed_at.isoformat(),
                    }
                    if rev
                    else None
                ),
            }
        )

    return [
        {
            "id": s.id,
            "patient_id": s.patient_id,
            "modality": s.modality,
            "body_part": s.body_part,
            "clinical_indication": s.clinical_indication,
            "status": s.status,
            "disclaimer": PRELIMINARY_DISCLAIMER,
            "files": files_by_study.get(s.id, []),
            "inference_jobs": jobs_by_study.get(s.id, []),
            "created_at": s.created_at.isoformat(),
        }
        for s in studies
    ]


@router.post("/imaging/studies", status_code=status.HTTP_201_CREATED)
async def create_study_and_upload_mri(
    patient_id: str = Form(...),
    clinical_indication: str = Form(...),
    file: UploadFile = File(...),
    user: User = Depends(require_roles("doctor")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, object]:
    patient = (
        await db.execute(select(Patient).where(Patient.id == patient_id, Patient.hospital_id == user.hospital_id))
    ).scalar_one_or_none()
    if patient is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "PATIENT_NOT_FOUND", "message": "Patient not found."},
        )

    raw_bytes = await file.read()
    mime, width, height = _validate_medical_image(raw_bytes)
    checksum = hashlib.sha256(raw_bytes).hexdigest()

    study = ImagingStudy(
        hospital_id=user.hospital_id,
        patient_id=patient.id,
        ordered_by=user.id,
        clinical_indication=clinical_indication.strip(),
        status="uploaded",
    )
    db.add(study)
    await db.flush()

    ext = "png" if mime == "image/png" else "jpg"
    storage_key = f"{study.id}/{uuid.uuid4()}.{ext}"
    dest = PRIVATE_STORAGE_DIR / storage_key
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(raw_bytes)

    img_file = ImagingFile(
        study_id=study.id,
        storage_key=storage_key,
        mime_type=mime,
        file_size=len(raw_bytes),
        sha256_checksum=checksum,
        width=width,
        height=height,
        uploaded_by=user.id,
    )
    db.add(img_file)
    await write_audit_log(
        db,
        hospital_id=user.hospital_id,
        actor_user_id=user.id,
        actor_role="doctor",
        action="imaging.study_uploaded",
        resource_type="imaging_study",
        resource_id=study.id,
    )
    await db.commit()
    return {
        "study_id": study.id,
        "file_id": img_file.id,
        "mime_type": mime,
        "width": width,
        "height": height,
        "sha256_checksum": checksum,
        "disclaimer": PRELIMINARY_DISCLAIMER,
    }


@router.get("/imaging/files/{file_id}/content")
async def stream_private_imaging_file(
    file_id: str,
    user: User = Depends(require_roles("doctor")),
    db: AsyncSession = Depends(get_db),
) -> FileResponse:
    img_file = (await db.execute(select(ImagingFile).where(ImagingFile.id == file_id))).scalar_one_or_none()
    if img_file is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "FILE_NOT_FOUND", "message": "Imaging file not found."},
        )
    study = (
        await db.execute(
            select(ImagingStudy).where(
                ImagingStudy.id == img_file.study_id,
                ImagingStudy.hospital_id == user.hospital_id,
            )
        )
    ).scalar_one_or_none()
    if study is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "FORBIDDEN", "message": "Access denied."},
        )

    db.add(
        AccessLog(
            trace_id=trace_id_ctx.get(),
            actor_user_id=user.id,
            patient_id=study.patient_id,
            resource_type="imaging_file",
            resource_id=img_file.id,
            purpose="clinician_imaging_review",
        )
    )
    await db.commit()

    path = PRIVATE_STORAGE_DIR / img_file.storage_key
    if not path.exists():
        raise HTTPException(status_code=404, detail={"code": "STORAGE_MISSING", "message": "Missing file."})
    return FileResponse(path, media_type=img_file.mime_type)


@router.post("/inference/jobs", status_code=status.HTTP_201_CREATED)
async def create_inference_job(
    payload: InferenceJobCreate,
    user: User = Depends(require_roles("doctor")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, object]:
    study = (
        await db.execute(
            select(ImagingStudy).where(
                ImagingStudy.id == payload.study_id,
                ImagingStudy.hospital_id == user.hospital_id,
            )
        )
    ).scalar_one_or_none()
    if study is None:
        raise HTTPException(status_code=404, detail={"code": "STUDY_NOT_FOUND", "message": "Study not found."})

    mv = (
        await db.execute(select(ModelVersion).where(ModelVersion.id == payload.model_version_id))
    ).scalar_one_or_none()
    if mv is None:
        raise HTTPException(status_code=404, detail={"code": "MODEL_NOT_FOUND", "message": "Model version not found."})

    if mv.status == "blocked_missing_artifact" or not mv.sha256_checksum:
        job = InferenceJob(
            study_id=study.id,
            file_id=payload.file_id,
            model_version_id=mv.id,
            requested_by=user.id,
            status="failed",
            error_message=(
                "Model artifact not supplied: live brain tumour classification is blocked until "
                "verified weights and preprocessing parity config are registered."
            ),
            completed_at=datetime.now(UTC),
        )
        db.add(job)
        await db.commit()
        return {
            "id": job.id,
            "status": job.status,
            "error_message": job.error_message,
            "disclaimer": PRELIMINARY_DISCLAIMER,
        }

    img_file = (
        await db.execute(
            select(ImagingFile).where(ImagingFile.id == payload.file_id, ImagingFile.study_id == study.id)
        )
    ).scalar_one_or_none()
    if img_file is None:
        raise HTTPException(status_code=404, detail={"code": "FILE_NOT_FOUND", "message": "Imaging file not found."})

    img_path = PRIVATE_STORAGE_DIR / img_file.storage_key
    if not img_path.exists():
        raise HTTPException(
            status_code=404, detail={"code": "STORAGE_MISSING", "message": "Stored MRI slice file is missing."}
        )
    img_bytes = img_path.read_bytes()

    job = InferenceJob(
        study_id=study.id,
        file_id=img_file.id,
        model_version_id=mv.id,
        requested_by=user.id,
        status="running",
    )
    db.add(job)
    await db.flush()

    base_url, auth_headers, is_local, req_timeout, _health_timeout, retries = _resolve_ml_client_config()
    predict_url = urljoin(base_url.rstrip("/") + "/", "predict")
    ext = "png" if img_file.mime_type == "image/png" else "jpg"
    timeout = httpx.Timeout(connect=15.0, read=req_timeout, write=30.0, pool=10.0)

    ml_resp: httpx.Response | None = None
    ml_data_local: dict[str, object] | None = None
    last_exc: Exception | None = None

    async with httpx.AsyncClient(timeout=timeout) as client:
        for attempt in range(retries + 1):
            try:
                ml_resp = await client.post(
                    predict_url,
                    files={"file": (f"mri_slice.{ext}", img_bytes, img_file.mime_type)},
                    headers=auth_headers,
                )
            except httpx.HTTPError as exc:
                last_exc = exc
                ml_resp = None
                if attempt < retries:
                    await asyncio.sleep(min(1.5 * (attempt + 1), 4.0))
                    continue
                break

            if ml_resp.status_code == 200:
                break

            if ml_resp.status_code in _TRANSIENT_ML_STATUS_CODES and attempt < retries:
                should_retry = True
                try:
                    err_body = ml_resp.json()
                    if isinstance(err_body, dict) and err_body.get("detail", {}).get("code") == "MODEL_NOT_READY":
                        should_retry = False
                except ValueError:
                    pass
                if should_retry:
                    await asyncio.sleep(min(1.5 * (attempt + 1), 4.0))
                    continue
            break

    if ml_resp is None and is_local:
        ml_data_local = await _run_local_ml_fallback(img_path)

    if ml_resp is None and ml_data_local is None:
        err_kind = type(last_exc).__name__ if last_exc is not None else "ConnectionError"
        logger.warning("ML inference request failed: url=%s error=%s", predict_url, err_kind)
        job.status = "failed"
        job.error_message = (
            f"ML inference service unreachable or timed out during cold start ({err_kind}). "
            "Verify ML_SERVICE_URL and Modal deployment status, then retry."
        )
        job.completed_at = datetime.now(UTC)
        await db.commit()
        return {
            "id": job.id,
            "status": job.status,
            "error_message": job.error_message,
            "disclaimer": PRELIMINARY_DISCLAIMER,
        }

    if ml_resp is not None and ml_resp.status_code != 200:
        job.status = "failed"
        if ml_resp.status_code in {401, 403}:
            job.error_message = (
                "ML service rejected proxy authentication credentials (HTTP "
                f"{ml_resp.status_code}). Verify ML_MODAL_KEY and ML_MODAL_SECRET."
            )
        else:
            job.error_message = f"ML service returned HTTP {ml_resp.status_code}: {ml_resp.text[:240]}"
        job.completed_at = datetime.now(UTC)
        await db.commit()
        return {
            "id": job.id,
            "status": job.status,
            "error_message": job.error_message,
            "disclaimer": PRELIMINARY_DISCLAIMER,
        }

    ml_data = ml_data_local if ml_data_local is not None else ml_resp.json()
    overlay_b64 = ml_data.get("overlay_png_base64")
    overlay_available = False
    if isinstance(overlay_b64, str) and overlay_b64:
        import base64

        overlay_dest = PRIVATE_STORAGE_DIR / "overlays" / f"{job.id}.png"
        overlay_dest.parent.mkdir(parents=True, exist_ok=True)
        overlay_dest.write_bytes(base64.b64decode(overlay_b64))
        overlay_available = True

    ai_evaluation = await evaluate_mri_with_gemini(
        image_bytes=img_bytes,
        mime_type=img_file.mime_type,
        clinical_indication=study.clinical_indication,
        ml_result=ml_data,
    )

    prediction_payload = {
        "scores": ml_data.get("probabilities") or {},
        "display_label": ml_data.get("display_label"),
        "confidence": ml_data.get("confidence"),
        "tumor_detected": ml_data.get("tumor_detected"),
        "mask_positive": ml_data.get("mask_positive"),
        "conflict_detected": ml_data.get("conflict_detected"),
        "tumor_area_px": ml_data.get("tumor_area_px"),
        "estimated_volume_cm3": ml_data.get("estimated_volume_cm3"),
        "segmentation_threshold": ml_data.get("segmentation_threshold"),
        "overlay_available": overlay_available,
        "model_metadata": ml_data.get("model_metadata"),
        "ai_evaluation": ai_evaluation,
    }
    pred = ModelPrediction(
        job_id=job.id,
        predicted_class=ml_data.get("predicted_class"),
        probabilities=prediction_payload,
        uncertainty_note=str(
            ml_data.get("uncertainty_note")
            or "Preliminary AI-assisted output; clinician verification required."
        ),
        disclaimer_text=PRELIMINARY_DISCLAIMER,
    )
    db.add(pred)
    job.status = "awaiting_review"
    job.completed_at = datetime.now(UTC)
    study.status = "analyzed"
    await write_audit_log(
        db,
        hospital_id=user.hospital_id,
        actor_user_id=user.id,
        actor_role="doctor",
        action="imaging.inference_completed",
        resource_type="inference_job",
        resource_id=job.id,
    )
    await db.commit()
    return {
        "id": job.id,
        "status": job.status,
        "prediction": {
            "id": pred.id,
            "predicted_class": pred.predicted_class,
            "probabilities": pred.probabilities,
            "uncertainty_note": pred.uncertainty_note,
            "disclaimer_text": pred.disclaimer_text,
        },
        "disclaimer": PRELIMINARY_DISCLAIMER,
    }


@router.get("/imaging/jobs/{job_id}/overlay")
async def stream_inference_overlay(
    job_id: str,
    user: User = Depends(require_roles("doctor")),
    db: AsyncSession = Depends(get_db),
) -> FileResponse:
    job = (await db.execute(select(InferenceJob).where(InferenceJob.id == job_id))).scalar_one_or_none()
    if job is None:
        raise HTTPException(status_code=404, detail={"code": "JOB_NOT_FOUND", "message": "Inference job not found."})
    study = (
        await db.execute(
            select(ImagingStudy).where(
                ImagingStudy.id == job.study_id,
                ImagingStudy.hospital_id == user.hospital_id,
            )
        )
    ).scalar_one_or_none()
    if study is None:
        raise HTTPException(status_code=403, detail={"code": "FORBIDDEN", "message": "Access denied."})

    db.add(
        AccessLog(
            trace_id=trace_id_ctx.get(),
            actor_user_id=user.id,
            patient_id=study.patient_id,
            resource_type="inference_overlay",
            resource_id=job.id,
            purpose="clinician_imaging_review",
        )
    )
    await db.commit()

    overlay_path = PRIVATE_STORAGE_DIR / "overlays" / f"{job.id}.png"
    if not overlay_path.exists():
        raise HTTPException(
            status_code=404,
            detail={"code": "OVERLAY_MISSING", "message": "Segmentation overlay missing."},
        )
    return FileResponse(overlay_path, media_type="image/png")


@router.post("/inference/predictions/{prediction_id}/review", status_code=status.HTTP_201_CREATED)
async def review_prediction(
    prediction_id: str,
    payload: PredictionReviewCreate,
    user: User = Depends(require_roles("doctor")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, object]:
    doctor = (await db.execute(select(Doctor).where(Doctor.user_id == user.id))).scalar_one_or_none()
    if doctor is None:
        raise HTTPException(status_code=403, detail={"code": "DOCTOR_REQUIRED", "message": "Doctor profile missing."})

    pred = (await db.execute(select(ModelPrediction).where(ModelPrediction.id == prediction_id))).scalar_one_or_none()
    if pred is None:
        raise HTTPException(
            status_code=404, detail={"code": "PREDICTION_NOT_FOUND", "message": "Prediction not found."}
        )

    review = PredictionReview(
        prediction_id=pred.id,
        reviewer_doctor_id=doctor.id,
        decision=payload.decision,
        review_notes=payload.review_notes.strip(),
        released_to_patient=payload.released_to_patient,
    )
    db.add(review)
    job = (await db.execute(select(InferenceJob).where(InferenceJob.id == pred.job_id))).scalar_one_or_none()
    if job is not None:
        job.status = "reviewed"
        study = (await db.execute(select(ImagingStudy).where(ImagingStudy.id == job.study_id))).scalar_one_or_none()
        if study is not None and payload.released_to_patient:
            patient = (await db.execute(select(Patient).where(Patient.id == study.patient_id))).scalar_one_or_none()
            if patient and patient.user_id:
                db.add(
                    Notification(
                        hospital_id=user.hospital_id,
                        user_id=patient.user_id,
                        category="imaging_report",
                        severity="info",
                        title="Clinician-Reviewed Imaging Report Available",
                        body="Your doctor has completed and released an imaging review in your portal.",
                    )
                )

    await db.commit()
    return {"review_id": review.id, "decision": review.decision, "released_to_patient": review.released_to_patient}


@router.get("/imaging/patient/{patient_id}/released")
async def list_patient_released_imaging(
    patient_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, object]]:
    roles = {r.name for r in user.roles}
    if not (roles & {"doctor", "patient"}):
        raise HTTPException(status_code=403, detail={"code": "FORBIDDEN", "message": "Imaging access denied."})

    patient = (
        await db.execute(select(Patient).where(Patient.id == patient_id, Patient.hospital_id == user.hospital_id))
    ).scalar_one_or_none()
    if patient is None:
        raise HTTPException(status_code=404, detail={"code": "PATIENT_NOT_FOUND", "message": "Patient not found."})
    if "doctor" not in roles and patient.user_id != user.id:
        raise HTTPException(
            status_code=403, detail={"code": "FORBIDDEN", "message": "Cannot access other patient reports."}
        )

    stmt = (
        select(PredictionReview, ModelPrediction, ImagingStudy)
        .join(ModelPrediction, PredictionReview.prediction_id == ModelPrediction.id)
        .join(InferenceJob, ModelPrediction.job_id == InferenceJob.id)
        .join(ImagingStudy, InferenceJob.study_id == ImagingStudy.id)
        .where(
            ImagingStudy.patient_id == patient.id,
            PredictionReview.released_to_patient.is_(True),
        )
    )
    rows = (await db.execute(stmt)).all()
    return [
        {
            "study_id": study.id,
            "modality": study.modality,
            "clinical_indication": study.clinical_indication,
            "decision": rev.decision,
            "review_notes": rev.review_notes,
            "reviewed_at": rev.reviewed_at.isoformat(),
            "disclaimer": PRELIMINARY_DISCLAIMER,
        }
        for rev, _pred, study in rows
    ]
