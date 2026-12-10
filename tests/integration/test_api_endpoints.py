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
