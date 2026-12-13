"""
TechScape: Unified Ingestion Pipeline
======================================
Coordinates Pydantic validation, deterministic normalization, revalidation,
deduplication/versioning, SQLite persistence, DLQ quarantine, and manifests.
"""

import time
import uuid
from dataclasses import dataclass
from typing import Any, Callable, Dict, List, Optional, Tuple

from pydantic import ValidationError
from sqlalchemy.engine import Engine

from python.ai.llm_extractor import (
    BaseLLMClient,
    get_default_llm_client,
    persist_extraction_audit,
    repair_failed_record,
)
from python.db.models import PipelineRun
from python.db.repository import (
    persist_quarantined_records,
    upsert_job_with_versioning,
)
from python.db.session import get_engine, get_session, init_db
from python.ingestion.manifest import ManifestEngine
from python.ingestion.quarantine import QuarantineEngine, StructuredValidationError
from python.ingestion.schemas import RawJobIngestionSchema


@dataclass
class PipelineResult:
    run_id: str
    records_read: int
    records_inserted: int
    records_updated: int
    records_deduplicated: int
    records_quarantined: int
    manifest_file: Optional[str]
    quarantine_file: Optional[str]
    status: str


class UnifiedIngestionPipeline:
    """End-to-end ingestion orchestrator backed by SQLite + DLQ + Manifests."""

    def __init__(
        self,
        source_name: str,
        dataset_tier: str = "live_feed",
        engine: Optional[Engine] = None,
        normalizer: Optional[Callable[[Dict[str, Any]], Tuple[Dict[str, Any], List[Dict[str, Any]]]]] = None,
        repair_client: Optional[BaseLLMClient] = None,
        enable_ai_repair: bool = False,
    ):
        if dataset_tier == "empirical_baseline":
            raise ValueError(
                "UnifiedIngestionPipeline cannot write to 'empirical_baseline'. Use python/db/seed.py."
            )
        self.source_name = source_name
        self.dataset_tier = dataset_tier
        self.engine = engine or get_engine()
        init_db(self.engine)
        self.normalizer = normalizer
        self.enable_ai_repair = enable_ai_repair
        self.repair_client = repair_client or (get_default_llm_client() if enable_ai_repair else None)

    def run(self, raw_records: List[Dict[str, Any]]) -> PipelineResult:
        start_time = time.time()
        run_id = f"run_{uuid.uuid4().hex[:12]}"
        quarantine = QuarantineEngine(run_id=run_id, source_name=self.source_name)
        manifest_engine = ManifestEngine()

        inserted = 0
        updated = 0
        deduplicated = 0

        with get_session(self.engine) as session:
            session.add(
                PipelineRun(
                    run_id=run_id,
                    source_name=self.source_name,
                    dataset_tier=self.dataset_tier,
                    status="RUNNING",
                    records_read=len(raw_records),
                )
            )
            session.flush()

            for idx, raw in enumerate(raw_records):
                try:
                    # 1. Normalize if a normalizer is provided, else use raw directly
                    if self.normalizer is not None:
                        norm_job, norm_skills = self.normalizer(raw)
                    else:
                        norm_job = dict(raw)
                        norm_skills = raw.get("skills", [])

                    # 2. Strict Pydantic validation
                    validated = RawJobIngestionSchema.model_validate(norm_job)
                    job_dict = validated.model_dump()

                    # 3. Upsert with versioning & raw content preservation (isolated savepoint per record)
                    with session.begin_nested():
                        outcome, _ = upsert_job_with_versioning(
                            session=session,
                            job_data=job_dict,
                            skills=norm_skills,
                            dataset_tier=self.dataset_tier,
                            run_id=run_id,
                            description_text=raw.get("description_text") or raw.get("description"),
                            raw_html=raw.get("raw_html"),
                            raw_payload=raw,
                        )
                    if outcome == "inserted":
                        inserted += 1
                    elif outcome == "updated":
                        updated += 1
                    else:
                        deduplicated += 1

                except ValidationError as exc:
                    errs = [
                        StructuredValidationError(
                            field=".".join(str(loc) for loc in e.get("loc", [])),
                            error_type=str(e.get("type", "validation_error")),
                            message=str(e.get("msg", "")),
                        )
                        for e in exc.errors()
                    ]
                    if self.enable_ai_repair and self.repair_client is not None:
                        repair_input = dict(raw)
                        if self.normalizer is not None:
                            try:
                                repair_input, norm_skills = self.normalizer(raw)
                                repair_input.setdefault(
                                    "description_text",
                                    raw.get("description_text") or raw.get("description") or raw.get("raw_text") or "",
                                )
                            except Exception:
                                norm_skills = raw.get("skills", [])
                        else:
                            norm_skills = raw.get("skills", [])

                        repaired_res = repair_failed_record(repair_input, errs, self.repair_client)
                        if repaired_res is not None:
                            repaired_dict, ai_payload = repaired_res
                            try:
                                validated = RawJobIngestionSchema.model_validate(repaired_dict)
                                job_dict = validated.model_dump()
                                with session.begin_nested():
                                    outcome, job_obj = upsert_job_with_versioning(
                                        session=session,
                                        job_data=job_dict,
                                        skills=norm_skills,
                                        dataset_tier=self.dataset_tier,
                                        run_id=run_id,
                                        description_text=raw.get("description_text") or raw.get("description"),
                                        raw_html=raw.get("raw_html"),
                                        raw_payload=raw,
                                    )
                                    persist_extraction_audit(
                                        session=session,
                                        job_id=job_obj.job_id,
                                        payload=ai_payload,
                                        extraction_method="llm_repair",
                                        model_version=self.repair_client.model_version,
                                        version_number=job_obj.current_version,
                                    )
                                if outcome == "inserted":
                                    inserted += 1
                                elif outcome == "updated":
                                    updated += 1
                                else:
                                    deduplicated += 1
                                continue
                            except Exception:
                                pass

                    quarantine.record_failure(raw, idx, errs)
                except Exception as exc:
                    quarantine.record_failure(
                        raw,
                        idx,
                        [StructuredValidationError(field="__root__", error_type="pipeline_error", message=str(exc))],
                    )

            q_file = quarantine.flush_to_disk()
            persist_quarantined_records(session, run_id, quarantine.records)

            duration = round(time.time() - start_time, 3)
            manifest_engine.create_and_save_manifest(
                run_id=run_id,
                source_name=self.source_name,
                input_file="in_memory_batch",
                records_read=len(raw_records),
                records_accepted=inserted + updated,
                records_quarantined=len(quarantine.records),
                records_deduplicated=deduplicated,
                duration_seconds=duration,
                quarantine_file=q_file,
                output_file=str(self.engine.url),
            )
            m_file = f"{manifest_engine.manifest_dir}/{run_id}_manifest.json"

            run_row = session.get(PipelineRun, run_id)
            if run_row is not None:
                run_row.status = "SUCCESS"
                run_row.records_accepted = inserted + updated
                run_row.records_quarantined = len(quarantine.records)
                run_row.records_deduplicated = deduplicated
                run_row.quarantine_file = q_file
                run_row.manifest_file = m_file
                run_row.duration_seconds = duration

        return PipelineResult(
            run_id=run_id,
            records_read=len(raw_records),
            records_inserted=inserted,
            records_updated=updated,
            records_deduplicated=deduplicated,
            records_quarantined=len(quarantine.records),
            manifest_file=m_file,
            quarantine_file=q_file,
            status="SUCCESS",
        )
