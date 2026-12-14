.PHONY: help up down logs build api-install api-lint api-test api-migrate api-seed web-install web-lint web-typecheck web-test web-build lint test

help:
	@echo "CARE-SENSE AI — Common Commands"
	@echo "  make up             Start full stack via docker-compose"
	@echo "  make down           Stop docker-compose stack"
	@echo "  make build          Build all container images"
	@echo "  make lint           Run frontend and backend linters"
	@echo "  make test           Run frontend and backend test suites"
	@echo "  make api-install    Install API + dev deps from pyproject.toml"
	@echo "  make api-migrate    Run Alembic migrations to head"
	@echo "  make api-seed       Seed demo hospital data"
	@echo "  make web-install    Install web dependencies (with optional native bindings)"
	@echo "  make web-build      Build production Next.js app"

up:
	docker compose up --build -d

down:
	docker compose down

logs:
	docker compose logs -f

build:
	docker compose build

api-install:
	cd services/api && python -m pip install -e ".[dev]"

api-lint:
	cd services/api && ruff check app tests

api-test:
	cd services/api && pytest -v

api-migrate:
	cd services/api && alembic upgrade head

api-seed:
	cd services/api && python -m app.seed

web-install:
	cd apps/web && npm install --include=optional

web-lint:
	cd apps/web && npm run lint

web-typecheck:
	cd apps/web && npm run typecheck

web-test:
	cd apps/web && npm test

web-build:
	cd apps/web && npm run build

lint: api-lint web-typecheck web-lint

test: api-test web-test
