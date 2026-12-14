import io
from pathlib import Path

from fastapi.testclient import TestClient
from PIL import Image

from adapters.base import UnconfiguredModelAdapter
from main import ARTIFACTS_DIR, app


def test_unconfigured_adapter_reports_blocked_honestly() -> None:
    adapter = UnconfiguredModelAdapter()
    health = adapter.health_check()
    assert health.ready is False
    assert health.status == "blocked_missing_artifact"


def test_ml_health_and_predict_with_trained_weights() -> None:
    classifier_pt = ARTIFACTS_DIR / "tumor_classifier.pt"
    assert classifier_pt.exists(), "Expected trained tumor_classifier.pt in services/ml/artifacts"

    with TestClient(app) as client:
        health_resp = client.get("/health")
        assert health_resp.status_code == 200
        health_data = health_resp.json()
        assert health_data["ready"] is True
        assert health_data["status"] == "active"

        buf = io.BytesIO()
        Image.new("L", (224, 224), color=110).save(buf, format="PNG")
        pred_resp = client.post(
            "/predict",
            files={"file": ("synthetic_slice.png", buf.getvalue(), "image/png")},
        )
        assert pred_resp.status_code == 200
        payload = pred_resp.json()
        assert payload["predicted_class"] in {"glioma", "meningioma", "no_tumor", "pituitary"}
        assert 0.0 <= payload["confidence"] <= 1.0
        assert set(payload["probabilities"].keys()) == {"glioma", "meningioma", "no_tumor", "pituitary"}
        assert isinstance(payload["tumor_detected"], bool)
        assert isinstance(payload["overlay_png_base64"], str) and len(payload["overlay_png_base64"]) > 50


def test_ml_rejects_corrupt_image() -> None:
    with TestClient(app) as client:
        resp = client.post(
            "/predict",
            files={"file": ("bad.png", b"not-an-image", "image/png")},
        )
        assert resp.status_code == 400
