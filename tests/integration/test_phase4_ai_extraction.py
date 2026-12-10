"""Integration tests for Phase 4 LLM extraction, audit persistence, evaluator, and API."""

from fastapi.testclient import TestClient

from api.deps import get_db
from api.main import app
from python.ai.evaluator import evaluate_against_empirical_baseline
from python.ai.llm_extractor import extract_and_audit_job
from python.db.repository import upsert_job_with_versioning
from python.db.session import get_engine, get_session, init_db


def test_extract_audit_and_api_endpoint(tmp_path):
    db_file = tmp_path / "phase4_test.db"
    engine = get_engine(db_path=str(db_file))
    init_db(engine)

    with get_session(engine) as session:
        upsert_job_with_versioning(
            session,
            {
                "job_id": "LIVE_AI_001",
                "source": "TopJobs",
                "source_url": "https://www.topjobs.lk/employer/JobAdvertismentServlet?rid=55",
                "collection_date": "2026-12-10",
                "source_job_id": "TJ_55",
                "date_posted": "2026-12-10",
                "original_title": "Sr. SE (Python/Docker)",
                "job_title": "Senior Software Engineer",
                "career_category": "Software Engineering",
                "seniority_level": "Senior",
                "company": "LankaAI",
                "location": "Colombo",
                "work_mode": "Hybrid",
                "employment_type": "Full-Time",
            },
            [],
            dataset_tier="live_feed",
        )
        audit = extract_and_audit_job(
            session,
            job_id="LIVE_AI_001",
            raw_title="Sr. SE (Python/Docker)",
            description_text="Looking for Senior Software Engineer with Python, Docker, Kubernetes, 5 years experience.",
        )
        assert audit.extraction_method == "hybrid"
        assert audit.confidence_score >= 0.75

    def override_db():
        with get_session(engine) as session:
            yield session

    app.dependency_overrides[get_db] = override_db
    client = TestClient(app)
    res = client.get("/api/jobs/LIVE_AI_001/extractions")
    app.dependency_overrides.clear()

    assert res.status_code == 200
    items = res.json()["extractions"]
    assert len(items) == 1
    assert items[0]["job_id"] == "LIVE_AI_001"


def test_evaluator_runs_against_empirical_baseline():
    metrics = evaluate_against_empirical_baseline()
    assert metrics["sample_size"] == 80.0
    assert 0.0 <= metrics["career_category_accuracy"] <= 1.0
    assert 0.0 <= metrics["skill_f1"] <= 1.0
