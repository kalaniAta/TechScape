"""
TechScape: R-Compatible Snapshot Exporter
=========================================
Exports verified dataset tiers from SQLite into CSV snapshots matching
R/01_import.R's exact column schema, accompanied by snapshot_metadata.json.
"""

import csv
import hashlib
import json
import os
from datetime import datetime, timezone
from typing import Dict, Optional

from sqlalchemy import select
from sqlalchemy.engine import Engine

from python.db.models import Job, JobSkill, MacroIndicator, Skill
from python.db.session import get_engine, get_session

JOB_CSV_COLUMNS = [
    "job_id",
    "source",
    "source_url",
    "collection_date",
    "source_job_id",
    "date_posted",
    "original_title",
    "job_title",
    "career_category",
    "seniority_level",
    "company",
    "location",
    "work_mode",
    "employment_type",
    "original_experience",
    "experience_min",
    "experience_max",
    "original_salary",
    "salary_min",
    "salary_max",
    "currency",
    "is_synthetic",
]

SKILL_CSV_COLUMNS = [
    "job_id",
    "skill_name",
    "skill_category",
    "skill_raw",
    "is_required",
]

MACRO_CSV_COLUMNS = [
    "indicator_id",
    "indicator_name",
    "year",
    "quarter",
    "population_group",
    "value",
    "unit",
    "source",
]


def _sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        while chunk := f.read(65536):
            h.update(chunk)
    return h.hexdigest()


def export_tier_snapshot(
    output_dir: str,
    dataset_tier: str = "empirical_baseline",
    engine: Optional[Engine] = None,
) -> Dict[str, object]:
    """Exports jobs and job_skills for a given dataset_tier to R-compatible CSVs."""
    os.makedirs(output_dir, exist_ok=True)
    eng = engine or get_engine()

    jobs_path = os.path.join(output_dir, "jobs_snapshot.csv")
    skills_path = os.path.join(output_dir, "job_skills_snapshot.csv")
    macro_path = os.path.join(output_dir, "macro_snapshot.csv")
    meta_path = os.path.join(output_dir, "snapshot_metadata.json")

    with get_session(eng) as session:
        jobs = (
            session.execute(
                select(Job).where(Job.dataset_tier == dataset_tier).order_by(Job.job_id)
            )
            .scalars()
            .all()
        )
        job_ids = [j.job_id for j in jobs]

        with open(jobs_path, "w", encoding="utf-8", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=JOB_CSV_COLUMNS)
            writer.writeheader()
            for j in jobs:
                writer.writerow(
                    {
                        "job_id": j.job_id,
                        "source": j.source,
                        "source_url": j.source_url,
                        "collection_date": j.collection_date,
                        "source_job_id": j.source_job_id or "",
                        "date_posted": j.date_posted,
                        "original_title": j.original_title,
                        "job_title": j.job_title,
                        "career_category": j.career_category,
                        "seniority_level": j.seniority_level,
                        "company": j.company,
                        "location": j.location,
                        "work_mode": j.work_mode,
                        "employment_type": j.employment_type,
                        "original_experience": j.original_experience or "",
                        "experience_min": "" if j.experience_min is None else j.experience_min,
                        "experience_max": "" if j.experience_max is None else j.experience_max,
                        "original_salary": j.original_salary or "",
                        "salary_min": "" if j.salary_min is None else j.salary_min,
                        "salary_max": "" if j.salary_max is None else j.salary_max,
                        "currency": j.currency or "",
                        "is_synthetic": "TRUE" if j.is_synthetic else "FALSE",
                    }
                )

        skill_rows = []
        if job_ids:
            skill_rows = session.execute(
                select(JobSkill, Skill)
                .join(Skill, JobSkill.skill_id == Skill.skill_id)
                .where(JobSkill.job_id.in_(job_ids))
                .order_by(JobSkill.job_id, Skill.skill_name)
            ).all()

        with open(skills_path, "w", encoding="utf-8", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=SKILL_CSV_COLUMNS)
            writer.writeheader()
            for js, sk in skill_rows:
                writer.writerow(
                    {
                        "job_id": js.job_id,
                        "skill_name": sk.skill_name,
                        "skill_category": sk.skill_category,
                        "skill_raw": js.skill_raw or sk.skill_name,
                        "is_required": "TRUE" if js.is_required else "FALSE",
                    }
                )

        macro_rows = (
            session.execute(
                select(MacroIndicator).order_by(MacroIndicator.year, MacroIndicator.indicator_id)
            )
            .scalars()
            .all()
        )
        with open(macro_path, "w", encoding="utf-8", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=MACRO_CSV_COLUMNS)
            writer.writeheader()
            for m in macro_rows:
                writer.writerow(
                    {
                        "indicator_id": m.indicator_id,
                        "indicator_name": m.indicator_name,
                        "year": m.year,
                        "quarter": m.quarter or "",
                        "population_group": m.population_group or "",
                        "value": m.value,
                        "unit": m.unit or "",
                        "source": m.source or "",
                    }
                )

    metadata = {
        "dataset_tier": dataset_tier,
        "exported_at_utc": datetime.now(timezone.utc).isoformat(),
        "jobs_count": len(jobs),
        "skills_count": len(skill_rows),
        "macro_count": len(macro_rows),
        "jobs_sha256": _sha256_file(jobs_path),
        "skills_sha256": _sha256_file(skills_path),
        "macro_sha256": _sha256_file(macro_path),
        "jobs_csv": jobs_path,
        "skills_csv": skills_path,
        "macro_csv": macro_path,
    }
    with open(meta_path, "w", encoding="utf-8") as f:
        json.dump(metadata, f, indent=2)

    return metadata
