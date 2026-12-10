"""
TechScape FastAPI Backend
=========================
Serves job postings, version history, skills, macroeconomic indicators,
pipeline audit logs, and the static dashboard frontend.
"""

import os
import time
from contextlib import asynccontextmanager
from typing import Optional

from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from api.deps import get_db
from python.ai.evaluator import evaluate_against_empirical_baseline
from python.ai.research_agent import run_research_query
from python.config import load_env_file
from python.db.session import init_db
from python.services.intelligence_service import (
    get_emerging_technologies,
    get_role_and_experience_trends,
    get_skill_cooccurrence,
    get_time_demand_trends,
)
from python.services.job_service import (
    get_job_detail,
    get_job_extractions,
    get_job_versions,
    list_jobs,
)
from python.services.macro_service import list_macro_indicators
from python.services.monitoring_service import (
    get_system_monitoring_metrics,
    log_agent_query,
)
from python.services.pipeline_service import list_pipeline_runs, list_quarantined_records
from python.services.skill_service import get_top_skills

PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DASHBOARD_DIR = os.path.join(PROJECT_ROOT, "dashboard")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    load_env_file()
    init_db()
    yield


app = FastAPI(
    title="TechScape API",
    version="1.0.0",
    description="Sri Lankan IT Labour Market Analytics & Empirical Data Platform API",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health_check(db: Session = Depends(get_db)):
    cursor = db.connection().connection.cursor()
    cursor.execute("PRAGMA journal_mode;")
    mode = cursor.fetchone()[0]
    cursor.close()
    return {"status": "ok", "journal_mode": mode}


@app.get("/api/jobs")
def api_list_jobs(
    dataset_tier: str = Query(default="empirical_baseline"),
    career_category: Optional[str] = Query(default=None),
    seniority_level: Optional[str] = Query(default=None),
    work_mode: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    total, items = list_jobs(
        db,
        dataset_tier=dataset_tier,
        career_category=career_category,
        seniority_level=seniority_level,
        work_mode=work_mode,
        search=search,
        limit=limit,
        offset=offset,
    )
    return {"total": total, "dataset_tier": dataset_tier, "items": items}


@app.get("/api/jobs/{job_id}")
def api_get_job(job_id: str, db: Session = Depends(get_db)):
    detail = get_job_detail(db, job_id)
    if detail is None:
        raise HTTPException(status_code=404, detail=f"Job '{job_id}' not found")
    return detail


@app.get("/api/jobs/{job_id}/versions")
def api_get_job_versions(job_id: str, db: Session = Depends(get_db)):
    versions = get_job_versions(db, job_id)
    if not versions:
        raise HTTPException(status_code=404, detail=f"No versions found for job '{job_id}'")
    return {"job_id": job_id, "versions": versions}


@app.get("/api/jobs/{job_id}/extractions")
def api_get_job_extractions(job_id: str, db: Session = Depends(get_db)):
    return {"job_id": job_id, "extractions": get_job_extractions(db, job_id)}


@app.get("/api/skills/top")
def api_top_skills(
    dataset_tier: str = Query(default="empirical_baseline"),
    career_category: Optional[str] = Query(default=None),
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
):
    return {
        "dataset_tier": dataset_tier,
        "items": get_top_skills(
            db, dataset_tier=dataset_tier, career_category=career_category, limit=limit
        ),
    }


@app.get("/api/macro")
def api_macro_indicators(
    indicator_name: Optional[str] = Query(default=None),
    year_from: Optional[int] = Query(default=None),
    year_to: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
):
    return {
        "items": list_macro_indicators(
            db, indicator_name=indicator_name, year_from=year_from, year_to=year_to
        )
    }


@app.get("/api/pipeline/runs")
def api_pipeline_runs(
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
):
    return {"items": list_pipeline_runs(db, limit=limit)}


@app.get("/api/pipeline/quarantine")
def api_pipeline_quarantine(
    status: Optional[str] = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    return {"items": list_quarantined_records(db, status=status, limit=limit)}


@app.get("/api/intelligence/cooccurrence")
def api_intelligence_cooccurrence(
    dataset_tier: str = Query(default="empirical_baseline"),
    career_category: Optional[str] = Query(default=None),
    min_pair_count: int = Query(default=2, ge=1),
    limit: int = Query(default=25, ge=1, le=100),
    db: Session = Depends(get_db),
):
    return get_skill_cooccurrence(
        db,
        dataset_tier=dataset_tier,
        career_category=career_category,
        min_pair_count=min_pair_count,
        limit=limit,
    )


@app.get("/api/intelligence/trends")
def api_intelligence_trends(
    dataset_tier: str = Query(default="empirical_baseline"),
    granularity: str = Query(default="month", pattern="^(month|day)$"),
    db: Session = Depends(get_db),
):
    return get_time_demand_trends(db, dataset_tier=dataset_tier, granularity=granularity)


@app.get("/api/intelligence/emerging")
def api_intelligence_emerging(
    baseline_tier: str = Query(default="empirical_baseline"),
    comparison_tier: str = Query(default="live_feed"),
    min_mentions: int = Query(default=2, ge=1),
    limit: int = Query(default=15, ge=1, le=100),
    db: Session = Depends(get_db),
):
    return get_emerging_technologies(
        db,
        baseline_tier=baseline_tier,
        comparison_tier=comparison_tier,
        min_mentions=min_mentions,
        limit=limit,
    )


@app.get("/api/intelligence/roles")
def api_intelligence_roles(
    dataset_tier: str = Query(default="empirical_baseline"),
    db: Session = Depends(get_db),
):
    return get_role_and_experience_trends(db, dataset_tier=dataset_tier)


class AgentQueryRequest(BaseModel):
    query: str = Field(..., min_length=3, max_length=1000)
    dataset_tier: str = Field(default="all")
    save_report: bool = Field(default=False)


@app.post("/api/agent/query")
def api_agent_query(payload: AgentQueryRequest, db: Session = Depends(get_db)):
    t0 = time.perf_counter()
    res = run_research_query(
        db,
        query=payload.query,
        dataset_tier=payload.dataset_tier,
        save_report=payload.save_report,
    )
    latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    log_agent_query(
        db,
        query_text=payload.query,
        dataset_tier=payload.dataset_tier,
        mode=res.get("mode", "deterministic"),
        tools_called=res.get("tools_called", []),
        latency_ms=latency_ms,
    )
    res["latency_ms"] = latency_ms
    return res


@app.get("/api/monitoring/metrics")
def api_monitoring_metrics(db: Session = Depends(get_db)):
    return get_system_monitoring_metrics(db)


@app.get("/api/monitoring/benchmark")
def api_monitoring_benchmark():
    return evaluate_against_empirical_baseline()


if os.path.isdir(DASHBOARD_DIR):
    app.mount("/", StaticFiles(directory=DASHBOARD_DIR, html=True), name="dashboard")
