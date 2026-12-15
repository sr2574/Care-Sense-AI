from __future__ import annotations

import base64
import hashlib
import io
import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from PIL import Image, UnidentifiedImageError

try:
    import numpy as np
    import torch
    import torch.nn as nn
    from torchvision import models, transforms

    TORCH_AVAILABLE = True
    NORM = transforms.Normalize([0.485, 0.485, 0.485], [0.229, 0.229, 0.229])
except ImportError:  # pragma: no cover - slim serverless runtime without PyTorch
    np = None  # type: ignore[assignment]
    torch = None  # type: ignore[assignment]
    nn = None  # type: ignore[assignment]
    models = None  # type: ignore[assignment]
    transforms = None  # type: ignore[assignment]
    TORCH_AVAILABLE = False
    NORM = None

from adapters.base import AdapterHealth, ModelVersionConfig

DEFAULT_CLASS_NAMES = ["glioma", "meningioma", "no_tumor", "pituitary"]
TYPE_TEXT = {
    "glioma": "GLIOMA",
    "meningioma": "MENINGIOMA",
    "no_tumor": "NO TUMOR DETECTED",
    "pituitary": "PITUITARY TUMOR",
}
UNET_SIZE = 192
DEFAULT_THRESHOLD = 0.35
MAX_IMAGE_BYTES = 10 * 1024 * 1024  # 10 MB
Image.MAX_IMAGE_PIXELS = 25_000_000  # Decompression-bomb guard


if TORCH_AVAILABLE:

    class DoubleConv(nn.Module):
        def __init__(self, in_ch: int, out_ch: int) -> None:
            super().__init__()
            self.block = nn.Sequential(
                nn.Conv2d(in_ch, out_ch, 3, padding=1, bias=False),
                nn.BatchNorm2d(out_ch),
                nn.ReLU(inplace=True),
                nn.Conv2d(out_ch, out_ch, 3, padding=1, bias=False),
                nn.BatchNorm2d(out_ch),
                nn.ReLU(inplace=True),
            )

        def forward(self, x: torch.Tensor) -> torch.Tensor:
            return self.block(x)

    class UNet(nn.Module):
        def __init__(self, in_ch: int = 1, out_ch: int = 1, base: int = 24) -> None:
            super().__init__()
            self.enc1 = DoubleConv(in_ch, base)
            self.enc2 = DoubleConv(base, base * 2)
            self.enc3 = DoubleConv(base * 2, base * 4)
            self.enc4 = DoubleConv(base * 4, base * 8)
            self.pool = nn.MaxPool2d(2)
            self.bottleneck = DoubleConv(base * 8, base * 16)
            self.up4 = nn.ConvTranspose2d(base * 16, base * 8, 2, stride=2)
            self.dec4 = DoubleConv(base * 16, base * 8)
            self.up3 = nn.ConvTranspose2d(base * 8, base * 4, 2, stride=2)
            self.dec3 = DoubleConv(base * 8, base * 4)
            self.up2 = nn.ConvTranspose2d(base * 4, base * 2, 2, stride=2)
            self.dec2 = DoubleConv(base * 4, base * 2)
            self.up1 = nn.ConvTranspose2d(base * 2, base, 2, stride=2)
            self.dec1 = DoubleConv(base * 2, base)
            self.head = nn.Conv2d(base, out_ch, 1)

        def forward(self, x: torch.Tensor) -> torch.Tensor:
            e1 = self.enc1(x)
            e2 = self.enc2(self.pool(e1))
            e3 = self.enc3(self.pool(e2))
            e4 = self.enc4(self.pool(e3))
            b = self.bottleneck(self.pool(e4))
            d4 = self.dec4(torch.cat([self.up4(b), e4], 1))
            d3 = self.dec3(torch.cat([self.up3(d4), e3], 1))
            d2 = self.dec2(torch.cat([self.up2(d3), e2], 1))
            d1 = self.dec1(torch.cat([self.up1(d2), e1], 1))
            return self.head(d1)
