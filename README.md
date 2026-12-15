# TechScape: Sri Lankan IT Labour Market Analytics

**Full-stack empirical analytics, live ingestion, and market intelligence platform investigating the structural evolution of Sri Lanka's IT industry through verified job postings and macroeconomic indicators.**

[![Python](https://img.shields.io/badge/Python-3.10%2B-blue.svg)](python/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.110%2B-009688.svg)](api/)
[![React](https://img.shields.io/badge/React-19-61DAFB.svg)](frontend/)
[![R](https://img.shields.io/badge/R-4.6.1-blue.svg)](R/)
[![License](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](LICENSE)
[![Tests](https://img.shields.io/badge/Pytest-83%20Tests-brightgreen.svg)](#testing--quality-assurance)
[![Data Verified](https://img.shields.io/badge/Empirical_Baseline-80_Verified_Postings-success.svg)](data/real_sample/)

## Value Proposition

TechScape transforms fragmented job market data into actionable insights for IT students, educators, recruiters, and researchers. Anchored on a frozen empirical baseline of **80 verified job postings** and official macroeconomic indicators (DCS, CBSL, World Bank), it pairs a reproducible **R statistical pipeline** with a **Python/FastAPI backend**, **SQLite relational store**, **resilient live scrapers**, **LangGraph-powered research agent**, and a **React + TypeScript analytics application**.

---

## Key Capabilities

- **Empirical Statistical Pipeline (R):** 8 research questions (RQ1–RQ8) answered with non-parametric and parametric hypothesis tests (Kruskal-Wallis, Fisher's Exact, Pearson, Wilcoxon), producing **27 publication figures** (300 DPI PNG) and **35 structured CSV tables**.
- **Relational Persistence & Versioning:** SQLAlchemy 2.0 + SQLite (`WAL` mode) with 10 normalized tables, job version history, raw content preservation, and idempotent seeding.
- **Resilient Live Ingestion & OCR:** Automated scraping for TopJobs LK and ITPro LK, RapidOCR flyer text extraction, Pydantic v2 schema validation, deduplication, run manifests, and dead-letter quarantine with AI-assisted replay.
- **Market Intelligence & AI Research Agent:** Skill co-occurrence matrices, time-demand trends, emerging technology detection (baseline vs. live feed), and a LangGraph-backed / deterministic research agent (`mock` offline default or OpenAI-compatible API).
- **Modern Web Application & Legacy Dashboards:** 11-page React 19 + Vite + Tailwind CSS v4 + Recharts SPA (`frontend/`), plus standalone static HTML/D3 (`dashboard/index.html`) and R Shiny (`dashboard/app.R`) views.
- **Containerized & Reproducible:** Cross-platform `Makefile` / `make.ps1` task runners, `Dockerfile` + `docker-compose.yml`, and automated claims/link auditing.

---

## Quick Start

### 1. Setup Environment
```bash
# Unix / macOS / WSL:
make setup

# Windows PowerShell:
.\make.ps1 setup
```

Optionally copy `.env.example` to `.env` to configure an OpenAI-compatible LLM provider (defaults to `TECHSCAPE_LLM_PROVIDER=mock` for offline deterministic execution).

### 2. Seed Database & Run Analytical Pipeline
```bash
# Seed the SQLite database (data/techscape.db) with the empirical baseline
make db-seed          # or .\make.ps1 db-seed

# Run the full Python preflight + R analytical pipeline + verification
make pipeline         # or .\make.ps1 pipeline
```

### 3. Start the Full-Stack Application (FastAPI + React)
```bash
# Terminal 1 — Start FastAPI backend on http://localhost:8000
make run-api          # or .\make.ps1 run-api

# Terminal 2 — Install frontend deps (first time) and start Vite dev server on http://localhost:5173
npm --prefix frontend install
make run-frontend     # or .\make.ps1 run-frontend
```

### 4. Or Run with Docker Compose
```bash
docker compose up --build
# Frontend: http://localhost:3000 | Backend API & Swagger docs: http://localhost:8000/docs
```

### 5. Run Tests, Linting & Repository Audit
```bash
make test             # Run Python (pytest) + R (testthat) suites
make lint             # Run ruff on python/ and tests/
make lint-frontend    # Run oxlint on frontend/
make audit            # Verify 27 figures, 35 tables, empirical data & link portability
```

*(On Windows PowerShell, replace `make <target>` with `.\make.ps1 <target>`.)*

---

## Architecture & Data Pipeline

```
DATA SOURCES
├── Frozen Empirical Baseline (80 verified postings, 290/291 skills)
├── Live Job Portals (TopJobs LK, ITPro LK + RapidOCR flyer parsing)
├── Macro Indicators (DCS LFS, CBSL ICT exports, World Bank sync)
└── Synthetic Dev (300 records) & Reference Taxonomy (60 records)
          │
          ▼
   PYTHON INGESTION & VALIDATION LAYER (python/)
├── Text hygiene (UTF-8, BOM removal) & strict Pydantic v2 schemas
├── Deduplication, run manifests (data/manifests/), & dead-letter quarantine
├── AI extraction / repair (python/ai/) & SQLAlchemy 2.0 ORM (data/techscape.db)
          │
          ├──────────────────────────────────────┐
          ▼                                      ▼
   FASTAPI BACKEND (api/main.py)          R ANALYTICAL PIPELINE (R/)
├── REST endpoints (/api/jobs, /skills,   ├── 01–04: Import, validate, clean, transform
│   /macro, /intelligence, /pipeline,     ├── 05–10: Domain modules (RQ1–RQ8)
│   /live/refresh, /agent/query,          ├── 12: Inferential hypothesis testing
│   /monitoring/*)                        └── 11 & 13: Reproducible ecosystem runner
├── LangGraph Research Agent                     │
          │                                      ▼
          ▼                               OUTPUT ARTIFACTS (outputs/)
   REACT FRONTEND (frontend/)             ├── 27 figures (300 DPI PNG)
├── 11 interactive pages (Overview,       ├── 35 CSV tables
│   Explorer, Intelligence, Agent,        ├── Markdown findings reports
│   Monitoring, Careers, Skills, etc.)    └── Dashboard JSON export (dashboard/)
```

---

## Technology Stack

| Component | Technology | Purpose |
|-----------|-----------|---------|
| **Backend API** | FastAPI, Uvicorn, Pydantic v2 | RESTful endpoints, OpenAPI docs, CORS, request validation |
| **Database & ORM** | SQLAlchemy 2.0, SQLite (`WAL` mode) | 10-table relational schema, versioning, quarantine, query telemetry |
| **Ingestion & OCR** | Python 3.10+, RapidOCR (`rapidocr-onnxruntime`) | Live portal scraping, flyer image OCR, schema/quarantine pipeline |
| **AI & Agent** | LangGraph, OpenAI-compatible LLM / `mock` | Research agent, LLM extraction/repair, baseline evaluator |
| **Statistical Analysis** | R 4.6.1 (`tidyverse`, `ggplot2`, `testthat`) | Hypothesis testing, feature engineering, 27 figures & 35 tables |
| **Frontend SPA** | React 19, TypeScript, Vite, Tailwind CSS v4, Recharts, shadcn/ui | 11-page interactive analytics & agent workspace |
| **Legacy Dashboards** | HTML5/CSS3/JS/D3.js, R Shiny | Standalone static UI (`dashboard/index.html`) & Shiny app |
| **Quality & DevOps** | `pytest`, `ruff`, `oxlint`, `testthat`, Docker, GitHub Actions | 83 Python tests, R data quality tests, claims audit, containerization |

---

## Web Application & API Surface

### React Frontend (`frontend/`)
Served at `http://localhost:5173` in dev (proxying `/api` to `:8000`) or `http://localhost:3000` via Docker:
- **Core Analytics:** `/overview`, `/careers`, `/skills`, `/salary`, `/experience`, `/macro`, `/advisory`
- **Data & Intelligence:** `/explorer` (searchable/filterable job & version explorer), `/intelligence` (skill co-occurrence, time trends, emerging tech, role trends)
- **AI & Operations:** `/agent` (interactive research agent), `/monitoring` (pipeline runs, quarantine replay, live feed refresh, benchmark metrics)

### FastAPI Endpoints (`api/main.py`)
Interactive Swagger documentation is available at `/docs` when running the API server:
- **Health & Jobs:** `GET /api/health`, `GET /api/jobs`, `GET /api/jobs/{job_id}`, `GET /api/jobs/{job_id}/versions`, `GET /api/jobs/{job_id}/extractions`
- **Skills & Macro:** `GET /api/skills/top`, `GET /api/macro`, `POST /api/macro`, `POST /api/macro/sync`
- **Pipeline & Live Feed:** `GET /api/pipeline/runs`, `GET /api/pipeline/quarantine`, `POST /api/pipeline/quarantine/replay`, `POST /api/live/refresh`
- **Market Intelligence:** `GET /api/intelligence/cooccurrence`, `GET /api/intelligence/trends`, `GET /api/intelligence/emerging`, `GET /api/intelligence/roles`
- **Agent & Monitoring:** `POST /api/agent/query`, `GET /api/monitoring/metrics`, `GET /api/monitoring/benchmark`

### Standalone & Shiny Dashboards (`dashboard/`)
- **Standalone HTML:** Open `dashboard/index.html` via a local HTTP server (`python -m http.server 3000 --directory dashboard`).
- **R Shiny App:** `Rscript -e "shiny::runApp('dashboard')"`

---

## Core Research Questions (Empirical Baseline, n=80)

| RQ | Question | Finding (Real Data, n=80) |
|---|---|---|
| **RQ1** | Volume & growth in IT vacancies? | CBSL ICT exports: USD \$985M (2019) → USD \$1,520M (2025) |
| **RQ2** | Career category distribution? | Software Engineering (25%), Data/AI (13.75%), Cloud/DevOps (12.5%) |
| **RQ3** | Top technical skills demanded? | Python (11.25%), Kubernetes (10%), Figma (8.75%), Linux (8.75%) |
| **RQ4** | Entry-level accessibility? | **26.25%** (21 of 80) for candidates with ≤1 year experience |
| **RQ5** | Experience requirement spreads? | Mean: 3.12 years, Median: 3.00 years (IQR: 4.00, range: 0–8) |
| **RQ6** | Salary & currency dynamics? | 43.75% disclosure; Median LKR: 330,000/month (IQR: 310,000) |
| **RQ7** | Macro labour context? | National unemployment: 3.7% (Q1 2026); Youth: 12.8% |
| **RQ8** | Work mode & stack evolution? | 65% Hybrid, 26.25% On-site, 8.75% Remote |

**Full methodology & limitations:** See [`docs/`](docs/) for detailed specifications, data dictionary, and statistical methodology.

---

## Repository Structure

```
TechScape/
├── README.md                           # This file
├── LICENSE                             # Apache 2.0
├── pyproject.toml                      # Package metadata, pytest & ruff config
├── requirements.txt / requirements-dev.txt
├── Makefile / make.ps1                 # Cross-platform task runners
├── Dockerfile / docker-compose.yml     # Containerized backend + frontend
├── .env.example                        # LLM provider configuration template
│
├── api/                                # FastAPI Application
│   ├── main.py                         # REST endpoints & lifespan setup
│   └── deps.py                         # Database session dependency
│
├── frontend/                           # React 19 + TypeScript + Vite SPA
│   ├── Dockerfile                      # Production Nginx container
│   ├── package.json
│   └── src/
│       ├── api/                        # Typed API client & endpoints
│       ├── components/                 # AppShell & shadcn/ui components
│       └── pages/                      # 11 analytical, agent & monitoring pages
│
├── python/                             # Core Python Platform
│   ├── config.py                       # Environment & LLM configuration
│   ├── runner.py                       # Master pipeline orchestrator CLI
│   ├── live_updater.py                 # Live portal scraping CLI
│   ├── audit.py                        # Claims, artifact & link portability auditor
│   ├── ai/                             # LangGraph agent, LLM extractor, OCR, evaluator
│   ├── db/                             # SQLAlchemy 2.0 models, session, repo, seeding
│   ├── ingestion/                      # Schemas, deduplication, quarantine, manifests
│   ├── preprocessing/                  # Text hygiene, raw validator, live parser
│   ├── scrapers/                       # TopJobs LK & ITPro LK scrapers
│   └── services/                       # Job, skill, macro, pipeline, intelligence, monitoring
│
├── R/                                  # R Statistical & Visualization Pipeline
│   ├── 01_import.R – 04_transform.R    # Import, validation, cleaning, features
│   ├── 05–10_*_analysis.R              # Domain analysis modules (RQ1–RQ8)
│   ├── 11_run_real_analysis_pipeline.R # Empirical execution
│   ├── 12_inferential_statistics.R     # Hypothesis testing
│   └── 13_run_complete_ecosystem.R     # Master R runner
│
├── data/
│   ├── real_sample/                    # Frozen empirical baseline (80 jobs)
│   ├── live_feed/                      # Scraped live vacancy feed
│   ├── synthetic/                      # 300 synthetic records (dev/testing only)
│   ├── reference/                      # 60 inferred taxonomy records
│   ├── raw/                            # Official macro indicators (DCS, CBSL)
│   ├── processed/                      # Analysis-ready CSVs (generated)
│   ├── manifests/                      # Ingestion run manifests
│   ├── quarantine/                     # Dead-letter quarantined records
│   └── techscape.db                    # SQLite database (generated via db-seed)
│
├── dashboard/                          # Standalone HTML/D3 & R Shiny dashboards
├── outputs/                            # 27 figures (PNG), 35 tables (CSV), findings (MD)
├── tests/                              # Unit, integration, live ingestion & R testthat suites
├── docs/                               # Technical specs, phase plans & deployment guide
└── .github/workflows/                  # ci.yml (Gitleaks) & full-ci.yml (Python, R, React)
```

---

## Data Governance & Provenance

| Tier | Records | Purpose | Usage |
|------|---------|---------|-------|
| **Empirical Baseline (`real_sample`)** | 80 jobs, 290/291 skills | Frozen empirical job market evidence | Academic findings & baseline benchmarks |
| **Live Feed (`live_feed`)** | Dynamic (TopJobs, ITPro) | Ongoing market monitoring & emerging tech detection | Intelligence & explorer views |
| **Synthetic Dev (`synthetic`)** | 300 jobs, 600+ skills | Pipeline stress testing | Development & testing only |
| **Reference (`reference`)** | 60 jobs, 221 skills | Taxonomy validation | Regex & rule design |

**Key guarantees:**
- All empirical baseline records are explicitly sourced from public job listings with source URL, collection date, and source job ID.
- Raw fields and raw payloads (`job_raw_contents`) are preserved alongside normalized analytical variables and version history (`job_versions`).
- **Zero fabrication:** Empirical findings and benchmark evaluations use verified records only; synthetic data is strictly isolated by `dataset_tier`.

See [`data/real_sample/README.md`](data/real_sample/README.md) for full provenance disclosure.

---

## Testing & Quality Assurance

### Python Suite (`pytest` — 83 tests)
```bash
make test-python      # or .\make.ps1 test-python
```
Covers unit tests (`tests/unit/`), live ingestion & OCR parsing (`tests/test_live_ingestion.py`), preflight/hygiene (`tests/test_python_pipeline.py`), and end-to-end integration tests (`tests/integration/`) for the database, FastAPI endpoints, AI extraction, market intelligence, and research agent.

### R Data Quality Suite (`testthat`)
```bash
make test-r           # or .\make.ps1 test-r
```
Runs `tests/testthat.R` and `tests/data_quality/` checks for logical bounds, foreign-key integrity, and provenance rules.

### Linting, Frontend Build & Claims Audit
```bash
make lint             # Ruff check on python/ and tests/
make lint-frontend    # Oxlint check on frontend/
make build-frontend   # TypeScript check + Vite production bundle
make audit            # Verifies 27 figures, 35 tables, empirical integrity & portable links
```

### CI/CD
- `.github/workflows/ci.yml`: Automated secret leak scanning (Gitleaks) on pushes and pull requests.
- `.github/workflows/full-ci.yml`: Manual full-system matrix covering Python tests + Ruff + Audit (Ubuntu & Windows, Python 3.11 & 3.12), R `testthat` + ecosystem execution, and React frontend lint + build (Node 22).

---

## Statistical Methodology & Known Limitations

TechScape applies formal inferential testing to the frozen empirical baseline (n=80):

| Hypothesis | Test | Statistic | p-value | Decision |
|-----------|------|-----------|---------|----------|
| Experience differs by career | Kruskal-Wallis | χ² = 14.243 | 0.0470 | **Significant** |
| Salary disclosure depends on work mode | Fisher's Exact | OR = 0.558 | 0.3126 | Not significant |
| Experience correlates with LKR salary | Pearson | r = 0.955 | <0.00001 | **Highly significant** (95% CI: [0.901, 0.980]) |
| Skill breadth differs by seniority | Wilcoxon | W = 761.0 | 0.0880 | Not significant |

**Limitations:** The frozen baseline (n=80, August 2026, Colombo-centric platforms) is an illustrative empirical sample rather than a national census, with 56.25% qualitative/undisclosed salaries and an IT-BPM export focus. See [`docs/data-limitations.md`](docs/data-limitations.md) for full caveats.

---

## Documentation & License

- **Technical Docs:** [`docs/`](docs/) — including [`project-specification.md`](docs/project-specification.md), [`research-questions.md`](docs/research-questions.md), [`data-dictionary.md`](docs/data-dictionary.md), [`methodology.md`](docs/methodology.md), [`data-limitations.md`](docs/data-limitations.md), and [`DEPLOYMENT_GUIDE.md`](docs/DEPLOYMENT_GUIDE.md).
- **License:** Licensed under the **Apache License 2.0**. See [`LICENSE`](LICENSE) for terms.
