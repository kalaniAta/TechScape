"""
TechScape Relational Repository & Versioning Layer
==================================================
Centralizes idempotent job upserts, historical versioning, raw content
preservation, empirical baseline protection, and DLQ persistence.
"""

import hashlib
import json
import zlib
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from python.db.models import (
    Job,
    JobRawContent,
    JobSkill,
    JobVersion,
    QuarantinedRecordModel,
    Skill,
)
from python.ingestion.deduplication import compute_stable_job_fingerprint
from python.ingestion.quarantine import QuarantinedRecord

VALID_DATASET_TIERS = {
    "empirical_baseline",
    "live_feed",
    "synthetic",
    "inferred_reference",
}


def compute_content_hash(job_data: Dict[str, Any], skills: List[Dict[str, Any]]) -> str:
    """Computes a deterministic SHA-256 hash of mutable job content and skills."""
    skill_names = sorted(
        str(s.get("skill_name") or s.get("skill_raw") or "").strip().lower()
        for s in skills
    )
    payload = {
        "job_title": str(job_data.get("job_title") or "").strip(),
        "career_category": str(job_data.get("career_category") or "").strip(),
        "seniority_level": str(job_data.get("seniority_level") or "").strip(),
        "experience_min": job_data.get("experience_min"),
        "experience_max": job_data.get("experience_max"),
        "salary_min": job_data.get("salary_min"),
        "salary_max": job_data.get("salary_max"),
        "currency": job_data.get("currency"),
        "work_mode": str(job_data.get("work_mode") or "").strip(),
        "skills": skill_names,
    }
    raw = json.dumps(payload, sort_keys=True, default=str)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _get_or_create_skill(session: Session, skill_name: str, skill_category: str) -> Skill:
    skill = session.execute(
        select(Skill).where(Skill.skill_name == skill_name)
    ).scalar_one_or_none()
    if skill is None:
        skill = Skill(skill_name=skill_name, skill_category=skill_category or "Other")
        session.add(skill)
        session.flush()
    return skill


def _sync_job_skills(session: Session, job_id: str, skills: List[Dict[str, Any]]) -> None:
    session.execute(
        delete(JobSkill).where(JobSkill.job_id == job_id).execution_options(synchronize_session="fetch")
    )
    session.flush()

    seen_keys = set()
    for s in skills:
        s_name = str(s.get("skill_name") or "").strip()
        if not s_name:
            continue
        skill_obj = _get_or_create_skill(
            session, s_name, str(s.get("skill_category") or "Other")
        )
        s_raw = str(s.get("skill_raw") or s_name).strip()
        key = (skill_obj.skill_id, s_raw)
        if key in seen_keys:
            continue
        seen_keys.add(key)
        session.add(
            JobSkill(
                job_id=job_id,
                skill_id=skill_obj.skill_id,
                skill_raw=s_raw,
                is_required=bool(s.get("is_required", True)),
            )
        )
    session.flush()


