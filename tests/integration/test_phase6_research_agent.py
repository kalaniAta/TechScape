"""
Phase 6 Integration Tests: LangGraph AI Research Agent & POST /api/agent/query.
"""

import pytest
from fastapi.testclient import TestClient

from api.deps import get_db
from api.main import app
from python.db.repository import upsert_job_with_versioning
from python.db.session import get_engine, get_session, init_db


@pytest.fixture
def agent_client(tmp_path):
    db_file = tmp_path / "phase6_agent.db"
    engine = get_engine(db_path=str(db_file))
    init_db(engine)

    with get_session(engine) as session:
        for idx in (1, 2):
            upsert_job_with_versioning(
                session,
                {
                    "job_id": f"EMP_A_{idx}",
                    "source": "TopJobs",
                    "source_url": f"https://www.topjobs.lk/employer/JobAdvertismentServlet?rid={idx}",
                    "collection_date": "2026-12-10",
                    "source_job_id": f"TJ_A_{idx}",
                    "date_posted": "2026-08-20",
                    "original_title": "Software Engineer",
                    "job_title": "Software Engineer",
                    "career_category": "Software Engineering",
                    "seniority_level": "Mid",
                    "company": f"AgentCo{idx}",
                    "location": "Colombo",
                    "work_mode": "Hybrid",
                    "employment_type": "Full-Time",
                    "experience_min": 2.0,
                    "salary_min": 250000.0,
                    "salary_max": 350000.0,
                    "currency": "LKR",
                },
                [
                    {"skill_name": "Python", "skill_category": "Programming"},
                    {"skill_name": "FastAPI", "skill_category": "Framework"},
                ],
                dataset_tier="empirical_baseline",
            )

    def override_db():
        with get_session(engine) as session:
            yield session

    app.dependency_overrides[get_db] = override_db
    client = TestClient(app)
    yield client
    app.dependency_overrides.clear()


def test_agent_query_skills_and_cooccurrence(agent_client):
    res = agent_client.post(
        "/api/agent/query",
        json={
            "query": "What are the top skills and co-occurring stacks in Software Engineering?",
            "dataset_tier": "empirical_baseline",
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["mode"] == "deterministic"
    assert "query_top_skills" in body["tools_called"]
    assert "query_skill_cooccurrence" in body["tools_called"]
    assert "Python" in body["answer_markdown"]
    assert body["citations"][0]["sample_size"] == 2
    assert body["citations"][0]["dataset_tier"] == "empirical_baseline"


def test_agent_query_roles_and_salary(agent_client):
    res = agent_client.post(
        "/api/agent/query",
        json={
            "query": "Show role experience and LKR salary trends",
            "dataset_tier": "empirical_baseline",
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert "query_role_trends" in body["tools_called"]
    assert "Software Engineering" in body["answer_markdown"]
    assert "300000.0" in body["answer_markdown"]


def test_agent_handles_greeting_and_out_of_scope(agent_client):
    res = agent_client.post(
        "/api/agent/query",
        json={"query": "Hi how are you", "dataset_tier": "empirical_baseline"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["tools_called"] == []
    assert "TechScape AI Research Agent" in body["answer_markdown"]
