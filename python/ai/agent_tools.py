"""
TechScape Phase 6: Controlled Analytical Tools for LangGraph Agent
==================================================================
Strictly read-only, schema-validated tool wrappers over python/services/.
Never executes arbitrary raw SQL or mutates empirical_baseline records.
"""

from typing import Any, Callable, Dict, Optional

from sqlalchemy.orm import Session

from python.services.intelligence_service import (
    get_emerging_technologies,
    get_role_and_experience_trends,
    get_skill_cooccurrence,
    get_time_demand_trends,
)
from python.services.job_service import list_jobs
from python.services.macro_service import list_macro_indicators
from python.services.skill_service import get_top_skills


def query_jobs_summary(
    session: Session,
    dataset_tier: str = "empirical_baseline",
    career_category: Optional[str] = None,
    seniority_level: Optional[str] = None,
    work_mode: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 20,
) -> Dict[str, Any]:
    total, items = list_jobs(
        session,
        dataset_tier=dataset_tier,
        career_category=career_category,
        seniority_level=seniority_level,
        work_mode=work_mode,
        search=search,
        limit=limit,
        offset=0,
    )
    return {
        "tool": "query_jobs_summary",
        "dataset_tier": dataset_tier,
        "total_matching_jobs": total,
        "sample_items": items[:10],
    }


def query_top_skills(
    session: Session,
    dataset_tier: str = "empirical_baseline",
    career_category: Optional[str] = None,
    limit: int = 15,
) -> Dict[str, Any]:
    items = get_top_skills(
        session, dataset_tier=dataset_tier, career_category=career_category, limit=limit
    )
    return {
        "tool": "query_top_skills",
        "dataset_tier": dataset_tier,
        "career_category": career_category,
        "items": items,
    }


def query_skill_cooccurrence(
    session: Session,
    dataset_tier: str = "empirical_baseline",
    career_category: Optional[str] = None,
    min_pair_count: int = 2,
    limit: int = 15,
) -> Dict[str, Any]:
    res = get_skill_cooccurrence(
        session,
        dataset_tier=dataset_tier,
        career_category=career_category,
        min_pair_count=min_pair_count,
        limit=limit,
    )
    return {"tool": "query_skill_cooccurrence", **res}


def query_emerging_tech(
    session: Session,
    baseline_tier: str = "empirical_baseline",
    comparison_tier: str = "live_feed",
    min_mentions: int = 2,
    limit: int = 10,
) -> Dict[str, Any]:
    res = get_emerging_technologies(
        session,
        baseline_tier=baseline_tier,
        comparison_tier=comparison_tier,
        min_mentions=min_mentions,
        limit=limit,
    )
    return {"tool": "query_emerging_tech", **res}


def query_role_trends(
    session: Session,
    dataset_tier: str = "empirical_baseline",
) -> Dict[str, Any]:
    res = get_role_and_experience_trends(session, dataset_tier=dataset_tier)
    return {"tool": "query_role_trends", **res}


def query_time_trends(
    session: Session,
    dataset_tier: str = "empirical_baseline",
    granularity: str = "month",
) -> Dict[str, Any]:
    res = get_time_demand_trends(session, dataset_tier=dataset_tier, granularity=granularity)
    return {"tool": "query_time_trends", **res}


def query_macro_indicators(
    session: Session,
    indicator_name: Optional[str] = None,
) -> Dict[str, Any]:
    items = list_macro_indicators(session, indicator_name=indicator_name)
    return {"tool": "query_macro_indicators", "count": len(items), "items": items[:20]}


CONTROLLED_TOOL_REGISTRY: Dict[str, Callable[..., Dict[str, Any]]] = {
    "query_jobs_summary": query_jobs_summary,
    "query_top_skills": query_top_skills,
    "query_skill_cooccurrence": query_skill_cooccurrence,
    "query_emerging_tech": query_emerging_tech,
    "query_role_trends": query_role_trends,
    "query_time_trends": query_time_trends,
    "query_macro_indicators": query_macro_indicators,
}
