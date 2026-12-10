# TechScape – Phase 7 Implementation Plan: Final Application Integration

**Status:** Proposed for Approval  
**Prerequisites:** Phases 1–6 — **Completed (`a1c8599`)**

---

## 1. Objectives

1. **Integrate AI Deeply into the Dashboard:** Surface AI extraction audit details (`GET /api/jobs/{job_id}/extractions`) inside the Job Detail Modal and enrich the **Market Intelligence** & **AI Research Agent** views.
2. **Upgrade the Research Assistant Interface (`#tab-agent`):** Add quick-prompt chips, clean Markdown-to-HTML formatting, session query history, and one-click `.md` report export/download.
3. **Add Model & Performance Monitoring (`python/services/monitoring_service.py`):** Track API/agent latency, `AIExtraction` confidence & review-status distributions, `PipelineRun` health, and extraction benchmark metrics via `/api/monitoring/metrics` and a **System & AI Monitoring** dashboard panel.
4. **Complete Testing & Deployment:** Add end-to-end integration tests, `Dockerfile` + `docker-compose.yml` for reproducible deployment, and verify full CI (`pytest`, `ruff`, `python.audit`).

---

## 2. Proposed Architecture

```mermaid
flowchart TD
    UI["Dashboard (index.html + app.js)\n- Job Modal + AI Extractions\n- Research Assistant (#tab-agent)\n- Monitoring Panel (#tab-monitoring)"] -->|"HTTP /api/*"| API["FastAPI (api/main.py)\n+ Timing Middleware"]
    API --> SVC["Services Layer\n(job, skill, macro, intelligence, monitoring)"]
    API --> AGENT["LangGraph Research Agent\n(python/ai/research_agent.py)"]
    SVC --> DB[("data/techscape.db\nSQLite + WAL")]
    AGENT --> DB
```

---

## 3. Work Packages

### P7.1 – Model & Performance Monitoring (`python/db/models.py`, `python/services/monitoring_service.py`)
- **New / Modified Files:** [python/db/models.py](../python/db/models.py) (`AgentQueryLog` model), `python/services/monitoring_service.py`, [api/main.py](../api/main.py)
- **Capabilities:**
  - Log every `POST /api/agent/query` execution (`query_id`, `dataset_tier`, `mode`, `tools_called_json`, `latency_ms`, `created_at`) in `agent_query_logs`.
  - `get_system_monitoring_metrics(session)` aggregates:
    - Total jobs by `dataset_tier` (`empirical_baseline`, `live_feed`, `synthetic`).
    - `AIExtraction` metrics: total extractions, average `confidence_score`, breakdown by `extraction_method` and `review_status`.
    - `PipelineRun` summary: total runs, acceptance rate, quarantine count.
    - `AgentQueryLog` metrics: total queries, average latency (ms), `deterministic` vs. `llm` split.
  - Expose `GET /api/monitoring/metrics` (and optional `GET /api/monitoring/benchmark` running `evaluate_against_empirical_baseline()`).
- **Acceptance Criteria:** `GET /api/monitoring/metrics` returns `200 OK` with live SQLite telemetry and zero mutation of `empirical_baseline`.

### P7.2 – Dashboard AI Integration & Research Assistant Upgrade (`dashboard/`)
- **Modified Files:** [dashboard/index.html](../dashboard/index.html), [dashboard/app.js](../dashboard/app.js)
- **Changes:**
  1. **Job Detail Modal AI Audit:** When opening a job in the Raw Postings Explorer, fetch `GET /api/jobs/{job_id}/extractions` and display extraction method, model version, confidence score, and evidence span (when available).
  2. **Research Assistant Interface (`#tab-agent`):**
     - Add clickable quick-question chips (e.g., *"Top Software Engineering skills & stacks"*, *"Role & LKR salary trends"*, *"Emerging live-feed tech"*).
     - Render clean formatted HTML for Markdown headings/lists/bold text instead of raw `<pre>` text.
     - Add a **Download Report (.md)** button and a collapsible **Recent Queries** session history list.
  3. **System & AI Monitoring Tab (`#tab-monitoring`):**
     - Displays KPI cards for DB corpus counts, AI extraction confidence, pipeline health, and agent query latency from `GET /api/monitoring/metrics`.

### P7.3 – Deployment Packaging (`Dockerfile`, `docker-compose.yml`, `docs/DEPLOYMENT_GUIDE.md`)
- **New Files:** `Dockerfile`, `docker-compose.yml`, `docs/DEPLOYMENT_GUIDE.md`
- **Capabilities:**
  - Multi-stage or slim Python 3.11+ `Dockerfile` installing `requirements.txt` and running `uvicorn api.main:app --host 0.0.0.0 --port 8000`.
  - `docker-compose.yml` mounting `./data` as a persistent volume and loading optional `.env` variables (`TECHSCAPE_LLM_PROVIDER`, `TECHSCAPE_LLM_API_KEY`).
  - Document local, Docker, and offline `file://` deployment modes in `docs/DEPLOYMENT_GUIDE.md`.

### P7.4 – End-to-End Verification & Testing (`tests/integration/test_phase7_e2e.py`)
- **New File:** `tests/integration/test_phase7_e2e.py`
- **Coverage:**
  - Full lifecycle test: ingest job → run AI extraction → query `/api/jobs/{id}/extractions` → run `/api/agent/query` → verify `AgentQueryLog` and `/api/monitoring/metrics` reflect exact counts and positive `latency_ms`.
  - Verify `ruff check`, `pytest tests/`, and `python -m python.audit` all pass.

---

## 4. Manual Verification Methods

1. **Verify Monitoring Endpoint & Dashboard Tab:**
   - Start FastAPI: `python -m uvicorn api.main:app --reload --port 8000`
   - Open `http://127.0.0.1:8000/` → click **System & AI Monitoring** and confirm KPI cards populate from `/api/monitoring/metrics`.
2. **Verify Upgraded Research Assistant:**
   - Click **AI Research Agent**, click a quick-prompt chip, submit, verify formatted Markdown + citations render, and click **Download Report (.md)**.
3. **Verify Job Modal AI Extraction Audit:**
   - Open **Raw Postings & Provenance**, click a job row, and confirm the AI Extraction section displays audit metadata (or *"No AI extraction recorded yet"* when none exists).
4. **Verify Full Test & Audit Suite:**
   - Run `python -m pytest tests/ -q` and `python -m python.audit`.

---

## 5. Definition of Done for Phase 7
- AI extraction audits, upgraded Research Assistant UI, and Model/Performance Monitoring are integrated into the dashboard and FastAPI.
- `Dockerfile`, `docker-compose.yml`, and `docs/DEPLOYMENT_GUIDE.md` are ready for deployment.
- End-to-end tests, `pytest`, and `python -m python.audit` pass 100%.
