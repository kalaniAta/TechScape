# TechScape – Phase 4 Implementation Plan: Intelligent Data Processing

**Status:** Proposed for Approval  
**Prerequisites:** Phase 1 (`JobRawContent`, `UnifiedIngestionPipeline.normalizer` hook), Phase 2 (`python/services/`, `api/`), Phase 3 (SQLite → R snapshot reproducibility) — **Completed (`0867589`, `ed60eaf`, `22cf827`)**

---

## 1. Objectives

1. **Formalize Deterministic Normalization (`python/ai/normalizers.py`):** Wrap and extend [python/preprocessing/live_parser.py](../python/preprocessing/live_parser.py) with canonical **skill taxonomy** and **job-title** normalization maps (e.g., `"JS"` / `"ECMAScript"` → `"JavaScript"`, `"SE"` / `"Software Dev"` → `"Software Engineer"`).
2. **Introduce LLM-Assisted Job Extraction (`python/ai/llm_extractor.py`):** Extract structured fields (`career_category`, `seniority_level`, `experience_min/max`, `salary_min/max`, `skills`, `work_mode`) from `JobRawContent.description_text` using a provider-agnostic LLM interface (with an offline/deterministic fallback so tests run without external API keys), always re-validated by `RawJobIngestionSchema`.
3. **Add AI Extraction Audit Records (`ai_extractions` table):** Persist every AI-generated or deterministic extraction with `extraction_method`, `model_version`, `confidence_score`, `raw_evidence_span`, and `approved_by` so AI outputs are 100% auditable and never silently overwrite `empirical_baseline` records.
4. **Evaluate Extraction Accuracy (`python/ai/evaluator.py`):** Benchmark deterministic vs. LLM extraction against the frozen `n = 80` human-verified empirical baseline (`data/real_sample/`), reporting precision, recall, F1 for skills, and accuracy for `career_category` / `seniority_level`.

---

## 2. Proposed Architecture

```mermaid
flowchart LR
    RAW["JobRawContent (description_text)"] --> DET["Deterministic Normalizer\n(live_parser + canonical maps)"]
    RAW --> LLM["LLM Extractor (Provider-agnostic)\nStructured JSON + confidence + evidence"]
    DET --> MERGE["Hybrid Merger & Pydantic Revalidation\n(RawJobIngestionSchema)"]
    LLM --> MERGE
    MERGE --> DB[("data/techscape.db\njobs + job_skills + ai_extractions")]
    DB --> EVAL["python/ai/evaluator.py\nBenchmark vs n=80 empirical_baseline"]
```

---

## 3. Work Packages

### P4.1 – Skill & Job-Title Canonical Normalization (`python/ai/normalizers.py`)
- **New Files:** `python/ai/__init__.py`, `python/ai/normalizers.py`
- **Capabilities:**
  - `normalize_skill_name(raw_skill)` → maps aliases/variants (`"Nodejs"` → `"Node.js"`, `"Postgres"` → `"PostgreSQL"`, `"AWS Cloud"` → `"AWS"`, `"K8s"` → `"Kubernetes"`) to canonical `Skill.skill_name`.
  - `normalize_job_title(raw_title)` → strips noise (locations, `"Urgent"`, brackets) and standardizes common Sri Lankan IT title abbreviations while preserving `original_title`.
  - Integrates cleanly with `live_parser.py`.
- **Acceptance Criteria:** Deterministic, zero external dependencies, 100% unit-tested on known Sri Lankan IT title/skill variants.

### P4.2 – AI Extraction Audit Table (`python/db/models.py`, `python/db/session.py`)
- **Modified Files:** [python/db/models.py](../python/db/models.py), [python/db/session.py](../python/db/session.py)
- **New Model `AIExtraction` (`ai_extractions`):**
  - `extraction_id` (PK, `String(64)`), `job_id` (FK `jobs.job_id` `ON DELETE CASCADE`), `version_number` (`Integer`), `extraction_method` (`'deterministic' | 'llm' | 'hybrid'`), `model_version` (`String(100)`), `extracted_payload_json` (`Text`), `confidence_score` (`Float`), `raw_evidence_span` (`Text`), `review_status` (`'auto_accepted' | 'pending_review' | 'approved' | 'rejected'`), `created_at` (`DateTime`).
