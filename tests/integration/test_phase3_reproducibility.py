"""
Phase 3 Integration Tests: Controlled SQLite -> R Snapshot Export & Reproducibility.
"""

import csv
import json
import os

from python.db.export_snapshot import export_tier_snapshot
from python.db.repository import upsert_job_with_versioning
from python.db.seed import seed_database
from python.db.session import get_engine, get_session, init_db

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
REAL_JOBS_CSV = os.path.join(PROJECT_ROOT, "data", "real_sample", "jobs_real_sample.csv")


def test_empirical_baseline_snapshot_reproducibility(tmp_path):
    db_file = tmp_path / "phase3_repro.db"
    engine = get_engine(db_path=str(db_file))
    init_db(engine)
    seed_counts = seed_database(engine=engine)

    # Insert a live_feed record to verify strict tier isolation on export
    with get_session(engine) as session:
        upsert_job_with_versioning(
            session,
            {
                "job_id": "LIVE_ISOLATION_TEST_01",
                "source": "TopJobs",
                "source_url": "https://www.topjobs.lk/employer/JobAdvertismentServlet?rid=999",
                "collection_date": "2026-12-10",
                "source_job_id": "TJ_ISOLATION_999",
                "date_posted": "2026-12-10",
                "original_title": "AI Engineer",
                "job_title": "AI Engineer",
                "career_category": "Data & AI / ML",
                "seniority_level": "Mid",
                "company": "TestCorp",
                "location": "Colombo",
                "work_mode": "Remote",
                "employment_type": "Full-Time",
            },
            [{"skill_name": "Python", "skill_category": "Programming"}],
            dataset_tier="live_feed",
        )

    snap_dir = tmp_path / "snapshot_out"
    meta = export_tier_snapshot(str(snap_dir), dataset_tier="empirical_baseline", engine=engine)

    assert meta["jobs_count"] == 80
    assert meta["skills_count"] == seed_counts["job_skills_total"]
    assert meta["macro_count"] == seed_counts["macro_total"]
    assert (snap_dir / "jobs_snapshot.csv").exists()
    assert (snap_dir / "job_skills_snapshot.csv").exists()
    assert (snap_dir / "macro_snapshot.csv").exists()

    with open(snap_dir / "snapshot_metadata.json", "r", encoding="utf-8") as f:
        saved_meta = json.load(f)
    assert saved_meta["jobs_sha256"] == meta["jobs_sha256"]

    with open(REAL_JOBS_CSV, "r", encoding="utf-8") as f:
        expected_ids = {row["job_id"] for row in csv.DictReader(f)}
    with open(snap_dir / "jobs_snapshot.csv", "r", encoding="utf-8") as f:
        exported_ids = {row["job_id"] for row in csv.DictReader(f)}

    assert exported_ids == expected_ids
    assert "LIVE_ISOLATION_TEST_01" not in exported_ids