else:

    class DoubleConv:  # type: ignore[no-redef]
        pass

    class UNet:  # type: ignore[no-redef]
        pass


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def render_red_heat_overlay(gray_img: Image.Image, mask: np.ndarray) -> str:
    gray = np.asarray(gray_img.convert("L"), dtype=np.float32)
    base = np.stack([gray] * 3, axis=-1)
    heat = np.clip(mask.astype(np.float32), 0.0, 1.0) ** 0.8
    red = np.zeros_like(base)
    red[:, :, 0] = 255.0
    blended = (base * (1.0 - 0.75 * heat[..., None]) + red * (0.75 * heat[..., None])).astype(
        np.uint8
    )
    out = Image.fromarray(blended, mode="RGB")
    buf = io.BytesIO()
    out.save(buf, format="PNG")
    return base64.b64encode(buf.getvalue()).decode("ascii")


def _no_grad(fn: Any) -> Any:
    return torch.no_grad()(fn) if TORCH_AVAILABLE else fn


@dataclass
class LoadedArtifacts:
    classifier: Any
    class_names: list[str]
    unet: Any | None
    threshold: float
    classifier_sha256: str
    unet_sha256: str | None


class BrainTumorPyTorchAdapter:
    """Adapter for the trained EfficientNet-B3 classifier + 2D U-Net segmentation models."""

    format_name = "pytorch"

    def __init__(self, artifacts_dir: Path) -> None:
        self.artifacts_dir = artifacts_dir
        self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu") if TORCH_AVAILABLE else None
        self.config: ModelVersionConfig | None = None
        self.loaded: LoadedArtifacts | None = None
        self.load_error: str | None = (
            None
            if TORCH_AVAILABLE
            else "PyTorch runtime is not installed in this slim serverless deployment."
        )

    def try_load_default(self) -> None:
        if not TORCH_AVAILABLE:
            self.loaded = None
            self.load_error = "PyTorch runtime is not installed in this slim serverless deployment."
            return
        classifier_path = self.artifacts_dir / "tumor_classifier.pt"
        unet_path = self.artifacts_dir / "tumor_segmentation_unet.pt"
        threshold_path = self.artifacts_dir / "threshold.json"
        manifest_path = self.artifacts_dir / "manifest.json"

        if not classifier_path.exists():
            self.loaded = None
            self.load_error = f"Classifier weights not found at {classifier_path}."
            return

        threshold = DEFAULT_THRESHOLD
        if threshold_path.exists():
            try:
                threshold_data = json.loads(threshold_path.read_text(encoding="utf-8-sig"))
                threshold = float(threshold_data.get("threshold", DEFAULT_THRESHOLD))
            except (OSError, ValueError, TypeError):
                threshold = DEFAULT_THRESHOLD

        expected_clf_sha: str | None = None
        expected_unet_sha: str | None = None
        if manifest_path.exists():
            try:
                manifest_data = json.loads(manifest_path.read_text(encoding="utf-8-sig"))
                expected_clf_sha = manifest_data.get("tumor_classifier_sha256")
                expected_unet_sha = manifest_data.get("tumor_segmentation_unet_sha256")
                if "segmentation_threshold" in manifest_data and not threshold_path.exists():
                    threshold = float(manifest_data["segmentation_threshold"])
            except (OSError, ValueError, TypeError):
                expected_clf_sha = None
                expected_unet_sha = None

        try:
            clf_sha = expected_clf_sha or sha256_file(classifier_path)
            cfg = ModelVersionConfig(
                slug="brain-tumour-mri-classifier",
                version="1.0.0-efficientnet-b3-unet",
                artifact_format="pytorch",
                input_width=224,
                input_height=224,
                class_mapping={i: name for i, name in enumerate(DEFAULT_CLASS_NAMES)},
                expected_sha256=clf_sha,
            )
            self.load(
                classifier_path,
                cfg,
                unet_path=unet_path if unet_path.exists() else None,
                threshold=threshold,
                expected_unet_sha256=expected_unet_sha,
            )
        except Exception as exc:  # pragma: no cover - defensive runtime guard
            self.loaded = None
            self.load_error = str(exc)

    def load(
        self,
        artifact_path: Path,
        config: ModelVersionConfig,
        *,
        unet_path: Path | None = None,
        threshold: float = DEFAULT_THRESHOLD,
        expected_unet_sha256: str | None = None,
    ) -> None:
        if not TORCH_AVAILABLE:
            raise RuntimeError("PyTorch runtime is not installed in this slim serverless deployment.")
        if not artifact_path.exists():
            raise FileNotFoundError(f"Classifier artifact missing: {artifact_path}")

        actual_sha = sha256_file(artifact_path)
        if config.expected_sha256 and actual_sha != config.expected_sha256:
            raise ValueError("Classifier SHA-256 checksum mismatch.")

        ckpt = torch.load(artifact_path, map_location=self.device, weights_only=False)
        class_names = list(ckpt.get("class_names", DEFAULT_CLASS_NAMES))
        classifier = models.efficientnet_b3(weights=None)
        classifier.classifier[1] = nn.Linear(classifier.classifier[1].in_features, len(class_names))
        classifier.load_state_dict(ckpt["model_state"])
        classifier.to(self.device).eval()

        unet: nn.Module | None = None
        unet_sha: str | None = None
        if unet_path is not None and unet_path.exists():
            unet_sha = sha256_file(unet_path)
            if expected_unet_sha256 and unet_sha != expected_unet_sha256:
                raise ValueError("Segmentation U-Net SHA-256 checksum mismatch.")
            unet_ckpt = torch.load(unet_path, map_location=self.device, weights_only=False)
            unet = UNet(base=int(unet_ckpt.get("base", 24))).to(self.device).eval()
            unet.load_state_dict(unet_ckpt["model_state"])

        self.config = config
        self.loaded = LoadedArtifacts(
            classifier=classifier,
            class_names=class_names,
            unet=unet,
            threshold=threshold,
            classifier_sha256=actual_sha,
            unet_sha256=unet_sha,
        )
        self.load_error = None

    def health_check(self) -> AdapterHealth:
        if self.loaded is None:
            return AdapterHealth(
                ready=False,
                status="blocked_missing_artifact",
                reason=self.load_error or "Trained model weights have not been loaded.",
            )
        models_desc = (
            "EfficientNet-B3 classifier + 2D U-Net segmentation"
            if self.loaded.unet
            else "EfficientNet-B3 classifier"
        )
        return AdapterHealth(
            ready=True,
            status="active",
            reason=f"Loaded {models_desc} on {self.device.type}.",
        )

    def validate_input(self, image_bytes: bytes) -> Image.Image:
        if not image_bytes or len(image_bytes) > MAX_IMAGE_BYTES:
            raise ValueError("MRI image payload must be between 1 byte and 10 MB.")
        is_png = image_bytes.startswith(b"\x89PNG\r\n\x1a\n")
        is_jpeg = image_bytes.startswith(b"\xff\xd8\xff")
        if not (is_png or is_jpeg):
            raise ValueError("Only verified PNG or JPEG 2D MRI images are supported.")
        try:
            with Image.open(io.BytesIO(image_bytes)) as img:
                img.verify()
            with Image.open(io.BytesIO(image_bytes)) as img:
                return img.convert("L")
        except (UnidentifiedImageError, Image.DecompressionBombError, OSError) as exc:
            raise ValueError("Invalid or corrupt MRI image.") from exc

    def preprocess(self, image: Image.Image) -> list[torch.Tensor]:
        tensors: list[torch.Tensor] = []
        for size in (224, 256):
            for flip in (False, True):
                aug = image.transpose(Image.FLIP_LEFT_RIGHT) if flip else image
                layers: list[Any] = [
                    transforms.Grayscale(num_output_channels=3),
                    transforms.Resize((size, size)),
                ]
                if size != 224:
                    layers.append(transforms.CenterCrop(224))
                layers.extend([transforms.ToTensor(), NORM])
                tensors.append(transforms.Compose(layers)(aug).unsqueeze(0).to(self.device))
        return tensors

    @_no_grad
    def predict(self, tensor: list[Any]) -> np.ndarray:
        if self.loaded is None:
            raise RuntimeError("Model artifacts are not loaded.")
        probs = []
        for view in tensor:
            logits = self.loaded.classifier(view)
            probs.append(torch.softmax(logits.float(), dim=1).cpu().numpy()[0])
        return np.mean(probs, axis=0)

    @_no_grad
    def segment(self, gray_img: Image.Image) -> tuple[np.ndarray, float, int]:
        if self.loaded is None or self.loaded.unet is None:
            empty = np.zeros((gray_img.height, gray_img.width), dtype=bool)
            return empty, 0.0, 0
        arr = np.asarray(gray_img.convert("L"), dtype=np.float32)
        vals = arr[arr > 0]
        if vals.size:
            lo, hi = np.percentile(vals, [1, 99])
            arr = np.clip(arr, lo, hi) / max(float(hi), 1e-6)
        small = Image.fromarray((arr * 255).astype(np.uint8)).resize(
            (UNET_SIZE, UNET_SIZE), Image.BILINEAR
        )
        tensor = torch.from_numpy(np.asarray(small, dtype=np.float32) / 255.0)[None, None].to(
            self.device
        )
        prob = torch.sigmoid(self.loaded.unet(tensor))[0, 0].cpu().numpy()
        prob_img = Image.fromarray((prob * 255).astype(np.uint8)).resize(
            gray_img.size, Image.BILINEAR
        )
        prob_full = np.asarray(prob_img, dtype=np.float32) / 255.0
        mask = prob_full > self.loaded.threshold
        area_px = int(mask.sum())
        est_cm3 = round(area_px * 5.0 / 1000.0, 2)
        return mask, est_cm3, area_px

    def interpret_output(self, raw: np.ndarray, class_mapping: dict[int, str]) -> dict[str, Any]:
        names = [class_mapping[i] for i in sorted(class_mapping)]
        pred_idx = int(np.argmax(raw))
        pred = names[pred_idx]
        conf = float(raw[pred_idx])
        probs_dict = {names[i]: round(float(raw[i]), 4) for i in range(len(names))}
        top2 = sorted(zip(names, raw, strict=True), key=lambda kv: -kv[1])[:2]
        uncertainty_reasons: list[str] = []
        if len(top2) == 2 and (float(top2[0][1]) - float(top2[1][1])) < 0.15:
            uncertainty_reasons.append(
                f"Top-2 classes are close ({top2[0][0]}={top2[0][1]:.2f} vs {top2[1][0]}={top2[1][1]:.2f}); "
                "review additional T1c axial slices."
            )
        return {
            "predicted_class": pred,
            "display_label": TYPE_TEXT.get(pred, pred.upper()),
            "confidence": round(conf, 4),
            "probabilities": probs_dict,
            "uncertainty_reasons": uncertainty_reasons,
        }

    def analyze_image(self, image_bytes: bytes) -> dict[str, Any]:
        if self.loaded is None:
            raise RuntimeError(self.load_error or "Model artifacts are not loaded.")
        gray_img = self.validate_input(image_bytes)
        views = self.preprocess(gray_img)
        raw_probs = self.predict(views)
        class_mapping = {i: name for i, name in enumerate(self.loaded.class_names)}
        interpreted = self.interpret_output(raw_probs, class_mapping)

        mask, est_cm3, area_px = self.segment(gray_img)
        mask_positive = bool(mask.any())
        pred = str(interpreted["predicted_class"])
        classifier_tumor = pred != "no_tumor"
        tumor_detected = mask_positive or classifier_tumor
        conflict_detected = bool(mask_positive and not classifier_tumor)

        uncertainty_reasons = list(interpreted["uncertainty_reasons"])
        if conflict_detected:
            interpreted["display_label"] = "UNDETERMINED (mask positive, type uncertain)"
            uncertainty_reasons.insert(
                0,
                "Segmentation U-Net detected a lesion region while the 2D classifier leaned toward no_tumor "
                "(common on plain-T1 non-contrast scans); clinician verification on T1c slices is required.",
            )

        overlay_b64 = render_red_heat_overlay(gray_img, mask) if self.loaded.unet is not None else None

        return {
            "predicted_class": pred,
            "display_label": interpreted["display_label"],
            "confidence": interpreted["confidence"],
            "probabilities": interpreted["probabilities"],
            "tumor_detected": tumor_detected,
            "mask_positive": mask_positive,
            "conflict_detected": conflict_detected,
            "tumor_area_px": area_px,
            "estimated_volume_cm3": est_cm3,
            "segmentation_threshold": self.loaded.threshold,
            "uncertainty_note": " ".join(uncertainty_reasons)
            if uncertainty_reasons
            else "Model outputs are preliminary decision support only; requires clinician verification.",
            "overlay_png_base64": overlay_b64,
            "model_metadata": {
                "classifier": "EfficientNet-B3 (4-class TTA)",
                "segmentation": "2D U-Net (base=24, 192x192)" if self.loaded.unet is not None else None,
                "classifier_sha256": self.loaded.classifier_sha256,
                "unet_sha256": self.loaded.unet_sha256,
            },
        }
