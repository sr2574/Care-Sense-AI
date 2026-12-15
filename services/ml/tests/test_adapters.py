import io
from pathlib import Path

import pytest
from adapters.base import UnconfiguredModelAdapter
from adapters.brain_tumor_pytorch import (
    MAX_IMAGE_BYTES,
    TORCH_AVAILABLE,
    BrainTumorPyTorchAdapter,
)
from fastapi.testclient import TestClient
from main import ARTIFACTS_DIR, app, create_ml_app
from PIL import Image


def test_unconfigured_adapter_reports_blocked_honestly() -> None:
    adapter = UnconfiguredModelAdapter()
    health = adapter.health_check()
    assert health.ready is False
    assert health.status == "blocked_missing_artifact"


def test_ready_endpoint_reflects_artifact_availability(tmp_path: Path) -> None:
    unconfigured_app = create_ml_app(tmp_path)
    with TestClient(unconfigured_app) as client:
        health_resp = client.get("/health")
        assert health_resp.status_code == 200
        assert health_resp.json()["ready"] is False
        assert health_resp.headers["cache-control"] == "no-store"

        ready_resp = client.get("/ready")
        assert ready_resp.status_code == 503
        assert ready_resp.json()["ready"] is False


def test_ml_health_and_predict_with_trained_weights() -> None:
    classifier_pt = ARTIFACTS_DIR / "tumor_classifier.pt"
    if not TORCH_AVAILABLE or not classifier_pt.exists():
        pytest.skip("PyTorch runtime or local tumor_classifier.pt weights unavailable in slim/CI environment.")

    with TestClient(app) as client:
        health_resp = client.get("/health")
        assert health_resp.status_code == 200
        health_data = health_resp.json()
        assert health_data["ready"] is True
        assert health_data["status"] == "active"

        ready_resp = client.get("/ready")
        assert ready_resp.status_code == 200
        assert ready_resp.json()["ready"] is True

        buf = io.BytesIO()
        Image.new("L", (224, 224), color=110).save(buf, format="PNG")
        pred_resp = client.post(
            "/predict",
            files={"file": ("synthetic_slice.png", buf.getvalue(), "image/png")},
        )
        assert pred_resp.status_code == 200
        assert pred_resp.headers["cache-control"] == "no-store"
        payload = pred_resp.json()
        assert payload["predicted_class"] in {"glioma", "meningioma", "no_tumor", "pituitary"}
        assert 0.0 <= payload["confidence"] <= 1.0
        assert set(payload["probabilities"].keys()) == {"glioma", "meningioma", "no_tumor", "pituitary"}
        assert isinstance(payload["tumor_detected"], bool)
        assert isinstance(payload["overlay_png_base64"], str) and len(payload["overlay_png_base64"]) > 50


def test_full_pytorch_pipeline_with_synthetic_checkpoint(tmp_path: Path) -> None:
    if not TORCH_AVAILABLE:
        pytest.skip("PyTorch runtime unavailable in slim/CI environment.")

    import torch
    from adapters.brain_tumor_pytorch import DEFAULT_CLASS_NAMES, UNet
    from torch import nn
    from torchvision import models

    clf = models.efficientnet_b3(weights=None)
    clf.classifier[1] = nn.Linear(clf.classifier[1].in_features, len(DEFAULT_CLASS_NAMES))
    torch.save(
        {"model_state": clf.state_dict(), "class_names": DEFAULT_CLASS_NAMES},
        tmp_path / "tumor_classifier.pt",
    )

    unet = UNet(base=24)
    torch.save({"model_state": unet.state_dict(), "base": 24}, tmp_path / "tumor_segmentation_unet.pt")
    (tmp_path / "threshold.json").write_text('{"threshold": 0.35}', encoding="utf-8")

    test_app = create_ml_app(tmp_path)
    with TestClient(test_app) as client:
        ready_resp = client.get("/ready")
        assert ready_resp.status_code == 200
        ready_json = ready_resp.json()
        assert ready_json["ready"] is True
        assert ready_json["models"]["classifier_loaded"] is True
        assert ready_json["models"]["segmentation_loaded"] is True

        buf = io.BytesIO()
        Image.new("L", (224, 224), color=128).save(buf, format="PNG")
        pred_resp = client.post(
            "/predict",
            files={"file": ("mri_test.png", buf.getvalue(), "image/png")},
        )
        assert pred_resp.status_code == 200
        payload = pred_resp.json()
        assert payload["predicted_class"] in set(DEFAULT_CLASS_NAMES)
        assert set(payload["probabilities"].keys()) == set(DEFAULT_CLASS_NAMES)
        assert isinstance(payload["overlay_png_base64"], str) and len(payload["overlay_png_base64"]) > 50

        oversized = b"\x89PNG\r\n\x1a\n" + (b"\x00" * MAX_IMAGE_BYTES)
        too_big = client.post(
            "/predict",
            files={"file": ("huge.png", oversized, "image/png")},
        )
        assert too_big.status_code == 413

        bad_magic = client.post(
            "/predict",
            files={"file": ("bad.png", b"not-an-image", "image/png")},
        )
        assert bad_magic.status_code == 400


def test_ml_rejects_corrupt_image() -> None:
    with TestClient(app) as client:
        resp = client.post(
            "/predict",
            files={"file": ("bad.png", b"not-an-image", "image/png")},
        )
        expected_status = 400 if (TORCH_AVAILABLE and (ARTIFACTS_DIR / "tumor_classifier.pt").exists()) else 503
        assert resp.status_code == expected_status
        assert BrainTumorPyTorchAdapter is not None
