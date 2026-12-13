"""
Phase 2 Integration Tests: FastAPI endpoints & database service layer.
"""

import pytest
from fastapi.testclient import TestClient

from api.deps import get_db
from api.main import app
from python.db.models import MacroIndicator
from python.db.repository import upsert_job_with_versioning
from python.db.session import get_engine, get_session, init_db


@pytest.fixture
def api_client(tmp_path):
    db_file = tmp_path / "api_test.db"
    engine = get_engine(db_path=str(db_file))
    init_db(engine)

    with get_session(engine) as session:
        upsert_job_with_versioning(
            session,
            {
                "job_id": "EMP_API_001",
                "source": "TopJobs",
                "source_url": "https://www.topjobs.lk/employer/JobAdvertismentServlet?rid=1",
                "collection_date": "2026-12-10",
                "source_job_id": "TJ_101",
                "date_posted": "2026-12-09",
                "original_title": "Backend Engineer",
                "job_title": "Backend Engineer",
                "career_category": "Software Engineering",
                "seniority_level": "Mid",
                "company": "LankaTech",
                "location": "Colombo",
                "work_mode": "Hybrid",
                "employment_type": "Full-Time",
            },
            [{"skill_name": "Python", "skill_category": "Programming"}],
            dataset_tier="empirical_baseline",
        )
        session.add(
            MacroIndicator(
                indicator_id="MACRO_TEST_1",
                indicator_name="ICT Export Earnings",
                year=2024,
                value=1200.0,
                unit="USD Millions",
                source="CBSL",
            )
        )

    def override_get_db():
        with get_session(engine) as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db
    client = TestClient(app)
    yield client
    app.dependency_overrides.clear()


