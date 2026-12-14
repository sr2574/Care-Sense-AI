FROM python:3.12-slim AS base

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

# System dependencies for Pillow / Argon2 / asyncpg builds when wheels are unavailable
RUN apt-get update \
    && apt-get install -y --no-install-recommends libjpeg62-turbo zlib1g libpq5 \
    && rm -rf /var/lib/apt/lists/*

# Create non-root runtime user
RUN groupadd --system appgroup && useradd --system --gid appgroup --create-home appuser

# Install package dependencies from pyproject.toml
COPY pyproject.toml alembic.ini ./
COPY migrations ./migrations
COPY app ./app

RUN pip install --upgrade pip && pip install .

# Writable private storage directory for imaging uploads
RUN mkdir -p /app/.private_storage/imaging && chown -R appuser:appgroup /app

USER appuser

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD python -c "import os, urllib.request; urllib.request.urlopen(f'http://127.0.0.1:{os.getenv(\"PORT\", \"8000\")}/api/v1/health')" || exit 1

CMD ["sh", "-c", "alembic upgrade head && exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
