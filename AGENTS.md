# AGENTS.md — TechScape

Project instructions and repository invariants for AI coding agents working in `TechScape` (Sri Lankan IT Labour Market Analytics Platform).

## Architecture Overview

- **`api/`**: FastAPI backend (`api/main.py`, `api/deps.py`) exposing `/api/*` endpoints (jobs, skills, macro indicators, pipeline runs/quarantine, market intelligence, LangGraph agent, monitoring).
- **`python/`**: Core Python 3.10+ platform:
  - `python/config.py`: `.env` loader and `LLMSettings` (`TECHSCAPE_LLM_PROVIDER` defaults to `mock` for deterministic offline execution).
  - `python/db/`: SQLAlchemy 2.0 ORM (`models.py`), SQLite engine/session with `PRAGMA foreign_keys = ON` and `WAL` mode (`session.py`), repository helpers (`repository.py`), and idempotent baseline seeding (`seed.py`). Default DB: `data/techscape.db`.
  - `python/ingestion/`, `python/preprocessing/`, `python/scrapers/`: Pydantic v2 validation, UTF-8/BOM hygiene, deduplication, run manifests (`data/manifests/`), dead-letter quarantine (`data/quarantine/`), and TopJobs LK / ITPro LK scrapers.
  - `python/ai/`: LangGraph research agent, LLM extractor/normalizers, RapidOCR flyer parser, and baseline evaluator.
  - `python/services/`: Domain services consumed by `api/main.py`.
  - `python/runner.py` & `python/audit.py`: End-to-end pipeline orchestrator and repository claims/portability auditor.
- **`R/`**: R 4.6.1 statistical pipeline (`01_import.R`–`13_run_complete_ecosystem.R`) answering RQ1–RQ8 and generating figures, tables, and findings in `outputs/`.
- **`frontend/`**: React 19 + TypeScript + Vite + Tailwind CSS v4 + shadcn/ui + Recharts SPA (11 pages). Vite proxies `/api` to `http://localhost:8000` in dev.
- **`dashboard/`**: Legacy standalone HTML/D3 (`dashboard/index.html`) and R Shiny (`dashboard/app.R`) views.
- **`data/`**: Tiered datasets (`real_sample/`, `live_feed/`, `synthetic/`, `reference/`, `raw/`, `processed/`, `manifests/`, `quarantine/`).
- **`tests/`**: Python `pytest` unit & integration suites (`tests/unit/`, `tests/integration/`, `tests/test_*.py`) and R `testthat` / data quality suites (`tests/testthat.R`, `tests/data_quality/`).

## Common Commands

Use `make <target>` on Unix/macOS or `.\make.ps1 <target>` on Windows PowerShell:

- **Setup**: `make setup` (installs `requirements-dev.txt` and R packages) / `npm --prefix frontend install`
- **Seed DB**: `python python/db/seed.py` (or `make db-seed`)
- **Run full pipeline**: `python python/runner.py` (or `make pipeline`)
- **Run Python tests**: `python -m pytest tests/ -v --tb=short` (or `make test-python`)
- **Run R tests**: `Rscript tests/testthat.R` (or `make test-r`)
- **Lint Python**: `python -m ruff check python/ tests/` (or `make lint`)
- **Audit repo integrity**: `python -m python.audit` (or `make audit`)
- **Frontend lint & build**: `npm --prefix frontend run lint` (`oxlint`) and `npm --prefix frontend run build` (`tsc -b && vite build`)
- **Dev servers**: `make run-api` (`uvicorn api.main:app --reload --port 8000`) and `make run-frontend` (`npm --prefix frontend run dev`)

## Critical Project Invariants

1. **Empirical Baseline Integrity (`data/real_sample/`)**:
   - The frozen empirical sample (`jobs_real_sample.csv`, `job_skills_real_sample.csv`) is verified ground truth (**80 jobs**, **290–291 skill rows**, zero synthetic flags, valid `http*` `source_url`, zero orphan `job_id` foreign keys). Never alter empirical baseline data or mix `synthetic` records into empirical findings or benchmarks—always isolate data via `dataset_tier` (`empirical_baseline`, `live_feed`, `synthetic`, `reference`).
2. **Audit Compliance (`python -m python.audit`)**:
   - CI checks `outputs/figures/*.png` (>= 27), `outputs/tables/*.csv` (>= 35), `outputs/findings/*.md` (>= 6), empirical CSV integrity, and portable links.
   - **Never** commit hardcoded local `file:///...` links or machine-specific absolute binary paths (such as `C:\Program Files\R`) in markdown, R, Python, or HTML files—use repo-relative paths.
3. **Database & Transactions (`python/db/`)**:
   - Always use `get_session()` from `python/db/session.py` (or FastAPI's dependency in `api/deps.py`) so SQLite pragmas (`foreign_keys = ON`, `WAL`, `busy_timeout = 5000`) and commit/rollback lifecycles are respected.
   - Preserve `job_raw_contents` and `job_versions` when updating ingested jobs; keep `python/db/seed.py` idempotent.
4. **LLM & Offline Test Safety**:
   - Keep `mock` as the default fallback in `python/config.py` (`TECHSCAPE_LLM_PROVIDER=mock`). Tests and CI must run cleanly offline without external API keys or live network calls.
   - Never commit `.env` or secrets (CI runs Gitleaks).
5. **Code Style & Frontend Design**:
   - **Python**: `ruff` config in `pyproject.toml` (`line-length = 100`, `target-version = "py311"`, rules `E`, `F`, `W`, `I`, ignoring `E501`, `E402`). Note that `python/` is an importable top-level package (`from python.db...`).
   - **Frontend (`frontend/`)**: Follow `DESIGN.md`—use shadcn/ui primitives (`@/components/ui/*`), Recharts inside `ChartContainer`, and semantic Tailwind/CSS variables (`bg-background`, `bg-card`, `text-foreground`, etc.) rather than raw hex colors in components.

## Verification Checklist Before Finishing Changes

- Python changes: run `python -m ruff check python/ tests/` and `python -m pytest tests/ -v --tb=short`.
- R / pipeline / docs / output changes: run `python -m python.audit` (and `Rscript tests/testthat.R` if R files changed).
- Frontend changes: run `npm --prefix frontend run lint` and `npm --prefix frontend run build`.
