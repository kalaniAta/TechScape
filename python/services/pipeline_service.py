"""Pipeline run, live refresh, and quarantine audit/replay services."""

import json
import threading
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from python.db.models import Job, PipelineRun, QuarantinedRecordModel
from python.ingestion.pipeline import UnifiedIngestionPipeline
from python.live_updater import run_live_update

_refresh_lock = threading.Lock()


def refresh_live_feed(
    session: Session,
    cooldown_seconds: int = 3600,
    force: bool = False,
    use_fixtures: bool = False,
    limit_per_source: int = 40,
) -> Dict[str, Any]:
    """
    Triggers a live feed scrape if the cooldown period has elapsed and no refresh
    is currently running.
    """
    if not _refresh_lock.acquire(blocking=False):
        return {
            "status": "in_progress",
            "reason": "refresh_already_running",
        }

    try:
        if not force and cooldown_seconds > 0:
            latest_run = session.execute(
                select(PipelineRun)
                .where(
                    PipelineRun.dataset_tier == "live_feed",
                    PipelineRun.status == "SUCCESS",
                )
                .order_by(PipelineRun.created_at.desc())
                .limit(1)
            ).scalar_one_or_none()

            if latest_run is not None and latest_run.created_at is not None:
                last_dt = latest_run.created_at
                if last_dt.tzinfo is None:
                    last_dt = last_dt.replace(tzinfo=timezone.utc)
                elapsed = (datetime.now(timezone.utc) - last_dt).total_seconds()
                if elapsed < cooldown_seconds:
                    return {
                        "status": "skipped",
                        "reason": "cooldown_active",
                        "last_run_at": last_dt.isoformat(),
                        "cooldown_remaining_seconds": int(cooldown_seconds - elapsed),
                    }

        engine = session.get_bind()
        session.commit()

        metadata = run_live_update(
            limit_per_source=limit_per_source,
            use_fixtures=use_fixtures,
            export_dashboard=False,
            engine=engine,
            use_llm=False,
        )
        return {
            "status": "refreshed",
            "retrieved_at": metadata.get("retrieved_at"),
            "total_retrieved": metadata.get("total_retrieved", 0),
            "db_inserted": metadata.get("db_inserted", 0),
            "db_updated": metadata.get("db_updated", 0),
            "db_deduplicated": metadata.get("db_deduplicated", 0),
            "db_quarantined": metadata.get("db_quarantined", 0),
        }
    finally:
        _refresh_lock.release()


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
            "raw_payload_json": q.raw_payload_json,
            "created_at": q.created_at.isoformat() if q.created_at else None,
        }
        for q in rows
    ]


def replay_quarantined_records(
    session: Session,
    run_id: Optional[str] = None,
    use_ai_repair: bool = True,
) -> Dict[str, Any]:
    """
    Replays pending_review quarantined records through UnifiedIngestionPipeline
    (with optional AI repair) and marks successfully ingested records as resolved.
    """
    stmt = select(QuarantinedRecordModel).where(QuarantinedRecordModel.status == "pending_review")
    if run_id:
        stmt = stmt.where(QuarantinedRecordModel.run_id == run_id)
    pending_rows = session.execute(stmt.order_by(QuarantinedRecordModel.created_at.desc())).scalars().all()

    if not pending_rows:
        return {
            "status": "no_pending",
            "checked": 0,
            "resolved": 0,
            "still_quarantined": 0,
        }

    records_to_replay: List[Dict[str, Any]] = []
    seen_job_ids = set()
    row_by_job_id: Dict[str, List[QuarantinedRecordModel]] = {}
    for q in pending_rows:
        try:
            payload = json.loads(q.raw_payload_json)
        except Exception:
            q.retry_count += 1
            continue
        if isinstance(payload, dict):
            jid = str(payload.get("job_id", ""))
            if jid:
                row_by_job_id.setdefault(jid, []).append(q)
                if jid in seen_job_ids:
                    continue
                seen_job_ids.add(jid)
            records_to_replay.append(payload)

    engine = session.get_bind()
    session.commit()

    pipeline = UnifiedIngestionPipeline(
        source_name="quarantine_replay",
        dataset_tier="live_feed",
        engine=engine,
        enable_ai_repair=use_ai_repair,
    )
    res = pipeline.run(records_to_replay)

    resolved_count = 0
    still_quarantined = 0
    now_utc = datetime.now(timezone.utc)
    for jid, q_rows in row_by_job_id.items():
        job_exists = session.get(Job, jid) is not None
        for q in q_rows:
            q_obj = session.get(QuarantinedRecordModel, q.quarantine_id)
            if q_obj is None:
                continue
            q_obj.retry_count += 1
            q_obj.updated_at = now_utc
            if job_exists:
                q_obj.status = "resolved"
                q_obj.run_id = res.run_id
                q_obj.corrected_payload_json = q_obj.raw_payload_json
                resolved_count += 1
            else:
                still_quarantined += 1
    session.commit()

    return {
        "status": "completed",
        "replay_run_id": res.run_id,
        "checked": len(records_to_replay),
        "resolved": resolved_count,
        "still_quarantined": still_quarantined,
        "db_inserted": res.records_inserted,
        "db_updated": res.records_updated,
        "db_deduplicated": res.records_deduplicated,
    }
