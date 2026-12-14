from fastapi import FastAPI

from adapters.base import UnconfiguredModelAdapter

app = FastAPI(title="CARE-SENSE AI ML Service", version="0.1.0")
_adapter = UnconfiguredModelAdapter()


@app.get("/health")
def health() -> dict[str, object]:
    status = _adapter.health_check()
    return {
        "service": "care-sense-ml",
        "ready": status.ready,
        "status": status.status,
        "reason": status.reason,
    }
