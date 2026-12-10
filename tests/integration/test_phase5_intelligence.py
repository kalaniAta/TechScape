"""
Phase 5 Integration Tests: Labour Market Intelligence Service & FastAPI Endpoints.
"""

import pytest
from fastapi.testclient import TestClient

from api.deps import get_db
from api.main import app
from python.db.repository import upsert_job_with_versioning
from python.db.session import get_engine, get_session, init_db


@pytest.fixture
def intel_client(tmp_path):
    db_file = tmp_path / "phase5_intel.db"
    engine = get_engine(db_path=str(db_file))
    init_db(engine)

    with get_session(engine) as session:
        # 2 baseline jobs sharing Python + Docker
        for idx in (1, 2):
            upsert_job_with_versioning(
                session,
                {
                    "job_id": f"EMP_I_{idx}",
                    "source": "TopJobs",
                    "source_url": f"https://www.topjobs.lk/employer/JobAdvertismentServlet?rid={idx}",
                    "collection_date": "2026-12-10",
                    "source_job_id": f"TJ_EMP_{idx}",
                    "date_posted": "2026-08-15",
                    "original_title": "Backend Engineer",
                    "job_title": "Backend Engineer",
                    "career_category": "Software Engineering",
                    "seniority_level": "Mid",
                    "company": f"Co{idx}",
                    "location": "Colombo",
                    "work_mode": "Hybrid",
                    "employment_type": "Full-Time",
                    "experience_min": float(idx + 1),
                    "salary_min": 200000.0,
                    "salary_max": 300000.0,
                    "currency": "LKR",
                },
                [
                    {"skill_name": "Python", "skill_category": "Programming"},
                    {"skill_name": "Docker", "skill_category": "DevOps"},
                ],
                dataset_tier="empirical_baseline",
            )

        # 2 live_feed jobs with Kubernetes emerging
        for idx in (1, 2):
            upsert_job_with_versioning(
                session,
                {
                    "job_id": f"LIVE_I_{idx}",
                    "source": "ITPro",
                    "source_url": f"https://www.itpro.lk/job/{idx}",
                    "collection_date": "2026-12-10",
                    "source_job_id": f"ITP_{idx}",
                    "date_posted": "2026-12-09",
                    "original_title": "Cloud Engineer",
                    "job_title": "Cloud Engineer",
                    "career_category": "Cloud & DevOps",
                    "seniority_level": "Senior",
                    "company": f"CloudCo{idx}",
                    "location": "Colombo",
                    "work_mode": "Remote",
                    "employment_type": "Full-Time",
                    "experience_min": 5.0,
                },
                [
                    {"skill_name": "Kubernetes", "skill_category": "DevOps"},
                    {"skill_name": "Docker", "skill_category": "DevOps"},
                ],
                dataset_tier="live_feed",
            )

    def override_db():
        with get_session(engine) as session:
            yield session

    app.dependency_overrides[get_db] = override_db
    client = TestClient(app)
    yield client
    app.dependency_overrides.clear()


def test_intelligence_cooccurrence(intel_client):
    res = intel_client.get("/api/intelligence/cooccurrence?dataset_tier=empirical_baseline&min_pair_count=2")
    assert res.status_code == 200
    data = res.json()
    assert data["total_jobs"] == 2
    assert data["pairs"][0]["skill_a"] == "Docker"
    assert data["pairs"][0]["skill_b"] == "Python"
    assert data["pairs"][0]["pair_count"] == 2
    assert data["pairs"][0]["jaccard_similarity"] == 1.0


def test_intelligence_trends_emerging_and_roles(intel_client):
    trends = intel_client.get("/api/intelligence/trends?dataset_tier=empirical_baseline")
    assert trends.status_code == 200
    assert trends.json()["periods"][0]["period"] == "2026-08"
    assert trends.json()["periods"][0]["total_postings"] == 2

    emerging = intel_client.get("/api/intelligence/emerging?min_mentions=2")
    assert emerging.status_code == 200
    em_data = emerging.json()
    assert em_data["sample_size_warning"] is not None
    k8s = [i for i in em_data["items"] if i["skill_name"] == "Kubernetes"][0]
    assert k8s["status"] == "emerging"
    assert k8s["delta_pct"] == 100.0

    roles = intel_client.get("/api/intelligence/roles?dataset_tier=empirical_baseline")
    assert roles.status_code == 200
    role_row = roles.json()["roles"][0]
    assert role_row["career_category"] == "Software Engineering"
    assert role_row["avg_experience_min"] == 2.5
    assert role_row["median_lkr_salary"] == 250000.0
