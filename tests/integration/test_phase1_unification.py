"""
Phase 1 Integration Tests: WAL, Versioning, Provenance, Unified Ingestion & R Snapshot Export.
"""

import pytest
from sqlalchemy import select

from python.db.export_snapshot import export_tier_snapshot
from python.db.models import Job, JobRawContent, JobVersion, PipelineRun, QuarantinedRecordModel
from python.db.repository import upsert_job_with_versioning
from python.db.session import get_engine, get_session, init_db
from python.ingestion.pipeline import UnifiedIngestionPipeline


@pytest.fixture
def phase1_engine(tmp_path):
    db_file = tmp_path / "phase1_test.db"
    engine = get_engine(db_path=str(db_file))
    init_db(engine)
    return engine


def _sample_job(job_id="JOB_P1_001", title="Software Engineer", salary_min=150000.0):
    return {
        "job_id": job_id,
        "source": "TopJobs",
        "source_url": "https://www.topjobs.lk/employer/JobAdvertismentServlet?rid=1",
        "collection_date": "2026-12-10",
        "source_job_id": "TJ_999",
        "date_posted": "2026-12-09",
        "original_title": title,
        "job_title": title,
        "career_category": "Software Engineering",
        "seniority_level": "Mid",
        "company": "Acme Lanka",
        "location": "Colombo",
        "work_mode": "Hybrid",
        "employment_type": "Full-Time",
        "salary_min": salary_min,
        "salary_max": salary_min + 50000.0 if salary_min else None,
        "currency": "LKR" if salary_min else None,
    }


def test_wal_and_pragmas_enabled(phase1_engine):
    with get_session(phase1_engine) as session:
        cursor = session.connection().connection.cursor()
        cursor.execute("PRAGMA journal_mode;")
        mode = cursor.fetchone()[0].lower()
        cursor.execute("PRAGMA foreign_keys;")
        fk = cursor.fetchone()[0]
        cursor.close()
        assert mode == "wal"
        assert fk == 1


def test_job_versioning_and_raw_content_preservation(phase1_engine):
    skills_v1 = [{"skill_name": "Java", "skill_category": "Programming"}]
    skills_v2 = [
        {"skill_name": "Java", "skill_category": "Programming"},
        {"skill_name": "Spring Boot", "skill_category": "Framework"},
    ]

    with get_session(phase1_engine) as session:
        outcome1, job1 = upsert_job_with_versioning(
            session,
            _sample_job(),
            skills_v1,
            dataset_tier="live_feed",
            description_text="Requires Java",
            raw_html="<html><body>Requires Java</body></html>",
        )
        assert outcome1 == "inserted"
        assert job1.current_version == 1

        # Unchanged re-ingestion -> deduplicated
        outcome_dup, _ = upsert_job_with_versioning(
            session, _sample_job(), skills_v1, dataset_tier="live_feed"
        )
        assert outcome_dup == "deduplicated"

        # Changed skills -> version 2
        outcome2, job2 = upsert_job_with_versioning(
            session,
            _sample_job(),
            skills_v2,
            dataset_tier="live_feed",
            description_text="Requires Java and Spring Boot",
        )
        assert outcome2 == "updated"
        assert job2.current_version == 2

        versions = session.execute(
            select(JobVersion).where(JobVersion.job_id == "JOB_P1_001")
        ).scalars().all()
        assert len(versions) == 2

        raws = session.execute(
            select(JobRawContent).where(JobRawContent.job_id == "JOB_P1_001")
        ).scalars().all()
        assert len(raws) == 2
        assert raws[0].raw_html_gz is not None


def test_empirical_baseline_protection(phase1_engine):
    with get_session(phase1_engine) as session:
        upsert_job_with_versioning(
            session, _sample_job(job_id="EMP_001"), [], dataset_tier="empirical_baseline"
        )
        with pytest.raises(ValueError, match="Empirical baseline protection"):
            upsert_job_with_versioning(
                session,
                _sample_job(job_id="EMP_001", salary_min=200000.0),
                [],
                dataset_tier="live_feed",
            )


def test_unified_pipeline_quarantine_and_snapshot_export(phase1_engine, tmp_path):
    pipeline = UnifiedIngestionPipeline(
        source_name="TopJobs", dataset_tier="live_feed", engine=phase1_engine
    )
    valid_rec = _sample_job(job_id="LIVE_001")
    invalid_rec = {"job_id": "BAD_001", "job_title": "Unknown Role", "company": "Test"}

    res = pipeline.run([valid_rec, invalid_rec])
    assert res.records_read == 2
    assert res.records_inserted == 1
    assert res.records_quarantined == 1

    with get_session(phase1_engine) as session:
        runs = session.execute(select(PipelineRun)).scalars().all()
        assert len(runs) == 1
        q_rows = session.execute(select(QuarantinedRecordModel)).scalars().all()
        assert len(q_rows) == 1
        assert q_rows[0].status == "pending_review"

    snap_dir = tmp_path / "snapshots"
    meta = export_tier_snapshot(str(snap_dir), dataset_tier="live_feed", engine=phase1_engine)
    assert meta["jobs_count"] == 1
    assert (snap_dir / "jobs_snapshot.csv").exists()
    assert (snap_dir / "snapshot_metadata.json").exists()
