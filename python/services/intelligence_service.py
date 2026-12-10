"""
TechScape Phase 5: Labour Market Intelligence Service Layer
=========================================================
Provides skill co-occurrence, time-based demand trends, emerging technology
detection, and role/experience trend analytics backed by SQLite.
"""

from collections import Counter, defaultdict
from statistics import median
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy import select
from sqlalchemy.orm import Session

from python.db.models import Job, JobSkill, JobVersion, Skill


def _tier_cond(dataset_tier: str):
    if dataset_tier in ("all", "combined"):
        return Job.dataset_tier.in_(["empirical_baseline", "live_feed"])
    return Job.dataset_tier == dataset_tier


def get_skill_cooccurrence(
    session: Session,
    dataset_tier: str = "empirical_baseline",
    career_category: Optional[str] = None,
    min_pair_count: int = 2,
    limit: int = 25,
) -> Dict[str, Any]:
    """Computes co-occurring skill pairs, support %, and Jaccard similarity."""
    stmt = (
        select(Job.job_id, Skill.skill_name)
        .join(JobSkill, JobSkill.job_id == Job.job_id)
        .join(Skill, Skill.skill_id == JobSkill.skill_id)
        .where(_tier_cond(dataset_tier))
    )
    if career_category:
        stmt = stmt.where(Job.career_category == career_category)

    rows = session.execute(stmt).all()
    job_skills: Dict[str, set] = defaultdict(set)
    for jid, s_name in rows:
        job_skills[jid].add(s_name)

    total_jobs = len(job_skills)
    if total_jobs == 0:
        return {"dataset_tier": dataset_tier, "total_jobs": 0, "pairs": []}

    skill_counts: Counter = Counter()
    pair_counts: Counter = Counter()
    for skills_set in job_skills.values():
        sorted_s = sorted(skills_set)
        for s in sorted_s:
            skill_counts[s] += 1
        for i in range(len(sorted_s)):
            for j in range(i + 1, len(sorted_s)):
                pair_counts[(sorted_s[i], sorted_s[j])] += 1

    results: List[Dict[str, Any]] = []
    for (s_a, s_b), cnt in pair_counts.most_common():
        if cnt < min_pair_count:
            continue
        union_cnt = skill_counts[s_a] + skill_counts[s_b] - cnt
        jaccard = round(cnt / union_cnt, 4) if union_cnt > 0 else 0.0
        results.append(
            {
                "skill_a": s_a,
                "skill_b": s_b,
                "pair_count": cnt,
                "support_pct": round((cnt / total_jobs) * 100, 2),
                "jaccard_similarity": jaccard,
            }
        )
        if len(results) >= limit:
            break

    return {"dataset_tier": dataset_tier, "total_jobs": total_jobs, "pairs": results}


def get_time_demand_trends(
    session: Session,
    dataset_tier: str = "empirical_baseline",
    granularity: str = "month",
) -> Dict[str, Any]:
    """Aggregates posting volume, career mix, and JobVersion change velocity over time."""
    jobs = (
        session.execute(select(Job).where(_tier_cond(dataset_tier)))
        .scalars()
        .all()
    )
    versions = (
        session.execute(
            select(JobVersion)
            .join(Job, Job.job_id == JobVersion.job_id)
            .where(_tier_cond(dataset_tier))
        )
        .scalars()
        .all()
    )

    period_jobs: Dict[str, List[Job]] = defaultdict(list)
    for j in jobs:
        d = (j.date_posted or "")[:7] if granularity == "month" else (j.date_posted or "")[:10]
        if d:
            period_jobs[d].append(j)

    version_counts: Counter = Counter()
    for v in versions:
        if v.captured_at:
            p = v.captured_at.strftime("%Y-%m" if granularity == "month" else "%Y-%m-%d")
            version_counts[p] += 1

    periods = []
    for period in sorted(period_jobs.keys()):
        items = period_jobs[period]
        career_counts = Counter(j.career_category for j in items)
        periods.append(
            {
                "period": period,
                "total_postings": len(items),
                "versions_captured": version_counts.get(period, 0),
                "career_breakdown": dict(career_counts.most_common()),
            }
        )

    return {"dataset_tier": dataset_tier, "granularity": granularity, "periods": periods}


