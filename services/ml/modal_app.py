from __future__ import annotations

import hashlib
import json
import logging
import os
import shutil
import sys
import tempfile
from pathlib import Path, PurePosixPath

import modal

ML_DIR = Path(__file__).resolve().parent
APP_NAME = "care-sense-ml"
VOLUME_NAME = "caresense-ml-artifacts"
REMOTE_APP_DIR = "/app"
REMOTE_BAKED_ARTIFACTS = PurePosixPath("/app/artifacts")
REMOTE_VOLUME_ARTIFACTS = PurePosixPath("/vol/artifacts")
REMOTE_RUNTIME_ARTIFACTS = PurePosixPath("/app/.runtime_artifacts")

logger = logging.getLogger("care-sense-ml.modal")
if not logger.handlers:
    handler = logging.StreamHandler()
    handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(name)s: %(message)s"))
    logger.addHandler(handler)
logger.setLevel(logging.INFO)
logger.propagate = False

app = modal.App(APP_NAME)
artifacts_volume = modal.Volume.from_name(VOLUME_NAME, create_if_missing=True)

# CPU-only PyTorch wheels keep image size small (~700 MB vs ~3.5 GB CUDA), minimize cold starts,
# and stay comfortably within Modal's Starter free credits ($30/mo).
ml_image = (
    modal.Image.debian_slim(python_version="3.12")
    .pip_install(
        "fastapi>=0.115.0,<1.0",
        "python-multipart>=0.0.12",
        "pillow>=11.0.0",
        "numpy>=2.0.0,<3.0",
    )
    .pip_install(
        "torch>=2.5.0,<2.7",
        "torchvision>=0.20.0,<0.22",
        extra_index_url="https://download.pytorch.org/whl/cpu",
    )
    .add_local_file(ML_DIR / "main.py", remote_path=f"{REMOTE_APP_DIR}/main.py", copy=True)
    .add_local_dir(
        ML_DIR / "adapters",
        remote_path=f"{REMOTE_APP_DIR}/adapters",
        copy=True,
        ignore=["__pycache__", "*.pyc"],
    )
    .add_local_dir(
        ML_DIR / "artifacts",
        remote_path=REMOTE_BAKED_ARTIFACTS.as_posix(),
        copy=True,
    )
)

# Separate slim image for one-time artifact synchronization from Google Drive into the Modal Volume.
sync_image = modal.Image.debian_slim(python_version="3.12").pip_install("gdown>=5.2.0")


def _sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def _resolve_runtime_artifacts_dir() -> Path:
    """Resolve active artifact directory, preferring baked artifacts then persistent Modal Volume."""
    baked_dir = Path(REMOTE_BAKED_ARTIFACTS.as_posix())
    vol_dir = Path(REMOTE_VOLUME_ARTIFACTS.as_posix())
    runtime_dir = Path(REMOTE_RUNTIME_ARTIFACTS.as_posix())

    if (baked_dir / "tumor_classifier.pt").exists():
        return baked_dir

    if (vol_dir / "tumor_classifier.pt").exists():
        runtime_dir.mkdir(parents=True, exist_ok=True)
        for name in ("manifest.json", "threshold.json"):
            src = vol_dir / name if (vol_dir / name).exists() else baked_dir / name
            dst = runtime_dir / name
            if src.exists() and not dst.exists():
                dst.symlink_to(src)
        for weight_name in ("tumor_classifier.pt", "tumor_segmentation_unet.pt"):
            vol_file = vol_dir / weight_name
            dst_file = runtime_dir / weight_name
            if vol_file.exists() and not dst_file.exists():
                dst_file.symlink_to(vol_file)
        return runtime_dir

    return baked_dir


@app.cls(
    image=ml_image,
    cpu=1.0,
    memory=2048,
    min_containers=0,
    max_containers=2,
    scaledown_window=120,
    timeout=120,
    startup_timeout=120,
    volumes={REMOTE_VOLUME_ARTIFACTS.as_posix(): artifacts_volume},
    env={
        "OMP_NUM_THREADS": "1",
        "MKL_NUM_THREADS": "1",
        "TORCH_NUM_THREADS": "1",
        "PYTHONDONTWRITEBYTECODE": "1",
        "PYTHONUNBUFFERED": "1",
    },
)
@modal.concurrent(max_inputs=2, target_inputs=1)
class BrainTumorInferenceService:
    """Authenticated serverless Brain Tumour MRI inference service on Modal."""

    @modal.enter()
    def load_models(self) -> None:
        if REMOTE_APP_DIR not in sys.path:
            sys.path.insert(0, REMOTE_APP_DIR)

        try:
            import torch

            torch.set_num_threads(1)
        except (ImportError, RuntimeError) as exc:
            logger.warning("Unable to configure torch CPU thread count: %s", exc)

        from adapters.brain_tumor_pytorch import BrainTumorPyTorchAdapter

        artifacts_dir = _resolve_runtime_artifacts_dir()
        os.environ["ML_ARTIFACTS_DIR"] = str(artifacts_dir)
        self.artifacts_dir = artifacts_dir
        self.adapter = BrainTumorPyTorchAdapter(artifacts_dir)
        self.adapter.try_load_default()
        health = self.adapter.health_check()
        logger.info("Model startup complete: ready=%s status=%s", health.ready, health.status)

    @modal.asgi_app(requires_proxy_auth=True)
    def web_app(self):
        if REMOTE_APP_DIR not in sys.path:
            sys.path.insert(0, REMOTE_APP_DIR)

        from main import create_ml_app

        return create_ml_app(self.artifacts_dir, preloaded_adapter=self.adapter)


