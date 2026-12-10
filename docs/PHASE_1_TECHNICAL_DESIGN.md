# TechScape – Phase 1 Technical Design & Implementation Preparation

**Document Status:** Draft for Architectural Review & Approval  
**Target Phase:** Phase 1 – Data Architecture and Ingestion Unification  
**Scope Constraint:** Design & preparation only. No source code, schemas, datasets, or configurations have been modified.

---

## 1. Executive Summary

This document defines the complete technical design for **Phase 1: Data Architecture and Ingestion Unification** of the **TechScape** platform as it evolves toward **TechScape AI**.

Phase 1 establishes `data/techscape.db` (SQLite + WAL mode, SQLAlchemy 2.0) as the canonical persistence layer, unifies `python/live_updater.py` with `python/ingestion/` (Pydantic v2 validation, DLQ quarantine, cryptographic manifests, and deduplication), introduces **multi-tier data provenance** (`empirical_baseline`, `live_feed`, `synthetic`, `inferred_reference`), preserves **raw job descriptions/HTML** for future NLP/LLM extraction, adds **historical job versioning**, and provides a **reproducible CSV snapshot exporter** so the existing R analytical pipeline (`R/01`–`R/13`) continues operating without rewriting R code.

---

## 2. Existing Architecture & Verified Findings

