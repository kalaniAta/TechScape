"""
TechScape AI: Extraction Accuracy Evaluator
===========================================
Benchmarks deterministic/LLM extractors against the frozen n=80
empirical baseline (data/real_sample/) without mutating baseline data.
"""

import argparse
import csv
import os
from typing import Dict, Optional, Set

from python.ai.llm_extractor import BaseLLMClient, MockLLMClient
from python.ai.normalizers import normalize_skill_name

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
DEFAULT_JOBS_CSV = os.path.join(PROJECT_ROOT, "data", "real_sample", "jobs_real_sample.csv")
DEFAULT_SKILLS_CSV = os.path.join(PROJECT_ROOT, "data", "real_sample", "job_skills_real_sample.csv")


def evaluate_against_empirical_baseline(
    client: Optional[BaseLLMClient] = None,
    jobs_csv: str = DEFAULT_JOBS_CSV,
    skills_csv: str = DEFAULT_SKILLS_CSV,
) -> Dict[str, float]:
    """Evaluates category, seniority, and skill extraction metrics against n=80 ground truth."""
    extractor = client or MockLLMClient()

    with open(jobs_csv, "r", encoding="utf-8") as f:
        jobs = list(csv.DictReader(f))

    gold_skills: Dict[str, Set[str]] = {}
    with open(skills_csv, "r", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            jid = row["job_id"].strip()
            s_norm = normalize_skill_name(row["skill_name"]).lower()
            if s_norm:
                gold_skills.setdefault(jid, set()).add(s_norm)

    cat_correct = 0
    sen_correct = 0
    tp = fp = fn = 0

    for j in jobs:
        jid = j["job_id"].strip()
        raw_title = j.get("original_title") or j.get("job_title", "")
        pseudo_desc = " ".join(
            [
                j.get("original_experience") or "",
                j.get("original_salary") or "",
                j.get("work_mode") or "",
                " ".join(sorted(gold_skills.get(jid, set()))),
            ]
        )
        pred = extractor.extract(raw_title, pseudo_desc)
        if pred.career_category == j.get("career_category"):
            cat_correct += 1
        if pred.seniority_level == j.get("seniority_level"):
            sen_correct += 1

        pred_set = {normalize_skill_name(s).lower() for s in pred.skills if s}
        gold_set = gold_skills.get(jid, set())
        tp += len(pred_set & gold_set)
        fp += len(pred_set - gold_set)
        fn += len(gold_set - pred_set)

    n = max(len(jobs), 1)
    precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
    f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0

    return {
        "sample_size": float(len(jobs)),
        "career_category_accuracy": round(cat_correct / n, 4),
        "seniority_accuracy": round(sen_correct / n, 4),
        "skill_precision": round(precision, 4),
        "skill_recall": round(recall, 4),
        "skill_f1": round(f1, 4),
    }


if __name__ == "__main__":
    from python.ai.llm_extractor import OpenAICompatibleLLMClient

    parser = argparse.ArgumentParser(description="Evaluate TechScape extraction against n=80 baseline")
    parser.add_argument(
        "--method",
        choices=["deterministic", "llm"],
        default="deterministic",
        help="Extraction method to evaluate (default: deterministic)",
    )
    args = parser.parse_args()
    selected_client = OpenAICompatibleLLMClient() if args.method == "llm" else MockLLMClient()
    metrics = evaluate_against_empirical_baseline(client=selected_client)
    print(f"=== TechScape AI Extraction Benchmark ({args.method}, n=80 Empirical Baseline) ===")
    for k, v in metrics.items():
        print(f"  {k}: {v}")
