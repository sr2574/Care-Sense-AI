import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from app.core.config import get_settings
from app.core.database import AsyncSessionLocal, Base, engine
from app.core.logging import TraceIdMiddleware, configure_logging, trace_id_ctx
from app.modules.assistant_router import router as assistant_router
from app.modules.auth.router import router as auth_router
from app.modules.automation_interop_router import router as automation_interop_router
from app.modules.hms.billing_router import router as billing_router
from app.modules.hms.clinical_router import router as clinical_router
from app.modules.hms.inpatient_router import router as inpatient_router
from app.modules.hms.operations_router import router as operations_router
from app.modules.hms.patients_router import router as patients_router
from app.modules.imaging_router import router as imaging_router
from app.modules.notifications_router import router as notifications_router
from app.modules.recovery_router import router as recovery_router
from app.modules.users.router import router as users_router


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = "camera=(), geolocation=()"
        return response


@asynccontextmanager
async def _lifespan(_app: FastAPI):
    settings = get_settings()
    is_managed = bool(os.getenv("VERCEL") or os.getenv("RENDER"))
    if is_managed and settings.database_url.startswith("sqlite"):
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
    if is_managed and os.getenv("AUTO_SEED_DEMO", "true").lower() == "true":
        from app.seed import seed_foundation

        async with AsyncSessionLocal() as session:
            await seed_foundation(session)
    yield


def create_app() -> FastAPI:
    configure_logging()
    settings = get_settings()

    app = FastAPI(
        title=settings.app_name,
        version="0.2.0",
        openapi_url="/api/v1/openapi.json",
        docs_url="/api/v1/docs",
        lifespan=_lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=[
            "Content-Type",
            "X-Trace-Id",
            "Idempotency-Key",
            "X-CareSense-Role",
            "X-CareSense-User-Email",
        ],
    )
    app.add_middleware(SecurityHeadersMiddleware)
    app.add_middleware(TraceIdMiddleware)

    @app.exception_handler(HTTPException)
    async def structured_http_exception(_request: Request, exc: HTTPException) -> JSONResponse:
        detail = exc.detail if isinstance(exc.detail, dict) else {"message": str(exc.detail)}
        return JSONResponse(
            status_code=exc.status_code,
            content={
                "error": {
                    "code": detail.get("code", f"HTTP_{exc.status_code}"),
                    "message": detail.get("message", "Request error."),
                    "trace_id": trace_id_ctx.get(),
                }
            },
        )

    @app.get("/api/v1/health", tags=["System"])
    async def health() -> dict[str, str]:
        return {"status": "ok", "service": "care-sense-api", "environment": settings.environment}

    app.include_router(auth_router, prefix="/api/v1")
    app.include_router(users_router, prefix="/api/v1")
    app.include_router(notifications_router, prefix="/api/v1")
    app.include_router(patients_router, prefix="/api/v1")
    app.include_router(operations_router, prefix="/api/v1")
    app.include_router(inpatient_router, prefix="/api/v1")
    app.include_router(clinical_router, prefix="/api/v1")
    app.include_router(billing_router, prefix="/api/v1")
    app.include_router(imaging_router, prefix="/api/v1")
    app.include_router(recovery_router, prefix="/api/v1")
    app.include_router(assistant_router, prefix="/api/v1")
    app.include_router(automation_interop_router, prefix="/api/v1")
    return app


app = create_app()
