FROM python:3.12-slim AS base

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

RUN groupadd --system appgroup && useradd --system --gid appgroup --create-home appuser

COPY pyproject.toml ./
COPY app ./app

RUN pip install --upgrade pip && pip install . && chown -R appuser:appgroup /app

USER appuser

CMD ["celery", "-A", "app.celery_app", "worker", "--loglevel=info"]
