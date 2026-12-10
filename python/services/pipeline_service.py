"""Pipeline run and quarantine audit services."""

from typing import Any, Dict, List, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from python.db.models import PipelineRun, QuarantinedRecordModel


def list_pipeline_runs(session: Session, limit: int = 20) -> List[Dict[str, Any]]:
    rows = (
        session.execute(select(PipelineRun).order_by(PipelineRun.created_at.desc()).limit(limit))
        .scalars()
        .all()
    )
    return [
        {
            "run_id": r.run_id,
            "source_name": r.source_name,
            "dataset_tier": r.dataset_tier,
            "status": r.status,
            "records_read": r.records_read,
            "records_accepted": r.records_accepted,
            "records_quarantined": r.records_quarantined,
            "records_deduplicated": r.records_deduplicated,
            "duration_seconds": r.duration_seconds,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in rows
    ]


def list_quarantined_records(
    session: Session, status: Optional[str] = None, limit: int = 50
) -> List[Dict[str, Any]]:
    stmt = select(QuarantinedRecordModel)
    if status:
        stmt = stmt.where(QuarantinedRecordModel.status == status)
    rows = (
        session.execute(stmt.order_by(QuarantinedRecordModel.created_at.desc()).limit(limit))
        .scalars()
        .all()
    )
    return [
        {
            "quarantine_id": q.quarantine_id,
            "run_id": q.run_id,
            "source_name": q.source_name,
            "record_index": q.record_index,
            "status": q.status,
            "retry_count": q.retry_count,
            "errors_json": q.errors_json,
            "created_at": q.created_at.isoformat() if q.created_at else None,
        }
        for q in rows
    ]