- **Acceptance Criteria:** `init_db()` creates `ai_extractions` idempotently; foreign key cascades verified.

### P4.3 – Provider-Agnostic LLM Extractor (`python/ai/llm_extractor.py`)
- **New Files:** `python/ai/llm_extractor.py`
- **Capabilities:**
  - `BaseLLMClient` abstract interface + `MockLLMClient` (deterministic, offline-safe for CI) + configurable API client (e.g., Gemini / OpenAI via env vars `TECHSCAPE_LLM_PROVIDER`, `TECHSCAPE_LLM_API_KEY`).
  - `extract_job_structured(description_text, raw_title)` returns Pydantic-validated structured fields + `confidence_score` + `raw_evidence_span`.
  - Pluggable as the `normalizer` callback in `UnifiedIngestionPipeline`.
- **Acceptance Criteria:** Rejects hallucinated categories outside `VALID_CAREER_CATEGORIES` / `VALID_WORK_MODES` via `RawJobIngestionSchema`; logs every run to `ai_extractions`.

### P4.4 – Extraction Accuracy Evaluator (`python/ai/evaluator.py`)
- **New Files:** `python/ai/evaluator.py`
- **Capabilities:**
  - Evaluates any extractor (`deterministic` vs. `llm`) against the `n = 80` `empirical_baseline` ground truth (`career_category`, `seniority_level`, `work_mode`, `experience_min`, and `skills` Precision / Recall / F1).
  - Outputs a reproducible JSON/Markdown evaluation report to `outputs/findings/ai_extraction_benchmark.md`.
- **Acceptance Criteria:** Runs offline against `data/real_sample/` without modifying any `empirical_baseline` rows.

### P4.5 – FastAPI Audit Endpoint & Phase 4 Tests
- **Modified / New Files:** [api/main.py](../api/main.py) (`GET /api/jobs/{job_id}/extractions`), `tests/unit/test_ai_normalizers.py`, `tests/integration/test_phase4_ai_extraction.py`.
- **Acceptance Criteria:** All new unit/integration tests pass offline using `MockLLMClient`; `python -m python.audit` remains 100% compliant.

---

## 4. Manual Verification Methods

1. **Verify Skill & Title Normalization:**
   - Run `python -c "from python.ai.normalizers import normalize_skill_name, normalize_job_title; print(normalize_skill_name('k8s'), normalize_job_title('URGENT: Sr. SE (Java) - Colombo'))"` and confirm canonical outputs.
2. **Verify Offline Extraction & Audit Persistence:**
   - Run `python -m pytest tests/integration/test_phase4_ai_extraction.py -v` and confirm `ai_extractions` rows are persisted with `extraction_method`, `confidence_score`, and `raw_evidence_span`.
3. **Verify Extraction Accuracy Benchmark:**
   - Run `python -m python.ai.evaluator --method deterministic` and inspect the printed accuracy/F1 metrics against the `n = 80` empirical baseline.
4. **Verify Optional Live LLM Extraction (if API key configured):**
   - Set `$env:TECHSCAPE_LLM_PROVIDER` and `$env:TECHSCAPE_LLM_API_KEY`, run extraction on a `live_feed` job, and inspect `GET http://127.0.0.1:8000/api/jobs/{job_id}/extractions` in Swagger UI (`/docs`).
5. **Verify Repository Integrity:**
   - Run `python -m pytest tests/ -q` and `python -m python.audit`.

---

## 5. Definition of Done for Phase 4
- Deterministic skill/title normalization and provider-agnostic LLM extraction are implemented behind `RawJobIngestionSchema`.
- Every AI extraction is logged in `ai_extractions` and queryable via `/api/jobs/{job_id}/extractions`.
- Extraction accuracy is quantitatively benchmarked against `n = 80` `empirical_baseline` without mutating baseline data.
- `pytest` and `python -m python.audit` pass 100%.
