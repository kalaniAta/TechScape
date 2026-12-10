"""
Phase 7 End-to-End Integration Tests:
Ingestion -> AIExtraction -> AgentQueryLog -> Monitoring Telemetry & Benchmark.
"""

from fastapi.testclient import TestClient

from api.deps import get_db
from api.main import app
from python.ai.llm_extractor import extract_and_audit_job
from python.db.repository import upsert_job_with_versioning
from python.db.session import get_engine, get_session, init_db


def test_phase7_e2e_monitoring_and_agent_telemetry(tmp_path):
    db_file = tmp_path / "phase7_e2e.db"
    engine = get_engine(db_path=str(db_file))
    init_db(engine)

    with get_session(engine) as session:
        upsert_job_with_versioning(
            session,
            {
                "job_id": "E2E_JOB_01",
                "source": "TopJobs",
                "source_url": "https://www.topjobs.lk/employer/JobAdvertismentServlet?rid=77",
                "collection_date": "2026-12-10",
                "source_job_id": "TJ_77",
                "date_posted": "2026-12-10",
                "original_title": "Senior Python Engineer",
                "job_title": "Senior Python Engineer",
                "career_category": "Software Engineering",
                "seniority_level": "Senior",
                "company": "LankaCloud",
                "location": "Colombo",
                "work_mode": "Remote",
                "employment_type": "Full-Time",
                "experience_min": 5.0,
                "salary_min": 400000.0,
                "salary_max": 500000.0,
                "currency": "LKR",
            },
            [{"skill_name": "Python", "skill_category": "Programming"}],
            dataset_tier="empirical_baseline",
        )
        extract_and_audit_job(
            session,
            job_id="E2E_JOB_01",
            raw_title="Senior Python Engineer",
            description_text="5+ years Python, FastAPI, Docker, Remote.",
        )

    def override_db():
        with get_session(engine) as session:
            yield session

    app.dependency_overrides[get_db] = override_db
    client = TestClient(app)

    agent_res = client.post(
        "/api/agent/query",
        json={"query": "What are the top skills in Software Engineering?", "dataset_tier": "empirical_baseline"},
    )
    assert agent_res.status_code == 200
    assert agent_res.json()["latency_ms"] >= 0.0

    mon_res = client.get("/api/monitoring/metrics")
    assert mon_res.status_code == 200
    m = mon_res.json()
    assert m["corpus"]["total_jobs"] == 1
    assert m["ai_extractions"]["total"] == 1
    assert m["agent_telemetry"]["total_queries"] == 1
    assert m["agent_telemetry"]["avg_latency_ms"] >= 0.0

    bench_res = client.get("/api/monitoring/benchmark")
    assert bench_res.status_code == 200
    assert bench_res.json()["sample_size"] == 80.0

    app.dependency_overrides.clear()
