"""Job query and version history services."""

from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from python.db.models import AIExtraction, Job, JobSkill, JobVersion, Skill


def _tier_filter(dataset_tier: str):
    if dataset_tier in ("all", "combined"):
        return Job.dataset_tier.in_(["empirical_baseline", "live_feed"])
    return Job.dataset_tier == dataset_tier


def list_jobs(
    session: Session,
    dataset_tier: str = "empirical_baseline",
    career_category: Optional[str] = None,
    seniority_level: Optional[str] = None,
    work_mode: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 100,
    offset: int = 0,
) -> Tuple[int, List[Dict[str, Any]]]:
    """Returns (total_count, list_of_job_dicts) filtered by dataset_tier and facets."""
    stmt = select(Job).where(_tier_filter(dataset_tier))
    if career_category:
        stmt = stmt.where(Job.career_category == career_category)
    if seniority_level:
        stmt = stmt.where(Job.seniority_level == seniority_level)
    if work_mode:
        stmt = stmt.where(Job.work_mode == work_mode)
    if search:
        pat = f"%{search.strip()}%"
        stmt = stmt.where(or_(Job.job_title.ilike(pat), Job.company.ilike(pat)))

    total = session.execute(select(func.count()).select_from(stmt.subquery())).scalar_one()
    rows = (
        session.execute(stmt.order_by(Job.date_posted.desc(), Job.job_id).limit(limit).offset(offset))
        .scalars()
        .all()
    )

    items = [
        {
            "job_id": j.job_id,
            "source": j.source,
            "source_url": j.source_url,
            "date_posted": j.date_posted,
            "job_title": j.job_title,
            "career_category": j.career_category,
            "seniority_level": j.seniority_level,
            "company": j.company,
            "location": j.location,
            "work_mode": j.work_mode,
            "employment_type": j.employment_type,
            "experience_min": j.experience_min,
            "experience_max": j.experience_max,
            "salary_min": j.salary_min,
            "salary_max": j.salary_max,
            "currency": j.currency,
            "dataset_tier": j.dataset_tier,
            "current_version": j.current_version,
            "listing_status": j.listing_status,
        }
        for j in rows
    ]
    return int(total), items


def get_job_detail(session: Session, job_id: str) -> Optional[Dict[str, Any]]:
    """Returns full job detail with associated skills, or None if not found."""
    job = session.get(Job, job_id)
    if job is None:
        return None

    skill_rows = session.execute(
        select(Skill.skill_name, Skill.skill_category, JobSkill.skill_raw, JobSkill.is_required)
        .join(JobSkill, JobSkill.skill_id == Skill.skill_id)
        .where(JobSkill.job_id == job_id)
        .order_by(Skill.skill_name)
    ).all()

    return {
        "job_id": job.job_id,
        "source": job.source,
        "source_url": job.source_url,
        "date_posted": job.date_posted,
        "job_title": job.job_title,
        "career_category": job.career_category,
        "seniority_level": job.seniority_level,
        "company": job.company,
        "location": job.location,
        "work_mode": job.work_mode,
        "employment_type": job.employment_type,
        "experience_min": job.experience_min,
        "experience_max": job.experience_max,
        "salary_min": job.salary_min,
        "salary_max": job.salary_max,
        "currency": job.currency,
        "dataset_tier": job.dataset_tier,
        "current_version": job.current_version,
        "listing_status": job.listing_status,
        "skills": [
            {
                "skill_name": r.skill_name,
                "skill_category": r.skill_category,
                "skill_raw": r.skill_raw,
                "is_required": r.is_required,
            }
            for r in skill_rows
        ],
    }


def get_job_versions(session: Session, job_id: str) -> List[Dict[str, Any]]:
    """Returns chronological version history for a job_id."""
    rows = (
        session.execute(
            select(JobVersion)
            .where(JobVersion.job_id == job_id)
            .order_by(JobVersion.version_number.asc())
        )
        .scalars()
        .all()
    )
    return [
        {
            "version_id": v.version_id,
            "job_id": v.job_id,
            "version_number": v.version_number,
            "content_hash": v.content_hash,
            "changed_fields_json": v.changed_fields_json,
            "job_title": v.job_title,
            "career_category": v.career_category,
            "seniority_level": v.seniority_level,
            "salary_min": v.salary_min,
            "salary_max": v.salary_max,
            "currency": v.currency,
            "captured_at": v.captured_at.isoformat() if v.captured_at else None,
        }
        for v in rows
    ]


def get_job_extractions(session: Session, job_id: str) -> List[Dict[str, Any]]:
    """Returns AI/deterministic extraction audit records for a job_id."""
    rows = (
        session.execute(
            select(AIExtraction)
            .where(AIExtraction.job_id == job_id)
            .order_by(AIExtraction.created_at.desc())
        )
        .scalars()
        .all()
    )
    return [
        {
            "extraction_id": e.extraction_id,
            "job_id": e.job_id,
            "version_number": e.version_number,
            "extraction_method": e.extraction_method,
            "model_version": e.model_version,
            "confidence_score": e.confidence_score,
            "raw_evidence_span": e.raw_evidence_span,
            "review_status": e.review_status,
            "extracted_payload_json": e.extracted_payload_json,
            "created_at": e.created_at.isoformat() if e.created_at else None,
        }
        for e in rows
    ]
