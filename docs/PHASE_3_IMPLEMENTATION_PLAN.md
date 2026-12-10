# TechScape – Phase 3 Implementation Plan: Research Pipeline Integration

**Status:** Proposed for Approval  
**Prerequisites:** Phase 1 (`export_tier_snapshot()`, `dataset_tier = 'empirical_baseline'`) & Phase 2 (`python/services/`, `api/`) — **Completed (`0867589`, `ed60eaf`)**

---

## 1. Objectives

1. **Connect SQLite to the R Pipeline via Controlled CSV Exports:** Use [python/db/export_snapshot.py](python/db/export_snapshot.py) (`export_tier_snapshot()`) in [python/runner.py](python/runner.py) to materialize verified `empirical_baseline` snapshots for R without introducing `RSQLite` or `DBI`.
2. **Preserve the Empirical Baseline (`n = 80`):** Guarantee that `data/real_sample/` and `dataset_tier = 'empirical_baseline'` remain isolated and produce byte-for-byte / numerically identical statistical outputs.
3. **Refactor Duplicated R Analysis Logic:** Consolidate overlapping EDA code between `R/05_job_market_analysis.R`–`R/09_cross_analysis.R` (synthetic) and [R/11_run_real_analysis_pipeline.R](R/11_run_real_analysis_pipeline.R) (real) into shared parameterized R helper functions.
4. **Verify Reproducibility:** Add automated equivalence checks comparing CSV-based vs. DB-snapshot-based R outputs (`outputs/tables/real_tab_*.csv`).

---

## 2. Proposed Data Flow

```mermaid
flowchart LR
    DB[("data/techscape.db\n(dataset_tier = 'empirical_baseline')")] -->|"python/db/export_snapshot.py"| SNAP["data/processed/snapshots/empirical_baseline/\n(jobs_snapshot.csv, job_skills_snapshot.csv, snapshot_metadata.json)"]
    SNAP -->|"R/01_import.R"| R_PIPE["R/11, R/09_emp, R/10_ind, R/12_inf"]
    R_PIPE --> OUT["outputs/tables/, outputs/figures/, outputs/findings/"]
    OUT -->|"Equivalence Check"| AUDIT["python/audit.py & pytest"]
```

---

## 3. Work Packages

### P3.1 – Controlled Snapshot Export in `python/runner.py`
- **Modified Files:** [python/runner.py](python/runner.py), [python/db/export_snapshot.py](python/db/export_snapshot.py)
- **Changes:**
  - Add `--export-snapshot` (and automatic pre-R export in `--all` / `--r-pipeline` modes) in `python/runner.py` to export `dataset_tier='empirical_baseline'` to `data/processed/snapshots/empirical_baseline/`.
  - Also export `macro_labour_indicators.csv` from `MacroIndicator` in `export_snapshot.py` so R receives a complete, hash-verified snapshot (`snapshot_metadata.json`).
  - Verify `jobs_count == 80` before invoking `Rscript`.
- **Acceptance Criteria:** `python python/runner.py --export-snapshot` writes `jobs_snapshot.csv` (`n=80`), `job_skills_snapshot.csv` (`n=290/291`), and `snapshot_metadata.json` with SHA-256 hashes.

### P3.2 – Parameterize `R/11_run_real_analysis_pipeline.R` to Consume Snapshots
- **Modified Files:** [R/11_run_real_analysis_pipeline.R](R/11_run_real_analysis_pipeline.R), [R/13_run_complete_ecosystem.R](R/13_run_complete_ecosystem.R)
- **Changes:**
  - Check for `data/processed/snapshots/empirical_baseline/jobs_snapshot.csv` (or an environment/CLI override `TECHSCAPE_USE_DB_SNAPSHOT=1`), falling back cleanly to `data/real_sample/` if no snapshot is present so standalone `Rscript R/13_run_complete_ecosystem.R` in CI continues working unchanged.
  - Ensure `R/13_run_complete_ecosystem.R` does **not** overwrite `dashboard/data.js` unless explicitly requested (`TECHSCAPE_EXPORT_DASHBOARD_JS=1`).
- **Acceptance Criteria:** Running `R/13_run_complete_ecosystem.R` with DB snapshot produces identical `real_tab_*.csv` values to running directly from `data/real_sample/`.

### P3.3 – Refactor Duplicated R Analysis Logic
- **New / Modified Files:** `R/lib_eda_helpers.R` (new), `R/05_job_market_analysis.R`–`R/09_cross_analysis.R`, [R/11_run_real_analysis_pipeline.R](R/11_run_real_analysis_pipeline.R)
- **Changes:**
  - Extract shared summary-table and plotting helpers (career distribution, top skills, LKR salary summary, experience by career, entry vs. experienced comparison) into `R/lib_eda_helpers.R`.
  - Have both `R/05`–`R/09` (synthetic) and `R/11` (real) call these parameterized helpers while keeping their output prefixes (`tab_*`/`fig_*` vs. `real_tab_*`/`real_fig_*`) strictly separated.
- **Acceptance Criteria:** Zero duplicated calculation logic between synthetic and real EDA scripts; all existing `tests/testthat.R` and `tests/data_quality/test_real_and_inferential.R` checks pass.

### P3.4 – Reproducibility & Equivalence Verification
- **New / Modified Files:** `tests/integration/test_phase3_reproducibility.py`, [python/audit.py](python/audit.py)
- **Changes:**
  - Add Python integration tests verifying `export_tier_snapshot("empirical_baseline")` matches `data/real_sample/jobs_real_sample.csv` (`n=80`, identical `job_id`s, `is_synthetic=FALSE`, valid `source_url`s).
  - Add a reproducibility verification script/check comparing `outputs/tables/real_tab_*.csv` generated from `data/real_sample/` vs. DB snapshot.
- **Acceptance Criteria:** 100% row-level and statistical equivalence verified.

---

## 4. Manual Verification Methods

1. **Verify Snapshot Export & Baseline Integrity:**
   - Run `python python/runner.py --export-snapshot` (or `python -c "from python.db.export_snapshot import export_tier_snapshot; print(export_tier_snapshot('data/processed/snapshots/empirical_baseline'))"`).
   - Inspect `data/processed/snapshots/empirical_baseline/snapshot_metadata.json` and confirm `jobs_count == 80`, `dataset_tier == "empirical_baseline"`, and valid SHA-256 hashes.
2. **Verify R Pipeline Execution Against Snapshot (if R is installed):**
   - Set `$env:TECHSCAPE_USE_DB_SNAPSHOT="1"` and run `Rscript R/13_run_complete_ecosystem.R`.
   - Run `git diff outputs/tables/` and confirm zero numerical drift in `real_tab_*.csv` compared to the frozen empirical baseline.
3. **Verify R Test Suite & Python Audit:**
   - Run `Rscript tests/testthat.R` and `python -m python.audit`.
   - Run `python -m pytest tests/ -q` and confirm all tests pass.

---

## 5. Definition of Done for Phase 3
- `python/runner.py` exports verified `empirical_baseline` snapshots from SQLite before running R.
- Duplicated EDA logic between `R/05`–`R/09` and `R/11` is consolidated into `R/lib_eda_helpers.R`.
- `n = 80` empirical baseline results remain 100% reproducible, verified by `python/audit.py`, `pytest`, and `testthat`.
