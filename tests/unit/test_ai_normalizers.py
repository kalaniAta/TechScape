"""Unit tests for Phase 4 deterministic skill and job-title normalizers."""

from python.ai.normalizers import normalize_job_title, normalize_skill_name


def test_normalize_skill_name_aliases():
    assert normalize_skill_name("k8s") == "Kubernetes"
    assert normalize_skill_name("nodejs") == "Node.js"
    assert normalize_skill_name("Postgres") == "PostgreSQL"
    assert normalize_skill_name("aws cloud") == "AWS"
    assert normalize_skill_name("Docker") == "Docker"


def test_normalize_job_title_cleaning():
    assert normalize_job_title("URGENT: Sr. SE (Java) - Colombo") == "Senior Software Engineer"
    assert normalize_job_title("Hiring: Jr. BA - Remote") == "Junior Business Analyst"
    assert normalize_job_title("Data Engineer") == "Data Engineer"
