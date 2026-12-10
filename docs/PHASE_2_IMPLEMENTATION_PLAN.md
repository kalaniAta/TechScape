# TechScape – Phase 2 Implementation Plan: Backend & API Development

**Status:** Proposed for Approval  
**Prerequisites:** Phase 1 (SQLite + WAL, `dataset_tier`, `UnifiedIngestionPipeline`, `JobVersion`, `JobRawContent`) — **Completed (`0867589`)**  
**Existing Dependencies Ready:** `fastapi>=0.110.0`, `uvicorn[standard]>=0.28.0`, `pydantic>=2.5.0`, `sqlalchemy>=2.0.0`, `httpx>=0.27.0` (in [pyproject.toml](file:///d:/projects/TechScape/pyproject.toml) and [requirements.txt](file:///d:/projects/TechScape/requirements.txt)).

---

## 1. Objectives

1. **Build FastAPI (`api/`):** Expose a clean, typed REST API backed by `data/techscape.db`.
2. **Create Database Service Layers (`python/services/`):** Decouple SQLAlchemy queries and aggregations from HTTP route handlers so both FastAPI and future Phase 4 AI agents (LangGraph) can reuse the same services.
3. **Implement Core Endpoints:** Jobs (with version history & raw content), Skills, Macroeconomic Indicators, and Pipeline/Quarantine Audit endpoints.
4. **Establish Dashboard-to-Backend Connection:** Update [dashboard/app.js](file:///d:/projects/TechScape/dashboard/app.js) to fetch `/api/*` when served by FastAPI, while retaining `dashboard/data.js` as an explicit offline fallback.
5. **Remove Competing Dashboard Data Writers:** Stop `dashboard/generate_dashboard_data.R` and `python/live_updater.py` from competing to overwrite `dashboard/data.js`.

---

## 2. Proposed Architecture

```mermaid
flowchart LR
    DB[("data/techscape.db (SQLite + WAL)")] --> SVC["python/services/ (Query & Aggregation Layer)"]
    SVC --> API["api/main.py (FastAPI + Uvicorn)"]
    API -->|"/api/jobs, /api/skills, /api/macro, /api/pipeline"| DASH["dashboard/index.html + app.js"]
    API -->|"StaticFiles /"| DASH
    SVC -.->|"Offline fallback export only"| DJS["dashboard/data.js"]
```

---

## 3. Work Packages

### P2.1 – Database Service Layer (`python/services/`)
- **New Files:**
  - `python/services/__init__.py`
  - `python/services/job_service.py`: `list_jobs(session, dataset_tier, career_category, seniority_level, work_mode, search, limit, offset)`, `get_job_detail(session, job_id)` (includes skills + version count), `get_job_versions(session, job_id)`.
  - `python/services/skill_service.py`: `get_top_skills(session, dataset_tier, career_category, limit)`, `get_skill_categories(session, dataset_tier)`.
  - `python/services/macro_service.py`: `list_macro_indicators(session, indicator_name, year_from, year_to)`.
  - `python/services/pipeline_service.py`: `list_pipeline_runs(session, limit)`, `list_quarantined_records(session, status, limit)`.
- **Acceptance Criteria:** All service functions accept a SQLAlchemy `Session`, return typed Pydantic/dict payloads, and default to `dataset_tier="empirical_baseline"` when unspecified to protect academic reproducibility.

### P2.2 – FastAPI Application & Schemas (`api/`)
- **New Files:**
  - `api/__init__.py`
  - `api/schemas.py`: Pydantic v2 response models (`JobSummary`, `JobDetail`, `JobVersionOut`, `SkillCount`, `MacroIndicatorOut`, `PipelineRunOut`, `HealthOut`).
  - `api/deps.py`: `get_db()` dependency yielding `get_session()`.
  - `api/main.py`: FastAPI app with CORS middleware, `/api/health`, `/api/jobs`, `/api/jobs/{job_id}`, `/api/jobs/{job_id}/versions`, `/api/skills/top`, `/api/macro`, `/api/pipeline/runs`, `/api/pipeline/quarantine`, and `StaticFiles` mount for `dashboard/`.
- **Acceptance Criteria:** `uvicorn api.main:app --reload` starts cleanly; OpenAPI docs available at `/docs`; `/api/health` verifies SQLite WAL connectivity.

### P2.3 – Dashboard-to-Backend Connection (`dashboard/app.js`)
- **Modified Files:** [dashboard/app.js](file:///d:/projects/TechScape/dashboard/app.js)
- **Changes:**
  - Add an async `loadDashboardData(tier)` loader that attempts `fetch('/api/jobs?dataset_tier=...')`, `fetch('/api/skills/top?dataset_tier=...')`, and `fetch('/api/macro')`.
  - If `fetch` fails (e.g., opened via `file://` or static GitHub Pages), gracefully fall back to `window.TECHSCAPE_DATA` from `dashboard/data.js`.
- **Acceptance Criteria:** Dashboard renders live API data when served via FastAPI and still works offline via `file://`.

### P2.4 – Remove Competing `dashboard/data.js` Writers
- **Modified Files:**
  - [python/live_updater.py](file:///d:/projects/TechScape/python/live_updater.py): Add `--no-dashboard-export` flag (or move `dashboard/data.js` generation to a dedicated `python/db/export_dashboard_js.py` script reading from SQLite).
  - [dashboard/generate_dashboard_data.R](file:///d:/projects/TechScape/dashboard/generate_dashboard_data.R): Mark as deprecated/offline-only; remove automatic overwrite from `R/13_run_complete_ecosystem.R` (or gate behind an explicit flag).
- **Acceptance Criteria:** Only one canonical exporter can write `dashboard/data.js` on demand; normal `live_updater.py` and `R/13` runs no longer overwrite each other.

### P2.5 – API & Service Integration Tests (`tests/`)
- **New Files:** `tests/integration/test_api_endpoints.py` (using `fastapi.testclient.TestClient` / `httpx` against an isolated `tmp_path` SQLite DB).
- **Acceptance Criteria:** All endpoints return `200 OK` with expected schemas, `404` on missing `job_id`, and `empirical_baseline` vs `live_feed` filtering is verified.

---

## 4. Definition of Done for Phase 2
- `python -m pytest tests/ -q` passes with all existing (55) + new Phase 2 API tests.
- `ruff check python/ api/ tests/` passes with zero errors.
- `dashboard/index.html` served via `uvicorn api.main:app` loads data dynamically from `/api/*`.

---

## 5. Manual Verification Methods

1. **Start the FastAPI Server:**
   - Run `python -m uvicorn api.main:app --reload --port 8000`
   - Open `http://127.0.0.1:8000/docs` in a browser and verify all endpoints appear in Swagger UI.
2. **Verify API Endpoints (`curl` or Swagger UI):**
   - `GET http://127.0.0.1:8000/api/health` → returns `{"status": "ok", "journal_mode": "wal"}`.
   - `GET http://127.0.0.1:8000/api/jobs?dataset_tier=empirical_baseline&limit=5` → returns 5 baseline jobs (`total = 80`).
   - `GET http://127.0.0.1:8000/api/skills/top?dataset_tier=empirical_baseline&limit=10` → returns top 10 skills.
   - `GET http://127.0.0.1:8000/api/macro` → returns macroeconomic indicator series.
   - `GET http://127.0.0.1:8000/api/pipeline/runs` → returns recent `PipelineRun` audit records.
3. **Verify Dashboard-to-Backend Connection:**
   - Open `http://127.0.0.1:8000/` in a browser, open DevTools → **Network** tab, and confirm `/api/jobs`, `/api/skills/top`, and `/api/macro` return `200 OK` and populate the charts.
4. **Verify Offline Fallback:**
   - Open `dashboard/index.html` directly via `file://` (without `uvicorn` running) and confirm it gracefully falls back to `window.TECHSCAPE_DATA` from `dashboard/data.js`.
5. **Verify No Competing `dashboard/data.js` Overwrites:**
   - Run `python python/live_updater.py --offline-fixtures --no-dashboard-export` and confirm `git status` shows `dashboard/data.js` is untouched.
