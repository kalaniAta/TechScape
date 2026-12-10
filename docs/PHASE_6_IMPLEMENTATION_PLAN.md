# TechScape – Phase 6 Implementation Plan: AI Research Agent

**Status:** Proposed for Approval  
**Prerequisites:** Phase 1 (SQLite + WAL), Phase 2 (`python/services/`, `api/main.py`), Phase 3 (Snapshot reproducibility), Phase 4 (`python/ai/`), Phase 5 (`intelligence_service.py`, `/api/intelligence/*`) — **Completed (`0867589`, `ed60eaf`, `22cf827`, `f16e33f`)**

---

## 1. Objectives

1. **Introduce LangGraph (`python/ai/research_agent.py`):** Build a stateful, multi-step research graph (`plan_tools` → `execute_tools` → `synthesize_report`) using `langgraph` (with an offline-safe deterministic tool-router/synthesizer fallback so CI passes without API keys).
2. **Implement Controlled Analytical Tools (`python/ai/agent_tools.py`):** Expose **read-only, schema-validated** tools backed directly by `python/services/` (`list_jobs`, `get_top_skills`, `list_macro_indicators`, `get_skill_cooccurrence`, `get_emerging_technologies`, `get_role_and_experience_trends`). The agent **never** executes arbitrary raw SQL or mutates `empirical_baseline`.
3. **Add Natural-Language Research Queries (`POST /api/agent/query`):** Allow end users and researchers to ask natural-language questions (e.g., *"Which skills co-occur most with Python in Software Engineering, and what is the median LKR salary?"*) and receive structured, grounded answers.
4. **Generate Evidence-Supported Research Reports:** Every response includes:
   - `answer_markdown`: Concise analytical narrative or structured research report.
   - `citations`: Exact `dataset_tier`, sample size (`n`), and tool outputs used.
   - `tools_called`: Ordered audit trail of analytical tools invoked.
   - Optional export to `outputs/findings/agent_report_<id>.md`.
5. **Expose in Dashboard:** Add an **AI Research Assistant** panel in [dashboard/index.html](../dashboard/index.html) + [dashboard/app.js](../dashboard/app.js) wired to `POST /api/agent/query`.

---

## 2. Proposed LangGraph Architecture

```mermaid
flowchart TD
    Q["User Natural-Language Query\n(POST /api/agent/query)"] --> PLAN["Node 1: plan_tools\n(Intent & dataset_tier selection)"]
    PLAN --> EXEC["Node 2: execute_tools\n(Controlled python/services/ calls)"]
    EXEC --> SYNTH["Node 3: synthesize_report\n(Grounded Markdown + Citations + Caveats)"]
    SYNTH --> RESP["AgentQueryResponse\n(answer_markdown, citations, tools_called)"]
```

---

## 3. Work Packages

### P6.1 – Dependency & Controlled Analytical Tools (`python/ai/agent_tools.py`)
- **Modified / New Files:** [pyproject.toml](../pyproject.toml), [requirements.txt](../requirements.txt), `python/ai/agent_tools.py`
- **Changes:**
  - Add `langgraph>=0.2.0` to dependencies (or optional `[ai]` group with clean import check).
  - Wrap `python/services/` functions into a `ToolRegistry` of read-only analytical tools:
    - `query_jobs_summary(dataset_tier, career_category, seniority_level, work_mode, search)`
    - `query_top_skills(dataset_tier, career_category, limit)`
    - `query_skill_cooccurrence(dataset_tier, career_category, min_pair_count, limit)`
    - `query_emerging_tech(baseline_tier, comparison_tier, limit)`
    - `query_role_trends(dataset_tier)`
    - `query_macro_indicators(indicator_name, year_from, year_to)`
- **Safety:** Strictly read-only; no raw SQL string execution; `dataset_tier` is always returned in every tool output.

### P6.2 – LangGraph Research Agent (`python/ai/research_agent.py`)
- **New File:** `python/ai/research_agent.py`
- **Graph State (`ResearchState` TypedDict):**
  - `query: str`, `dataset_tier: str`, `planned_tools: List[Dict]`, `tool_results: List[Dict]`, `report_markdown: str`, `citations: List[Dict]`, `mode: str`.
- **Nodes:**
  1. `plan_tools`: Routes query keywords (or LLM tool-calling when `TECHSCAPE_LLM_API_KEY` is set) to 1–3 relevant controlled tools.
  2. `execute_tools`: Executes planned tools against SQLite `Session` and records exact counts/metrics.
  3. `synthesize_report`: Formats evidence-backed Markdown report (using `OpenAICompatibleLLMClient` when configured, or deterministic template synthesis offline) with explicit `dataset_tier` and sample-size (`n`) citations.
- **Acceptance Criteria:** Compiles as a `langgraph.graph.StateGraph` and runs end-to-end offline in CI.

### P6.3 – FastAPI Endpoint & Dashboard AI Research Tab
- **Modified Files:** [api/main.py](../api/main.py), [dashboard/index.html](../dashboard/index.html), [dashboard/app.js](../dashboard/app.js)
- **Changes:**
  - Add `POST /api/agent/query` accepting `{"query": "...", "dataset_tier": "empirical_baseline", "save_report": false}` and returning `{"query", "dataset_tier", "answer_markdown", "tools_called", "citations", "mode"}`.
  - Add an **AI Research Agent** tab (`#tab-agent`) in `dashboard/index.html` with a prompt input, quick-example chips, dataset tier selector, and rendered report + citations panel.

### P6.4 – Integration Tests (`tests/integration/test_phase6_research_agent.py`)
- **New File:** `tests/integration/test_phase6_research_agent.py`
- **Coverage:**
  - LangGraph state execution for skill, salary/role, co-occurrence, emerging tech, and macro queries.
  - Verifies zero hallucinated numbers (every cited count matches SQLite tool output).
  - Verifies `POST /api/agent/query` returns `200 OK` with `citations` and `tools_called`.

---

## 4. Manual Verification Methods

1. **Verify `POST /api/agent/query` in Swagger UI (`http://127.0.0.1:8000/docs`):**
   - Start FastAPI: `python -m uvicorn api.main:app --reload --port 8000`
   - Send `{"query": "What are the top skills and co-occurring stacks in Software Engineering?", "dataset_tier": "empirical_baseline"}`
   - Confirm `200 OK` with `answer_markdown`, `tools_called`, and `citations` (`n = 80`).
2. **Verify Dashboard AI Research Agent Tab:**
   - Open `http://127.0.0.1:8000/`, click **AI Research Agent**, submit a question, and confirm the grounded report and citations render.
3. **Verify Automated Tests & Repository Audit:**
   - Run `python -m pytest tests/ -q` and `python -m python.audit`.

---

## 5. Definition of Done for Phase 6
- `langgraph` `StateGraph` orchestrates controlled read-only tools backed by `python/services/`.
- `POST /api/agent/query` and the Dashboard **AI Research Agent** tab work end-to-end.
- Every report cites `dataset_tier`, `n`, and `tools_called` with zero fabricated statistics.
- `pytest` and `python -m python.audit` pass 100%.
