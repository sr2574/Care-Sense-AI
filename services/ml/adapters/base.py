from dataclasses import dataclass
from pathlib import Path
from typing import Any, Protocol


@dataclass(frozen=True)
class ModelVersionConfig:
    slug: str
    version: str
    artifact_format: str
    input_width: int
    input_height: int
    class_mapping: dict[int, str]
    expected_sha256: str


@dataclass(frozen=True)
class AdapterHealth:
    ready: bool
    status: str
    reason: str | None = None


class BaseModelAdapter(Protocol):
    """Replaceable contract for Brain Tumour AI models once verified artifacts are supplied."""

    format_name: str

    def load(self, artifact_path: Path, config: ModelVersionConfig) -> None: ...
    def health_check(self) -> AdapterHealth: ...
    def validate_input(self, image_bytes: bytes) -> Any: ...
    def preprocess(self, image: Any) -> Any: ...
    def predict(self, tensor: Any) -> Any: ...
    def interpret_output(self, raw: Any, class_mapping: dict[int, str]) -> dict[str, Any]: ...


class UnconfiguredModelAdapter:
    """Honest Phase 1 placeholder while no trained model artifacts are present."""

    format_name = "unconfigured"

    def load(self, artifact_path: Path, config: ModelVersionConfig) -> None:
        raise RuntimeError(
            "No verified Brain Tumour model artifact has been configured for this environment."
        )

    def health_check(self) -> AdapterHealth:
        return AdapterHealth(
            ready=False,
            status="blocked_missing_artifact",
            reason="Trained model weights and preprocessing configuration have not been supplied yet.",
        )

    def validate_input(self, image_bytes: bytes) -> Any:
        raise NotImplementedError("Model artifact required before validating inference input.")

    def preprocess(self, image: Any) -> Any:
        raise NotImplementedError("Model artifact required before preprocessing.")

    def predict(self, tensor: Any) -> Any:
        raise NotImplementedError("Model artifact required before prediction.")

    def interpret_output(self, raw: Any, class_mapping: dict[int, str]) -> dict[str, Any]:
        raise NotImplementedError("Model artifact required before output interpretation.")
