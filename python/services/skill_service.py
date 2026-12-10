"""Skill demand aggregation services."""

from typing import Any, Dict, List, Optional

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from python.db.models import Job, JobSkill, Skill


def get_top_skills(
    session: Session,
    dataset_tier: str = "empirical_baseline",
    career_category: Optional[str] = None,
    limit: int = 20,
) -> List[Dict[str, Any]]:
    """Returns top demanded skills ranked by job posting count."""
    tier_cond = (
        Job.dataset_tier.in_(["empirical_baseline", "live_feed"])
        if dataset_tier in ("all", "combined")
        else Job.dataset_tier == dataset_tier
    )
    stmt = (
        select(
            Skill.skill_name,
            Skill.skill_category,
            func.count(JobSkill.job_id).label("job_count"),
        )
        .join(JobSkill, JobSkill.skill_id == Skill.skill_id)
        .join(Job, Job.job_id == JobSkill.job_id)
        .where(tier_cond)
    )
    if career_category:
        stmt = stmt.where(Job.career_category == career_category)

    stmt = (
        stmt.group_by(Skill.skill_id, Skill.skill_name, Skill.skill_category)
        .order_by(func.count(JobSkill.job_id).desc(), Skill.skill_name.asc())
        .limit(limit)
    )
    rows = session.execute(stmt).all()
    return [
        {
            "skill_name": r.skill_name,
            "skill_category": r.skill_category,
            "job_count": int(r.job_count),
        }
        for r in rows
    ]