@app.function(
    image=sync_image,
    cpu=1.0,
    memory=1024,
    timeout=300,
    volumes={REMOTE_VOLUME_ARTIFACTS.as_posix(): artifacts_volume},
)
def sync_weights_from_drive(manifest_json: str) -> dict[str, object]:
    """Download trained .pt weights from the manifest source folder into the Modal Volume and verify SHA-256."""
    import gdown

    manifest = json.loads(manifest_json.lstrip("\ufeff"))
    source_folder = manifest.get("source_folder")
    if not source_folder:
        raise ValueError("manifest.json does not define source_folder.")

    tmp_dl = Path(tempfile.mkdtemp(prefix="caresense_drive_weights_"))
    try:
        gdown.download_folder(url=source_folder, output=str(tmp_dl), quiet=False, use_cookies=False)

        expected = {
            "tumor_classifier.pt": manifest.get("tumor_classifier_sha256"),
            "tumor_segmentation_unet.pt": manifest.get("tumor_segmentation_unet_sha256"),
        }
        vol_dir = Path(REMOTE_VOLUME_ARTIFACTS.as_posix())
        synced: dict[str, str] = {}
        for filename, expected_sha in expected.items():
            matches = list(tmp_dl.rglob(filename))
            if not matches:
                raise FileNotFoundError(f"Expected {filename} in downloaded folder {source_folder}.")
            actual_sha = _sha256_file(matches[0])
            if expected_sha and actual_sha != expected_sha:
                raise ValueError(
                    f"SHA-256 mismatch for {filename}: expected {expected_sha}, got {actual_sha}."
                )
            vol_dir.mkdir(parents=True, exist_ok=True)
            shutil.copy2(matches[0], vol_dir / filename)
            synced[filename] = actual_sha

        for cfg_file in tmp_dl.rglob("threshold.json"):
            shutil.copy2(cfg_file, vol_dir / "threshold.json")
            break
        (vol_dir / "manifest.json").write_text(
            json.dumps(manifest, indent=2),
            encoding="utf-8",
        )
        artifacts_volume.commit()
        return {"volume": VOLUME_NAME, "synced": synced}
    finally:
        shutil.rmtree(tmp_dl, ignore_errors=True)


@app.local_entrypoint()
def main(from_drive: bool = False) -> None:
    """Upload local artifacts/*.pt (default) or sync from manifest source_folder (--from-drive) to Modal Volume."""
    artifacts_local = ML_DIR / "artifacts"
    manifest_path = artifacts_local / "manifest.json"
    manifest_text = manifest_path.read_text(encoding="utf-8-sig")

    if from_drive:
        result = sync_weights_from_drive.remote(manifest_text)
        print("Synced weights from Drive to Modal Volume:", json.dumps(result, indent=2))
        return

    manifest = json.loads(manifest_text)
    expected = {
        "tumor_classifier.pt": manifest.get("tumor_classifier_sha256"),
        "tumor_segmentation_unet.pt": manifest.get("tumor_segmentation_unet_sha256"),
    }
    to_upload: list[Path] = []
    for filename, expected_sha in expected.items():
        local_file = artifacts_local / filename
        if not local_file.exists():
            raise FileNotFoundError(
                f"Missing {local_file}. Place trained .pt weights in services/ml/artifacts/ "
                "or run: modal run services/ml/modal_app.py --from-drive"
            )
        actual_sha = _sha256_file(local_file)
        if expected_sha and actual_sha != expected_sha:
            raise ValueError(
                f"SHA-256 mismatch for {local_file}: expected {expected_sha}, got {actual_sha}."
            )
        to_upload.append(local_file)

    for cfg_name in ("manifest.json", "threshold.json"):
        cfg_path = artifacts_local / cfg_name
        if cfg_path.exists():
            to_upload.append(cfg_path)

    with artifacts_volume.batch_upload(force=True) as batch:
        for file_path in to_upload:
            batch.put_file(str(file_path), f"/{file_path.name}")
    print(f"Uploaded {len(to_upload)} verified artifact files to Modal Volume '{VOLUME_NAME}'.")