| Area | Existing Implementation (Verified) | Identified Gap / Issue |
| :--- | :--- | :--- |
| **Database** | [python/db/models.py](file:///d:/projects/TechScape/python/db/models.py) defines `Job`, `Skill`, `JobSkill`, `MacroIndicator`, `PipelineRun`. [python/db/session.py](file:///d:/projects/TechScape/python/db/session.py) enables `PRAGMA foreign_keys = ON`. [python/db/seed.py](file:///d:/projects/TechScape/python/db/seed.py) seeds `data/techscape.db` from `data/real_sample/*.csv` and `macro_labour_indicators.csv`. | Database is standalone; neither `live_updater.py`, R scripts, nor dashboards read/write it. No WAL mode or `busy_timeout`. No migration tool (e.g., Alembic). |
| **Live Ingestion** | [python/live_updater.py](file:///d:/projects/TechScape/python/live_updater.py) scrapes TopJobs/ITPro (or fixtures), parses via [python/preprocessing/live_parser.py](file:///d:/projects/TechScape/python/preprocessing/live_parser.py), deduplicates in-memory, and writes `data/live_feed/*.csv` + `dashboard/data.js`. | Bypasses `python/ingestion/` (`RawJobIngestionSchema`, `QuarantineEngine`, `ManifestEngine`, `DeduplicationEngine`). Discards raw HTML/description text. |
| **Ingestion Package** | `python/ingestion/` (`schemas.py`, `quarantine.py`, `manifest.py`, `deduplication.py`, `source_adapters.py`, `api_fetcher.py`) is implemented and unit-tested. | Not wired to `live_updater.py` or `data/techscape.db`. `QuarantineEngine` writes JSON to `data/quarantine/` with no DB tracking or retry lifecycle. |
| **Provenance** | `Job.is_synthetic` is a `Boolean`. [python/audit.py](file:///d:/projects/TechScape/python/audit.py) enforces `n=80`, `is_synthetic=False`, and `http` URLs on `data/real_sample/`. | Boolean `is_synthetic` cannot distinguish `empirical_baseline`, `live_feed`, and `inferred_reference`. |
| **R Pipeline** | `R/01_import.R` – `R/13_run_complete_ecosystem.R` read CSVs and output `outputs/` + `dashboard/data.js` (via `dashboard/generate_dashboard_data.R`). | Competing overwrites of `dashboard/data.js` between `generate_dashboard_data.R` and `live_updater.py`. |

---

## 3. Existing Database Schema

Verified in [python/db/models.py](file:///d:/projects/TechScape/python/db/models.py):

- **`jobs` (`Job`):** PK `job_id` (`String(64)`). Columns: `source`, `source_url`, `collection_date`, `source_job_id` (nullable), `date_posted`, `original_title`, `job_title`, `career_category` (indexed), `seniority_level` (indexed), `company` (indexed), `location`, `work_mode` (indexed), `employment_type`, `original_experience` (nullable), `experience_min` (Float, nullable), `experience_max` (Float, nullable), `original_salary` (nullable), `salary_min` (Float, nullable), `salary_max` (Float, nullable), `currency` (nullable), `is_synthetic` (Boolean, default `False`), `created_at` (DateTime). Compound indexes: `ix_jobs_category_work_mode`, `ix_jobs_category_seniority`.
- **`skills` (`Skill`):** PK `skill_id` (`Integer`, auto). Columns: `skill_name` (`String(100)`, `UNIQUE`, indexed), `skill_category` (`String(100)`, indexed).
- **`job_skills` (`JobSkill`):** PK `id` (`Integer`, auto). FKs: `job_id -> jobs.job_id` (`ON DELETE CASCADE`), `skill_id -> skills.skill_id` (`ON DELETE CASCADE`). Columns: `skill_raw` (nullable), `is_required` (Boolean, default `True`). Constraint: `uq_job_skill (job_id, skill_id)`.
- **`macro_indicators` (`MacroIndicator`):** PK `indicator_id` (`String(64)`). Columns: `indicator_name` (indexed), `year` (indexed), `quarter` (nullable), `population_group` (nullable), `value` (Float), `unit` (nullable), `source` (nullable).
- **`pipeline_runs` (`PipelineRun`):** PK `run_id` (`String(64)`). Columns: `source_name`, `status`, `records_read`, `records_accepted`, `records_quarantined`, `records_deduplicated`, `quarantine_file` (nullable), `manifest_file` (nullable), `duration_seconds`, `created_at`.

---

## 4. Proposed Database Schema (Phase 1)

### Design Decisions
1. **Job Versioning:** Store current canonical state in `jobs` and immutable historical snapshots in `job_versions` (Type 2 SCD / append-only version log). This keeps `jobs` fast for queries while preserving full history.
2. **Raw Content Storage:** Store `description_text` and `raw_html_gz` (zlib-compressed HTML) in a dedicated `job_raw_contents` (1:1 with `job_versions` or `jobs`) table to keep `jobs` lightweight during analytical scans.
3. **Multi-Tier Provenance:** Replace reliance on `is_synthetic` alone with `dataset_tier` (`empirical_baseline`, `live_feed`, `synthetic`, `inferred_reference`) while retaining `is_synthetic` for backward compatibility.

### Proposed Tables
- **`jobs` (Modified):** Retain all existing columns; add `dataset_tier` (`String(32)`, indexed, `NOT NULL`), `canonical_fingerprint` (`String(64)`, indexed), `content_hash` (`String(64)`), `current_version` (`Integer`, default `1`), `first_seen_at` (`DateTime`), `last_seen_at` (`DateTime`), `listing_status` (`String(32)`, default `'active'`: `'active' | 'expired' | 'unverified_missing'`), `last_run_id` (`String(64)`, FK `pipeline_runs.run_id`). Add `UNIQUE (source, source_job_id)` (where `source_job_id IS NOT NULL`).
- **`job_versions` (New):** PK `version_id` (`Integer`, auto). FK `job_id -> jobs.job_id` (`ON DELETE CASCADE`). Columns: `version_number` (`Integer`), `previous_version_id` (`Integer`, nullable), `content_hash` (`String(64)`), `changed_fields_json` (`Text`), `job_title`, `career_category`, `seniority_level`, `experience_min`, `experience_max`, `salary_min`, `salary_max`, `currency`, `skills_snapshot_json` (`Text`), `run_id` (`String(64)`, FK `pipeline_runs.run_id`), `captured_at` (`DateTime`). `UNIQUE (job_id, version_number)`.
- **`job_raw_contents` (New):** PK `raw_id` (`Integer`, auto). FK `job_id -> jobs.job_id` (`ON DELETE CASCADE`). Columns: `version_number` (`Integer`), `source_url` (`String(1024)`), `description_text` (`Text`, nullable), `raw_html_gz` (`LargeBinary`, nullable), `raw_payload_json` (`Text`, nullable), `captured_at` (`DateTime`).
- **`quarantined_records` (New):** PK `quarantine_id` (`String(64)`). FK `run_id -> pipeline_runs.run_id`. Columns: `source_name`, `record_index` (`Integer`), `raw_payload_json` (`Text`), `errors_json` (`Text`), `status` (`String(32)`: `'pending_review' | 'corrected' | 'reprocessing' | 'accepted' | 'rejected'`), `retry_count` (`Integer`, default `0`), `corrected_payload_json` (`Text`, nullable), `created_at`, `updated_at`.
- **`skills`, `job_skills`, `macro_indicators`, `pipeline_runs`:** Retained as-is; `pipeline_runs` adds `dataset_tier` and `input_sha256`.

---

## 5. Entity-Relationship (ER) Diagram

```mermaid
erDiagram
    PIPELINE_RUNS ||--o{ JOBS : "last_run_id"
    PIPELINE_RUNS ||--o{ JOB_VERSIONS : "run_id"
    PIPELINE_RUNS ||--o{ QUARANTINED_RECORDS : "run_id"
    JOBS ||--o{ JOB_VERSIONS : "has history"
    JOBS ||--o{ JOB_RAW_CONTENTS : "preserves raw"
    JOBS ||--o{ JOB_SKILLS : "requires"
    SKILLS ||--o{ JOB_SKILLS : "mapped in"

    JOBS {
        string job_id PK
        string source
        string source_job_id
        string dataset_tier
        string canonical_fingerprint
        string content_hash
        int current_version
        string listing_status
        datetime first_seen_at
        datetime last_seen_at
        bool is_synthetic
    }
    JOB_VERSIONS {
        int version_id PK
        string job_id FK
        int version_number
        string content_hash
        text changed_fields_json
        text skills_snapshot_json
        datetime captured_at
    }
    JOB_RAW_CONTENTS {
        int raw_id PK
        string job_id FK
        int version_number
        text description_text
        blob raw_html_gz
        text raw_payload_json
    }
    QUARANTINED_RECORDS {
        string quarantine_id PK
        string run_id FK
        string status
        int retry_count
        text raw_payload_json
        text errors_json
    }
```

---

## 6. Unified Ingestion Architecture

All ingestion (`live_updater.py`, `source_adapters.py`, `api_fetcher.py`, `seed.py`) will route through a single `IngestionPipeline` service:
1. **Collection:** Scrapers/fetchers return raw dicts **including `description_text` and `raw_html`**.
2. **Initial Schema Validation:** `RawJobIngestionSchema` (Pydantic v2) validates provenance (`source_url`, `date_posted`, non-placeholder `job_title`/`company`). Failures route to `QuarantineEngine` + `quarantined_records`.
3. **Deterministic Normalization:** `live_parser.py` extracts/normalizes `career_category`, `seniority_level`, `experience_min/max`, `salary_min/max`, `skills`. *(Future extension point: an `AINormalizer` interface can be plugged in here in Phase 4 without bypassing Pydantic).*
4. **Revalidation:** Normalized payload is re-validated against `RawJobIngestionSchema`.
5. **Deduplication & Versioning:** `DeduplicationEngine` computes `canonical_fingerprint` (`title|company|date_posted|location`) and `content_hash`.
   - New job → insert `jobs`, `job_versions (v1)`, `job_raw_contents`, `job_skills`.
   - Existing job, same `content_hash` → update `last_seen_at` only.
   - Existing job, different `content_hash` → increment `current_version`, append `job_versions`, update `jobs` and `job_skills`.
6. **Manifest & Audit:** `ManifestEngine` writes `data/manifests/<run_id>.json` and inserts `PipelineRun`.

---

## 7. Ingestion Sequence Diagram

```mermaid
sequenceDiagram
    participant S as Scraper / Fetcher
    participant P as IngestionPipeline
    participant V as Pydantic Validator
    participant Q as QuarantineEngine + DB
    participant N as Deterministic Normalizer
    participant D as Deduplication & Versioning
    participant DB as SQLite (techscape.db)

    S->>P: Raw records (+ description_text, raw_html)
    P->>V: Validate RawJobIngestionSchema
    alt Validation Fails
        V-->>Q: Record failure (pending_review)
    else Validation Passes
        V->>N: Normalize fields & extract skills
        N->>V: Revalidate normalized schema
        V->>D: Check (source, source_job_id) & canonical_fingerprint
        D->>DB: Upsert jobs / append job_versions / save job_raw_contents
    end
    P->>DB: Log PipelineRun + write Manifest JSON
```

---

## 8. Validation & Quarantine Lifecycle

- **Existing State:** `QuarantineEngine` in `python/ingestion/quarantine.py` stores `quarantine_id`, `run_id`, `source_name`, `record_index`, `raw_payload`, `errors` (`field`, `error_type`, `message`), and `timestamp_utc` to JSON files in `data/quarantine/`. It does **not** track review status or retries.
- **Proposed Lifecycle:** Persist quarantined records in `quarantined_records` with statuses:
  - `pending_review` (initial failure)
  - `corrected` (human or future AI-assisted fix applied to `corrected_payload_json`)
  - `reprocessing` (locked for re-ingestion)
  - `accepted` (passed revalidation and persisted to `jobs`)
  - `rejected` (permanently invalid/spam)
- **Duplicate vs. Invalid:** Duplicates are counted in `records_deduplicated` (not quarantined).

---

## 9. Provenance Architecture & Empirical Baseline Protection

- **Zero Fabrication Guarantee:** Every `jobs` row requires `source`, `source_url` (`http(s)://`), `collection_date`, `dataset_tier`, and `last_run_id`.
- **Empirical Baseline (`n = 80`) Protection:**
  1. `data/real_sample/jobs_real_sample.csv` and `job_skills_real_sample.csv` remain frozen on disk and audited by `python/audit.py`.
  2. In SQLite, these 80 rows are tagged `dataset_tier = 'empirical_baseline'`.
  3. The ingestion pipeline **hard-rejects** any attempt by `live_updater.py`, synthetic generators, or API fetchers to write with `dataset_tier = 'empirical_baseline'`.
  4. `seed.py` refuses to overwrite existing `empirical_baseline` rows unless `--force-reseed-baseline` is explicitly passed.

---

## 10. Job Versioning & Historical Tracking Strategy

| Scenario | Detection Rule | System Action |
| :--- | :--- | :--- |
| **Duplicate** | Same `(source, source_job_id)` or `canonical_fingerprint` AND same `content_hash` | Update `last_seen_at` only; increment `records_deduplicated`. |
| **Updated Ad** | Same `(source, source_job_id)` or `canonical_fingerprint` AND different `content_hash` | Increment `current_version`; insert `job_versions` with `changed_fields_json` & `skills_snapshot_json`; update `jobs`. |
| **Reposted Ad** | Same `(company, job_title)` after >30 days absence with new `date_posted` / `source_job_id` | Create new `jobs` record or link `reposted_from_job_id` (new `date_posted` changes `canonical_fingerprint`). |
| **New Ad** | No match on `(source, source_job_id)` or `canonical_fingerprint` | Insert `jobs` (`v1`), `job_versions`, `job_raw_contents`. |
| **Disappeared Ad** | Not seen in latest full scrape | Do **not** immediately mark expired; mark `unverified_missing` after 1 miss, and `expired` only after *N* consecutive misses (e.g., 3 runs). |

---

## 11. Database Migration & Rollback Plan

- **Tooling:** Adopt **Alembic** (`alembic/` directory) for versioned, reversible SQLite schema migrations.
- **Migration Steps:**
  1. Backup `data/techscape.db` to `data/backups/techscape_<timestamp>.db`.
  2. Run `alembic upgrade head` (adds new columns with safe defaults, e.g., `dataset_tier = 'empirical_baseline'` for existing `is_synthetic = False` rows, and creates `job_versions`, `job_raw_contents`, `quarantined_records`).
  3. Verify row counts (`n = 80` jobs, `290`/`291` job_skills) and FK integrity (`PRAGMA foreign_key_check`).
- **Rollback:** `alembic downgrade -1` or restore from `data/backups/techscape_<timestamp>.db`.

---

## 12. SQLite Reliability Configuration

Update `configure_sqlite_pragmas()` in [python/db/session.py](file:///d:/projects/TechScape/python/db/session.py):
- `PRAGMA foreign_keys = ON;` (already present)
- `PRAGMA journal_mode = WAL;` (allows concurrent reads during writes)
- `PRAGMA busy_timeout = 5000;` (waits up to 5s on write locks)
- `PRAGMA synchronous = NORMAL;` (safe and fast with WAL)
- **Transaction Boundaries:** Each ingestion batch wraps `jobs` + `job_versions` + `job_raw_contents` + `job_skills` upserts per record (or small chunk) in a transaction, while `PipelineRun` status is committed in a separate outer `try/finally` block so failed runs are still audited.

---

## 13. R Pipeline Integration Design

- **Workflow:** `SQLite (data/techscape.db)` → `python/db/export_snapshot.py` → `data/processed/snapshots/<tier>/` → `R/11_run_real_analysis_pipeline.R` / `R/13_run_complete_ecosystem.R`.
- **Reproducibility:** Exporting `WHERE dataset_tier = 'empirical_baseline'` produces CSVs matching the exact column schema of `R/01_import.R` (`col_classes`), accompanied by a `snapshot_metadata.json` (timestamp, row count, SHA-256).
- **Dashboard `data.js` Conflict Resolution:** Remove `dashboard/data.js` generation from `live_updater.py` or designate a single Python exporter reading from SQLite (`empirical_baseline` + `live_feed`) until FastAPI replaces `data.js` in Phase 2.

---

## 14. Detailed Implementation Work Packages

| ID | Task | Key Files Modified / Created | Dependencies |
| :--- | :--- | :--- | :--- |
| **P1.1** | Alembic setup & schema migration | `alembic/` (new), `python/db/models.py`, `python/db/session.py` (WAL/timeout) | None |
| **P1.2** | Raw job content preservation (`job_raw_contents`) | `python/db/models.py`, `python/scrapers/*.py` | P1.1 |
| **P1.3** | Multi-tier provenance (`dataset_tier`) & baseline guard | `python/db/models.py`, `python/db/seed.py`, `python/audit.py` | P1.1 |
| **P1.4** | Job identity, `content_hash` & deduplication | `python/ingestion/deduplication.py`, `python/db/repository.py` (new) | P1.1 |
| **P1.5** | Historical job versioning (`job_versions`) | `python/db/repository.py` | P1.1, P1.4 |
| **P1.6** | Unified `IngestionPipeline` workflow | `python/ingestion/pipeline.py` (new), `python/ingestion/schemas.py` | P1.2–P1.5 |
| **P1.7** | DB-backed Quarantine & Manifest integration | `python/ingestion/quarantine.py`, `python/ingestion/manifest.py` | P1.1, P1.6 |
| **P1.8** | Migrate `live_updater.py` to `IngestionPipeline` | `python/live_updater.py` | P1.6, P1.7 |
| **P1.9** | R-compatible snapshot exporter & equivalence check | `python/db/export_snapshot.py` (new), `python/runner.py` | P1.3 |
| **P1.10** | Integration & equivalence test suite | `tests/integration/test_db_relational.py`, `tests/unit/test_resilient_ingestion.py` | P1.1–P1.9 |

---

## 15. Testing & Acceptance Criteria

- **Database Tests:** `PRAGMA foreign_keys = 1`, `PRAGMA journal_mode = wal`, `alembic upgrade/downgrade` round-trip, `UNIQUE (source, source_job_id)` enforcement.
- **Ingestion & Versioning Tests:** Valid/invalid/malformed records, quarantine status transitions, unchanged job (`last_seen_at` updated, version unchanged), updated job (`version_number` incremented, `job_versions` row created), `live_updater.py` offline fixture end-to-end into SQLite.
- **Provenance & R Equivalence Tests:** Reject `live_feed` writes to `empirical_baseline`; exported `empirical_baseline` CSVs produce identical `real_tab_*.csv` outputs when run through `R/13_run_complete_ecosystem.R`.

---

## 16. Risks, Trade-offs & Unresolved Questions

- **Risks:** Storing `raw_html_gz` in SQLite increases DB size over time (mitigated by zlib compression); `alembic` adds a new dependency to `pyproject.toml`.
- **Unresolved Questions Requiring Approval:**
  1. Approve adding `alembic` to `pyproject.toml` / `requirements.txt`?
  2. Approve storing `raw_html_gz` inside SQLite (`job_raw_contents`) vs. compressed files on disk referenced by path?
  3. Approve designating Python (reading from SQLite) as the sole generator of `dashboard/data.js` until FastAPI is built in Phase 2?

---

## 17. Final Phase 1 Readiness Assessment

**Verdict: READY FOR IMPLEMENTATION UPON APPROVAL.**  
The existing `python/db/` and `python/ingestion/` modules provide a clean foundation. Executing **P1.1 → P1.10** sequentially will unify persistence, protect the `n = 80` empirical baseline, and prepare TechScape for Phase 2 (FastAPI) and Phase 4 (TechScape AI).
