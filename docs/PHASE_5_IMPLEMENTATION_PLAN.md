# TechScape – Phase 5 Implementation Plan: Labour Market Intelligence

**Status:** Proposed for Approval  
**Prerequisites:** Phase 1 (SQLite + WAL + `JobVersion`), Phase 2 (`python/services/`, `api/main.py`), Phase 3 (SQLite → R snapshot reproducibility), Phase 4 (`python/ai/normalizers.py`, `AIExtraction`) — **Completed (`0867589`, `ed60eaf`, `22cf827`, `f16e33f`)**

---

## 1. Objectives

1. **Skill Co-Occurrence Analysis:** Compute which technical skills most frequently appear together in Sri Lankan IT job postings (e.g., `Java + Spring Boot`, `Python + Docker + AWS`) to surface real-world tech stacks.
2. **Time-Based Demand Analysis:** Aggregate posting volume, career-category share, and skill demand over time (`date_posted` and `JobVersion.captured_at` history).
3. **Emerging Technologies Detection:** Compare recent `live_feed` / recent-window skill penetration against the `empirical_baseline` (or prior time window) to flag rising vs. declining technologies with explicit sample-size safeguards.
4. **Role & Experience Trends:** Track seniority distribution (`Intern`, `Junior`, `Mid`, `Senior`, `Lead`), `experience_min` thresholds, work-mode shifts (`Hybrid`, `Remote`, `On-site`), and LKR salary trends across career tracks over time.
5. **Expose via Service Layer, FastAPI & Dashboard:** Surface all Phase 5 intelligence endpoints under `/api/intelligence/*` and render them in [dashboard/index.html](../dashboard/index.html).

---

## 2. Proposed Architecture

```mermaid
flowchart LR
    DB[("data/techscape.db\njobs + job_versions + job_skills")] --> SVC["python/services/intelligence_service.py"]
    SVC --> API["api/main.py\n/api/intelligence/*"]
    API --> DASH["dashboard/app.js + index.html\n(Intelligence Tab)"]
```

---

## 3. Work Packages

### P5.1 – Intelligence Service Layer (`python/services/intelligence_service.py`)
- **New File:** `python/services/intelligence_service.py`
- **Functions (all parameterized by `dataset_tier`, defaulting safely or accepting `"all"` with explicit tier breakdown):**
  1. `get_skill_cooccurrence(session, dataset_tier="empirical_baseline", career_category=None, min_pair_count=2, limit=25)`:
     - Self-joins `JobSkill` on `job_id` where `skill_id_a < skill_id_b` and `Job.dataset_tier == dataset_tier`.
     - Returns `skill_a`, `skill_b`, `pair_count`, `support_pct`, and `jaccard_similarity`.
  2. `get_time_demand_trends(session, dataset_tier="empirical_baseline", granularity="month")`:
     - Groups `Job` by `YYYY-MM` (or `YYYY-Www`) from `date_posted`, returning `period`, `total_postings`, `career_breakdown`, and `top_skills`.
     - Also supports `JobVersion` change-velocity metrics (`versions_created` per period).
  3. `get_emerging_technologies(session, baseline_tier="empirical_baseline", comparison_tier="live_feed", min_mentions=2, limit=15)`:
     - Computes skill share (%) in `comparison_tier` vs. `baseline_tier`, returning `delta_pct`, `growth_ratio`, and `status` (`'emerging' | 'stable' | 'declining'`).
     - Includes explicit `sample_size_warning` when `comparison_tier` has `< 30` postings so small samples are never overstated.
  4. `get_role_and_experience_trends(session, dataset_tier="empirical_baseline")`:
     - Aggregates `career_category` × `seniority_level` counts, average/median `experience_min`, `work_mode` shares, and disclosed LKR salary medians.
- **Acceptance Criteria:** Pure SQLAlchemy 2.0 queries, zero mutation of `empirical_baseline`, deterministic ordering, handles empty `live_feed` gracefully.

### P5.2 – FastAPI Intelligence Endpoints (`api/main.py`)
- **Modified File:** [api/main.py](../api/main.py)
- **New Endpoints:**
  - `GET /api/intelligence/cooccurrence?dataset_tier=...&career_category=...&min_pair_count=2&limit=25`
  - `GET /api/intelligence/trends?dataset_tier=...&granularity=month`
  - `GET /api/intelligence/emerging?min_mentions=2&limit=15`
  - `GET /api/intelligence/roles?dataset_tier=...`
- **Acceptance Criteria:** All 4 endpoints return `200 OK` with typed JSON payloads and appear in Swagger UI (`/docs`).

### P5.3 – Dashboard Intelligence View (`dashboard/index.html`, `dashboard/app.js`, `dashboard/styles.css`)
- **Modified Files:** [dashboard/index.html](../dashboard/index.html), [dashboard/app.js](../dashboard/app.js), [dashboard/styles.css](../dashboard/styles.css)
- **Changes:**
  - Add a **Market Intelligence** navigation tab in `dashboard/index.html`.
  - Fetch `/api/intelligence/cooccurrence`, `/api/intelligence/emerging`, and `/api/intelligence/roles` when served via FastAPI, rendering:
    - Top Skill Pairs (Co-occurrence table/bars with Jaccard score)
    - Emerging Technologies comparison (`live_feed` vs. `empirical_baseline`, with sample-size disclaimer)
    - Role & Experience Matrix (`career_category` × `seniority_level` + avg `experience_min`).
- **Acceptance Criteria:** Renders cleanly in browser without breaking offline `file://` mode.

### P5.4 – Unit & Integration Tests (`tests/`)
- **New File:** `tests/integration/test_phase5_intelligence.py`
- **Coverage:**
  - Skill co-occurrence pair counts & Jaccard calculation on known seeded jobs.
  - Time-based grouping by month (`YYYY-MM`).
  - Emerging tech comparison (`live_feed` vs. `empirical_baseline`) including empty `live_feed` edge case.
  - Role/experience aggregation and `200 OK` responses on all 4 `/api/intelligence/*` endpoints.

---

## 4. Manual Verification Methods

1. **Verify Intelligence Endpoints via Swagger UI / `curl`:**
   - Start FastAPI: `python -m uvicorn api.main:app --reload --port 8000`
   - Open `http://127.0.0.1:8000/docs` and test:
     - `GET /api/intelligence/cooccurrence?dataset_tier=empirical_baseline&limit=10`
     - `GET /api/intelligence/trends?dataset_tier=empirical_baseline`
     - `GET /api/intelligence/emerging`
     - `GET /api/intelligence/roles?dataset_tier=empirical_baseline`
2. **Verify Dashboard Market Intelligence Tab:**
   - Open `http://127.0.0.1:8000/`, click the **Market Intelligence** tab, and confirm DevTools → Network shows `200 OK` for `/api/intelligence/*` and renders the co-occurrence, emerging tech, and role/experience sections.
3. **Verify Automated Tests & Repository Audit:**
   - Run `python -m pytest tests/ -q` and `python -m python.audit`.

---

## 5. Definition of Done for Phase 5
- `python/services/intelligence_service.py` implements co-occurrence, time trends, emerging tech, and role/experience analytics.
- `/api/intelligence/*` endpoints are live and tested in `tests/integration/test_phase5_intelligence.py`.
- `dashboard/index.html` displays the new Market Intelligence tab when served via FastAPI.
- `pytest` and `python -m python.audit` pass 100%.