def get_emerging_technologies(
    session: Session,
    baseline_tier: str = "empirical_baseline",
    comparison_tier: str = "live_feed",
    min_mentions: int = 2,
    limit: int = 15,
) -> Dict[str, Any]:
    """Compares skill penetration between comparison_tier and baseline_tier."""

    def _tier_skill_shares(tier: str) -> Tuple[int, Dict[str, int]]:
        total_jobs = len(
            session.execute(select(Job.job_id).where(Job.dataset_tier == tier)).scalars().all()
        )
        rows = session.execute(
            select(Skill.skill_name, Job.job_id)
            .join(JobSkill, JobSkill.skill_id == Skill.skill_id)
            .join(Job, Job.job_id == JobSkill.job_id)
            .where(Job.dataset_tier == tier)
        ).all()
        per_skill_jobs: Dict[str, set] = defaultdict(set)
        for s_name, jid in rows:
            per_skill_jobs[s_name].add(jid)
        return total_jobs, {s: len(jids) for s, jids in per_skill_jobs.items()}

    base_total, base_counts = _tier_skill_shares(baseline_tier)
    comp_total, comp_counts = _tier_skill_shares(comparison_tier)

    sample_warning = None
    if comp_total == 0:
        sample_warning = f"No postings found in '{comparison_tier}'."
    elif comp_total < 30:
        sample_warning = (
            f"Small comparison sample (n={comp_total} in '{comparison_tier}'); "
            "treat percentage deltas as directional only."
        )

    all_skills = set(base_counts.keys()) | set(comp_counts.keys())
    items: List[Dict[str, Any]] = []
    for s in all_skills:
        b_cnt = base_counts.get(s, 0)
        c_cnt = comp_counts.get(s, 0)
        if b_cnt + c_cnt < min_mentions:
            continue
        b_pct = round((b_cnt / base_total) * 100, 2) if base_total > 0 else 0.0
        c_pct = round((c_cnt / comp_total) * 100, 2) if comp_total > 0 else 0.0
        delta = round(c_pct - b_pct, 2)
        status = "emerging" if delta > 1.0 else ("declining" if delta < -1.0 else "stable")
        items.append(
            {
                "skill_name": s,
                "baseline_count": b_cnt,
                "baseline_pct": b_pct,
                "comparison_count": c_cnt,
                "comparison_pct": c_pct,
                "delta_pct": delta,
                "status": status,
            }
        )

    items.sort(key=lambda x: (-x["delta_pct"], -x["comparison_count"], x["skill_name"]))
    return {
        "baseline_tier": baseline_tier,
        "baseline_total_jobs": base_total,
        "comparison_tier": comparison_tier,
        "comparison_total_jobs": comp_total,
        "sample_size_warning": sample_warning,
        "items": items[:limit],
    }


def get_role_and_experience_trends(
    session: Session,
    dataset_tier: str = "empirical_baseline",
) -> Dict[str, Any]:
    """Summarizes career tracks, seniority mix, experience_min, work mode, and LKR medians."""
    jobs = (
        session.execute(select(Job).where(_tier_cond(dataset_tier)))
        .scalars()
        .all()
    )
    grouped: Dict[str, List[Job]] = defaultdict(list)
    for j in jobs:
        grouped[j.career_category].append(j)

    roles: List[Dict[str, Any]] = []
    for cat, items in sorted(grouped.items(), key=lambda kv: -len(kv[1])):
        exps = [j.experience_min for j in items if j.experience_min is not None]
        lkr_mids = [
            (j.salary_min + (j.salary_max or j.salary_min)) / 2.0
            for j in items
            if j.currency == "LKR" and j.salary_min is not None
        ]
        sen_counts = Counter(j.seniority_level for j in items)
        wm_counts = Counter(j.work_mode for j in items)
        roles.append(
            {
                "career_category": cat,
                "total_postings": len(items),
                "avg_experience_min": round(sum(exps) / len(exps), 2) if exps else None,
                "median_experience_min": round(float(median(exps)), 2) if exps else None,
                "median_lkr_salary": round(float(median(lkr_mids)), 2) if lkr_mids else None,
                "seniority_breakdown": dict(sen_counts),
                "work_mode_breakdown": dict(wm_counts),
            }
        )

    return {"dataset_tier": dataset_tier, "total_jobs": len(jobs), "roles": roles}