def upsert_job_with_versioning(
    session: Session,
    job_data: Dict[str, Any],
    skills: List[Dict[str, Any]],
    dataset_tier: str,
    run_id: Optional[str] = None,
    description_text: Optional[str] = None,
    raw_html: Optional[str] = None,
    raw_payload: Optional[Dict[str, Any]] = None,
) -> Tuple[str, Job]:
    """
    Idempotently inserts or versions a Job record.
    Returns (outcome, job) where outcome is 'inserted', 'updated', or 'deduplicated'.
    """
    if dataset_tier not in VALID_DATASET_TIERS:
        raise ValueError(f"Invalid dataset_tier: {dataset_tier}")

    now = datetime.now(timezone.utc)
    fingerprint = compute_stable_job_fingerprint(job_data)
    c_hash = compute_content_hash(job_data, skills)
    source = str(job_data.get("source") or "").strip()
    source_job_id = job_data.get("source_job_id")
    if source_job_id is not None:
        source_job_id = str(source_job_id).strip() or None

    existing: Optional[Job] = None
    if source and source_job_id:
        existing = session.execute(
            select(Job).where(Job.source == source, Job.source_job_id == source_job_id)
        ).scalar_one_or_none()
    if existing is None:
        existing = session.execute(
            select(Job).where(Job.job_id == job_data["job_id"])
        ).scalar_one_or_none()
    if existing is None:
        existing = session.execute(
            select(Job).where(
                Job.canonical_fingerprint == fingerprint,
                Job.dataset_tier == dataset_tier,
            )
        ).scalar_one_or_none()

    if existing is not None:
        if existing.dataset_tier == "empirical_baseline" and dataset_tier != "empirical_baseline":
            raise ValueError(
                f"Empirical baseline protection: cannot overwrite {existing.job_id} from tier '{dataset_tier}'."
            )

        existing.last_seen_at = now
        if run_id:
            existing.last_run_id = run_id

        if existing.content_hash == c_hash:
            return "deduplicated", existing

        changed_fields: Dict[str, Any] = {}
        tracked = [
            "job_title", "career_category", "seniority_level",
            "experience_min", "experience_max", "salary_min", "salary_max", "currency", "work_mode",
        ]
        for field in tracked:
            old_val = getattr(existing, field)
            new_val = job_data.get(field)
            if old_val != new_val:
                changed_fields[field] = {"old": old_val, "new": new_val}
                setattr(existing, field, new_val)

        prev_ver = session.execute(
            select(JobVersion)
            .where(JobVersion.job_id == existing.job_id)
            .order_by(JobVersion.version_number.desc())
        ).scalars().first()

        new_version_num = existing.current_version + 1
        existing.current_version = new_version_num
        existing.content_hash = c_hash

        session.add(
            JobVersion(
                job_id=existing.job_id,
                version_number=new_version_num,
                previous_version_id=prev_ver.version_id if prev_ver else None,
                content_hash=c_hash,
                changed_fields_json=json.dumps(changed_fields, default=str),
                job_title=existing.job_title,
                career_category=existing.career_category,
                seniority_level=existing.seniority_level,
                experience_min=existing.experience_min,
                experience_max=existing.experience_max,
                salary_min=existing.salary_min,
                salary_max=existing.salary_max,
                currency=existing.currency,
                skills_snapshot_json=json.dumps(skills, default=str),
                run_id=run_id,
                captured_at=now,
            )
        )
        if description_text or raw_html or raw_payload:
            session.add(
                JobRawContent(
                    job_id=existing.job_id,
                    version_number=new_version_num,
                    source_url=existing.source_url,
                    description_text=description_text,
                    raw_html_gz=zlib.compress(raw_html.encode("utf-8")) if raw_html else None,
                    raw_payload_json=json.dumps(raw_payload, default=str) if raw_payload else None,
                    captured_at=now,
                )
            )
        _sync_job_skills(session, existing.job_id, skills)
        return "updated", existing

    job = Job(
        job_id=job_data["job_id"],
        source=source,
        source_url=job_data["source_url"],
        collection_date=job_data.get("collection_date") or now.strftime("%Y-%m-%d"),
        source_job_id=source_job_id,
        date_posted=job_data["date_posted"],
        original_title=job_data.get("original_title") or job_data["job_title"],
        job_title=job_data["job_title"],
        career_category=job_data.get("career_category") or "Software Engineering",
        seniority_level=job_data.get("seniority_level") or "Mid",
        company=job_data["company"],
        location=job_data.get("location") or "Sri Lanka",
        work_mode=job_data.get("work_mode") or "Hybrid",
        employment_type=job_data.get("employment_type") or "Full-Time",
        original_experience=job_data.get("original_experience"),
        experience_min=job_data.get("experience_min"),
        experience_max=job_data.get("experience_max"),
        original_salary=job_data.get("original_salary"),
        salary_min=job_data.get("salary_min"),
        salary_max=job_data.get("salary_max"),
        currency=job_data.get("currency"),
        is_synthetic=(dataset_tier == "synthetic"),
        dataset_tier=dataset_tier,
        canonical_fingerprint=fingerprint,
        content_hash=c_hash,
        current_version=1,
        listing_status="active",
        first_seen_at=now,
        last_seen_at=now,
        last_run_id=run_id,
    )
    session.add(job)
    session.flush()

    session.add(
        JobVersion(
            job_id=job.job_id,
            version_number=1,
            previous_version_id=None,
            content_hash=c_hash,
            changed_fields_json=json.dumps({}),
            job_title=job.job_title,
            career_category=job.career_category,
            seniority_level=job.seniority_level,
            experience_min=job.experience_min,
            experience_max=job.experience_max,
            salary_min=job.salary_min,
            salary_max=job.salary_max,
            currency=job.currency,
            skills_snapshot_json=json.dumps(skills, default=str),
            run_id=run_id,
            captured_at=now,
        )
    )
    if description_text or raw_html or raw_payload:
        session.add(
            JobRawContent(
                job_id=job.job_id,
                version_number=1,
                source_url=job.source_url,
                description_text=description_text,
                raw_html_gz=zlib.compress(raw_html.encode("utf-8")) if raw_html else None,
                raw_payload_json=json.dumps(raw_payload, default=str) if raw_payload else None,
                captured_at=now,
            )
        )
    _sync_job_skills(session, job.job_id, skills)
    return "inserted", job


def persist_quarantined_records(
    session: Session, run_id: str, records: List[QuarantinedRecord]
) -> int:
    """
    Persists DLQ QuarantinedRecord objects into quarantined_records table.
    Deduplicates identical pending_review payloads by incrementing retry_count
    instead of storing duplicate rows.
    """
    count = 0
    now = datetime.now(timezone.utc)
    for rec in records:
        raw_json = json.dumps(rec.raw_payload, default=str)
        err_json = json.dumps(rec.errors, default=str)
        existing = session.execute(
            select(QuarantinedRecordModel).where(
                QuarantinedRecordModel.status == "pending_review",
                QuarantinedRecordModel.raw_payload_json == raw_json,
            )
        ).scalar_one_or_none()
        if existing is not None:
            existing.run_id = run_id
            existing.errors_json = err_json
            existing.retry_count += 1
            existing.updated_at = now
            continue

        session.add(
            QuarantinedRecordModel(
                quarantine_id=rec.quarantine_id,
                run_id=run_id,
                source_name=rec.source_name,
                record_index=rec.record_index,
                raw_payload_json=raw_json,
                errors_json=err_json,
                status="pending_review",
                retry_count=0,
            )
        )
        count += 1
    return count