def test_health_endpoint(api_client):
    res = api_client.get("/api/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["journal_mode"].lower() == "wal"


def test_jobs_and_versions_endpoints(api_client):
    res = api_client.get("/api/jobs?dataset_tier=empirical_baseline")
    assert res.status_code == 200
    data = res.json()
    assert data["total"] == 1
    assert data["items"][0]["job_id"] == "EMP_API_001"

    detail = api_client.get("/api/jobs/EMP_API_001")
    assert detail.status_code == 200
    assert detail.json()["skills"][0]["skill_name"] == "Python"

    versions = api_client.get("/api/jobs/EMP_API_001/versions")
    assert versions.status_code == 200
    assert len(versions.json()["versions"]) == 1

    missing = api_client.get("/api/jobs/NON_EXISTENT")
    assert missing.status_code == 404


def test_skills_macro_and_pipeline_endpoints(api_client):
    skills_res = api_client.get("/api/skills/top?dataset_tier=empirical_baseline")
    assert skills_res.status_code == 200
    assert skills_res.json()["items"][0]["skill_name"] == "Python"

    macro_res = api_client.get("/api/macro")
    assert macro_res.status_code == 200
    assert macro_res.json()["items"][0]["indicator_name"] == "ICT Export Earnings"

    runs_res = api_client.get("/api/pipeline/runs")
    assert runs_res.status_code == 200
    assert "items" in runs_res.json()

    q_res = api_client.get("/api/pipeline/quarantine")
    assert q_res.status_code == 200
    assert "items" in q_res.json()


def test_live_refresh_endpoint_and_cooldown(api_client, monkeypatch):
    import python.services.pipeline_service as ps
    from python.live_updater import run_live_update

    def offline_run_live_update(**kwargs):
        kwargs["use_fixtures"] = True
        return run_live_update(**kwargs)

    monkeypatch.setattr(ps, "run_live_update", offline_run_live_update)

    first = api_client.post("/api/live/refresh")
    assert first.status_code == 200
    first_body = first.json()
    assert first_body["status"] == "refreshed"
    assert first_body["total_retrieved"] >= 1

    jobs_res = api_client.get("/api/jobs?dataset_tier=live_feed")
    assert jobs_res.status_code == 200
    assert jobs_res.json()["total"] >= 1

    second = api_client.post("/api/live/refresh")
    assert second.status_code == 200
    second_body = second.json()
    assert second_body["status"] == "skipped"
    assert second_body["reason"] == "cooldown_active"

    forced = api_client.post("/api/live/refresh?force=true")
    assert forced.status_code == 200
    assert forced.json()["status"] == "refreshed"


def test_ai_repair_and_quarantine_replay(tmp_path):
    from sqlalchemy import select

    from api.deps import get_db
    from api.main import app
    from python.db.models import AIExtraction, QuarantinedRecordModel
    from python.db.session import get_engine, get_session, init_db
    from python.ingestion.pipeline import UnifiedIngestionPipeline

    db_file = tmp_path / "repair_replay.db"
    engine = get_engine(db_path=str(db_file))
    init_db(engine)

    # 1. Pipeline WITHOUT AI repair quarantines extractable & provenance errors
    p_no_repair = UnifiedIngestionPipeline(
        source_name="topjobs",
        dataset_tier="live_feed",
        engine=engine,
        enable_ai_repair=False,
    )
    res1 = p_no_repair.run(
        [
            {
                "job_id": "REPAIR_JOB_1",
                "source": "TopJobs",
                "source_url": "https://www.topjobs.lk/employer/JobAdvertismentServlet?rid=901",
                "collection_date": "2026-12-13",
                "source_job_id": "TJ_901",
                "date_posted": "2026-12-13",
                "original_title": "Senior QA Automation Engineer",
                "job_title": "Senior QA Automation Engineer",
                "career_category": "InvalidCategory",
                "seniority_level": "Senior",
                "company": "ColomboTech",
                "location": "Colombo",
                "work_mode": "Onsite",
                "employment_type": "Full-Time",
            },
            {
                "job_id": "BAD_PROV_1",
                "source": "TopJobs",
                "source_url": "https://www.topjobs.lk/employer/JobAdvertismentServlet?rid=902",
                "collection_date": "2026-12-13",
                "source_job_id": "TJ_902",
                "date_posted": "2026-12-13",
                "original_title": "Software Engineer",
                "job_title": "Software Engineer",
                "career_category": "Software Engineering",
                "seniority_level": "Mid",
                "company": "Confidential",
                "location": "Colombo",
                "work_mode": "Hybrid",
                "employment_type": "Full-Time",
            },
        ]
    )
    assert res1.records_quarantined == 2

    # 2. Replay via API with AI repair enabled: REPAIR_JOB_1 is rescued, BAD_PROV_1 stays quarantined
    def override_get_db():
        with get_session(engine) as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db
    client = TestClient(app)
    try:
        # Before replay: 0 accepted, 2 pending, 0 resolved
        pre_mon = client.get("/api/monitoring/metrics")
        assert pre_mon.status_code == 200
        pre_ph = pre_mon.json()["pipeline_health"]
        assert pre_ph["pending_quarantined_records"] == 2
        assert pre_ph["resolved_quarantined_records"] == 0

        replay_res = client.post("/api/pipeline/quarantine/replay?use_ai_repair=true")
        assert replay_res.status_code == 200
        body = replay_res.json()
        assert body["status"] == "completed"
        assert body["checked"] == 2
        assert body["resolved"] == 1
        assert body["still_quarantined"] == 1

        # After replay: 1 accepted, 1 pending, 1 resolved
        post_mon = client.get("/api/monitoring/metrics")
        assert post_mon.status_code == 200
        post_ph = post_mon.json()["pipeline_health"]
        assert post_ph["total_records_accepted"] == 1
        assert post_ph["pending_quarantined_records"] == 1
        assert post_ph["resolved_quarantined_records"] == 1

        jobs_res = client.get("/api/jobs?dataset_tier=live_feed")
        assert jobs_res.status_code == 200
        assert jobs_res.json()["total"] == 1
        assert jobs_res.json()["items"][0]["job_id"] == "REPAIR_JOB_1"
    finally:
        app.dependency_overrides.clear()

    with get_session(engine) as session:
        audit = session.execute(
            select(AIExtraction).where(AIExtraction.job_id == "REPAIR_JOB_1")
        ).scalar_one_or_none()
        assert audit is not None
        assert audit.extraction_method == "llm_repair"

        q_rows = session.execute(select(QuarantinedRecordModel)).scalars().all()
        statuses = {q.status for q in q_rows}
        assert "resolved" in statuses
        assert "pending_review" in statuses


def test_macro_sync_csv_and_world_bank_gap_fill(api_client, tmp_path, monkeypatch):
    import python.services.macro_service as ms

    csv_file = tmp_path / "macro_test.csv"
    csv_file.write_text(
        "indicator_id,indicator_name,year,quarter,population_group,value,unit,source\n"
        "IND_UNEMP_TOT_2025,National Unemployment Rate,2025,Annual,National Total,3.9,Percentage (%),DCS_LFS_2025\n",
        encoding="utf-8",
    )
    monkeypatch.setattr(ms, "DEFAULT_MACRO_CSV", str(csv_file))
    monkeypatch.setattr(
        ms,
        "fetch_world_bank_indicators",
        lambda timeout=10: [
            # Same (National Unemployment Rate, 2025) must NOT overwrite DCS_LFS_2025
            {
                "indicator_id": "WB_SL.UEM.TOTL.ZS_2025",
                "indicator_name": "National Unemployment Rate",
                "year": 2025,
                "quarter": "Annual",
                "population_group": "National Total",
                "value": 9.9,
                "unit": "Percentage (%)",
                "source": "WorldBank_API_SL.UEM.TOTL.ZS_2025",
            },
            # Missing year 2015 SHOULD be gap-filled
            {
                "indicator_id": "WB_SL.UEM.TOTL.ZS_2015",
                "indicator_name": "National Unemployment Rate",
                "year": 2015,
                "quarter": "Annual",
                "population_group": "National Total",
                "value": 4.7,
                "unit": "Percentage (%)",
                "source": "WorldBank_API_SL.UEM.TOTL.ZS_2015",
            },
        ],
    )

    res = api_client.post("/api/macro/sync?include_world_bank=true")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "synced"
    assert body["csv_inserted"] == 1
    assert body["world_bank_inserted"] == 1

    macro_items = api_client.get("/api/macro?indicator_name=National%20Unemployment%20Rate").json()["items"]
    by_year = {item["year"]: item for item in macro_items}
    assert by_year[2025]["source"] == "DCS_LFS_2025"
    assert by_year[2025]["value"] == 3.9
    assert by_year[2015]["source"] == "WorldBank_API_SL.UEM.TOTL.ZS_2015"
    assert by_year[2015]["value"] == 4.7


def test_create_macro_indicator_via_api(api_client, tmp_path, monkeypatch):
    import python.services.macro_service as ms

    csv_file = tmp_path / "macro_create.csv"
    csv_file.write_text(
        "indicator_id,indicator_name,year,quarter,population_group,value,unit,source\n",
        encoding="utf-8",
    )
    monkeypatch.setattr(ms, "DEFAULT_MACRO_CSV", str(csv_file))

    res = api_client.post(
        "/api/macro",
        json={
            "indicator_name": "National Unemployment Rate",
            "year": 2026,
            "quarter": "Q2",
            "population_group": "National Total",
            "value": 4.0,
            "unit": "Percentage (%)",
            "source": "DCS_LFS_Q2_2026",
        },
    )
    assert res.status_code == 200
    created = res.json()
    assert created["indicator_id"].startswith("IND_")
    assert created["value"] == 4.0
    assert created["quarter"] == "Q2"

    # Verify persisted to CSV and queryable via GET /api/macro
    csv_text = csv_file.read_text(encoding="utf-8")
    assert "DCS_LFS_Q2_2026" in csv_text
    assert "4" in csv_text

    listed = api_client.get("/api/macro?indicator_name=National%20Unemployment%20Rate").json()["items"]
    assert any(item["indicator_id"] == created["indicator_id"] and item["value"] == 4.0 for item in listed)

    # Non-predefined indicator must be strictly rejected
    rejected = api_client.post(
        "/api/macro",
        json={
            "indicator_name": "Estimated IT-BPM Workforce Size",
            "year": 2026,
            "quarter": "Annual",
            "value": 165000,
            "unit": "Headcount",
            "source": "SLASSCOM_Workforce_Survey_2026",
        },
    )
    assert rejected.status_code == 422
