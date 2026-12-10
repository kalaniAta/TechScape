"""
TechScape AI: Deterministic Skill & Job-Title Normalization
============================================================
Standardizes heterogeneous skill aliases and Sri Lankan IT job titles
while preserving original raw strings for provenance.
"""

import re
from typing import Dict

SKILL_ALIAS_MAP: Dict[str, str] = {
    "k8s": "Kubernetes",
    "kube": "Kubernetes",
    "nodejs": "Node.js",
    "node": "Node.js",
    "node js": "Node.js",
    "reactjs": "React",
    "react.js": "React",
    "vuejs": "Vue.js",
    "vue": "Vue.js",
    "nextjs": "Next.js",
    "postgres": "PostgreSQL",
    "postgresql": "PostgreSQL",
    "mongo": "MongoDB",
    "mssql": "SQL Server",
    "js": "JavaScript",
    "ecmascript": "JavaScript",
    "ts": "TypeScript",
    "py": "Python",
    "python3": "Python",
    "golang": "Go",
    "aws cloud": "AWS",
    "amazon web services": "AWS",
    "google cloud": "GCP",
    "google cloud platform": "GCP",
    "azure cloud": "Azure",
    "dotnet": ".NET",
    ".net core": ".NET Core",
    "csharp": "C#",
    "c sharp": "C#",
    "springboot": "Spring Boot",
    "spring-boot": "Spring Boot",
    "ci/cd": "CI/CD",
    "cicd": "CI/CD",
    "powerbi": "Power BI",
    "scikit learn": "Scikit-Learn",
    "sklearn": "Scikit-Learn",
    "genai": "Generative AI",
    "llm": "LLMs",
    "llms": "LLMs",
}

_TITLE_NOISE_PREFIX = re.compile(
    r"^(?:urgent|hiring|immediate|wanted|vacancy\s+for)\s*[:\-–—]?\s*",
    re.IGNORECASE,
)
_TITLE_LOCATION_SUFFIX = re.compile(
    r"\s*[\-–—|,]\s*(?:colombo|kandy|galle|sri\s+lanka|remote|hybrid|on-?site)\s*$",
    re.IGNORECASE,
)
_ABBREV_PATTERNS = [
    (re.compile(r"\bsr\.?(?=\s|$)", re.IGNORECASE), "Senior"),
    (re.compile(r"\bjr\.?(?=\s|$)", re.IGNORECASE), "Junior"),
    (re.compile(r"\bsse\b", re.IGNORECASE), "Senior Software Engineer"),
    (re.compile(r"\bse\b", re.IGNORECASE), "Software Engineer"),
    (re.compile(r"\base\b", re.IGNORECASE), "Associate Software Engineer"),
    (re.compile(r"\bba\b", re.IGNORECASE), "Business Analyst"),
    (re.compile(r"\bpm\b", re.IGNORECASE), "Project Manager"),
]


def normalize_skill_name(raw_skill: str) -> str:
    """Maps known skill aliases to canonical TechScape taxonomy names."""
    cleaned = " ".join((raw_skill or "").strip().split())
    if not cleaned:
        return ""
    key = cleaned.lower()
    return SKILL_ALIAS_MAP.get(key, cleaned)


def normalize_job_title(raw_title: str) -> str:
    """Cleans noise prefixes/suffixes and expands common Sri Lankan IT title abbreviations."""
    title = " ".join((raw_title or "").strip().split())
    if not title:
        return ""
    title = _TITLE_NOISE_PREFIX.sub("", title)
    title = _TITLE_LOCATION_SUFFIX.sub("", title)
    # Strip trailing parenthetical stack/location tags if they aren't the whole title
    stripped = re.sub(r"\s*\([^)]{1,40}\)\s*$", "", title).strip()
    if len(stripped) >= 3:
        title = stripped
    for pat, repl in _ABBREV_PATTERNS:
        title = pat.sub(repl, title)
    return " ".join(title.split())
