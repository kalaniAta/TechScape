"""
TechScape Phase 7: Model & Performance Monitoring Service
=======================================================
Aggregates database corpus counts, AIExtraction confidence/review telemetry,
PipelineRun health, and AgentQueryLog latency metrics.
"""

import json
import uuid
from typing import Any, Dict, List

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from python.db.models import (
    AgentQueryLog,
    AIExtraction,
    Job,
    PipelineRun,
    QuarantinedRecordModel,
)


def log_agent_query(
    session: Session,
    query_text: str,
    dataset_tier: str,
    mode: str,
    tools_called: List[str],
    latency_ms: float,
) -> AgentQueryLog:
    """Persists an AgentQueryLog telemetry record."""
    row = AgentQueryLog(
        query_id=f"aq_{uuid.uuid4().hex[:12]}",
        query_text=query_text,
        dataset_tier=dataset_tier,
        mode=mode,
        tools_called_json=json.dumps(tools_called),
        latency_ms=round(latency_ms, 2),
    )
    session.add(row)
    session.flush()
    return row


def get_system_monitoring_metrics(session: Session) -> Dict[str, Any]:
    """Returns comprehensive corpus, AI extraction, pipeline, and agent telemetry."""
    tier_rows = session.execute(
        select(Job.dataset_tier, func.count(Job.job_id)).group_by(Job.dataset_tier)
    ).all()
    jobs_by_tier = {tier: int(cnt) for tier, cnt in tier_rows}

    total_extractions = int(
        session.execute(select(func.count(AIExtraction.extraction_id))).scalar_one()
    )
    avg_conf = session.execute(select(func.avg(AIExtraction.confidence_score))).scalar_one()
    method_rows = session.execute(
        select(AIExtraction.extraction_method, func.count(AIExtraction.extraction_id)).group_by(
            AIExtraction.extraction_method
        )
    ).all()
    review_rows = session.execute(
        select(AIExtraction.review_status, func.count(AIExtraction.extraction_id)).group_by(
            AIExtraction.review_status
        )
    ).all()

    total_runs = int(session.execute(select(func.count(PipelineRun.run_id))).scalar_one())
    total_accepted = int(
        session.execute(select(func.coalesce(func.sum(PipelineRun.records_accepted), 0))).scalar_one()
    )
    total_quarantined = int(
        session.execute(select(func.count(QuarantinedRecordModel.quarantine_id))).scalar_one()
    )

    total_agent_queries = int(
        session.execute(select(func.count(AgentQueryLog.query_id))).scalar_one()
    )
    avg_agent_latency = session.execute(select(func.avg(AgentQueryLog.latency_ms))).scalar_one()
    agent_mode_rows = session.execute(
        select(AgentQueryLog.mode, func.count(AgentQueryLog.query_id)).group_by(AgentQueryLog.mode)
    ).all()

    return {
        "corpus": {
            "total_jobs": sum(jobs_by_tier.values()),
            "jobs_by_tier": jobs_by_tier,
        },
        "ai_extractions": {
            "total": total_extractions,
            "avg_confidence": round(float(avg_conf), 4) if avg_conf is not None else None,
            "by_method": {m: int(c) for m, c in method_rows},
            "by_review_status": {s: int(c) for s, c in review_rows},
        },
        "pipeline_health": {
            "total_runs": total_runs,
            "total_records_accepted": total_accepted,
            "total_quarantined_records": total_quarantined,
        },
        "agent_telemetry": {
            "total_queries": total_agent_queries,
            "avg_latency_ms": round(float(avg_agent_latency), 2) if avg_agent_latency is not None else None,
            "by_mode": {m: int(c) for m, c in agent_mode_rows},
        },
    }
