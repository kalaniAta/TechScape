"""
TechScape AI: Provider-Agnostic LLM Job Extractor & Audit Logger
================================================================
Extracts structured job attributes from raw titles/descriptions with
Pydantic validation, confidence scores, evidence spans, and DB audit logging.
"""

import abc
import json
import urllib.request
import uuid
from typing import Any, Dict, List, Optional, Tuple

from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from python.ai.normalizers import normalize_job_title, normalize_skill_name
from python.config import get_llm_settings
from python.db.models import AIExtraction
from python.ingestion.schemas import (
    VALID_CAREER_CATEGORIES,
    VALID_CURRENCIES,
    VALID_WORK_MODES,
)
from python.preprocessing.live_parser import (
    classify_career_category,
    classify_seniority,
    classify_work_mode,
    extract_experience_bounds,
    extract_salary_bounds,
    extract_skills_from_text,
    is_strictly_it_job,
)


class ExtractedJobPayload(BaseModel):
    """Strict Pydantic schema for AI-extracted job attributes."""
    job_title: str = Field(..., min_length=2)
    career_category: str
    seniority_level: str = "Mid"
    work_mode: str = "Hybrid"
    experience_min: Optional[float] = Field(default=None, ge=0)
    experience_max: Optional[float] = Field(default=None, ge=0)
    salary_min: Optional[float] = Field(default=None, gt=0)
    salary_max: Optional[float] = Field(default=None, gt=0)
    currency: Optional[str] = None
    skills: List[str] = Field(default_factory=list)
    confidence_score: float = Field(default=0.85, ge=0.0, le=1.0)
    raw_evidence_span: str = Field(default="")

    @field_validator("seniority_level", mode="before")
    @classmethod
    def coerce_seniority(cls, v: Optional[str]) -> str:
        if not v or not isinstance(v, str) or not v.strip():
            return "Mid"
        return v.strip()

    @field_validator("skills", mode="before")
    @classmethod
    def coerce_skills(cls, v) -> List[str]:
        if v is None:
            return []
        if isinstance(v, list):
            return [str(s).strip() for s in v if s is not None and str(s).strip()]
        return []

    @field_validator("raw_evidence_span", mode="before")
    @classmethod
    def coerce_evidence(cls, v) -> str:
        return str(v) if v is not None else ""

    @field_validator("career_category", mode="before")
    @classmethod
    def check_category(cls, v: Optional[str]) -> str:
        if v and isinstance(v, str):
            v_clean = v.strip()
            if v_clean in VALID_CAREER_CATEGORIES:
                return v_clean
            alias_map = {
                "quality assurance": "QA & Test Automation",
                "qa": "QA & Test Automation",
                "testing": "QA & Test Automation",
                "web development": "Software Engineering",
                "mobile development": "Software Engineering",
                "software development": "Software Engineering",
                "it project management": "Management & Business Analysis",
                "project management": "Management & Business Analysis",
                "business analysis": "Management & Business Analysis",
                "data science": "Data & AI / ML",
                "machine learning": "Data & AI / ML",
                "ai": "Data & AI / ML",
                "devops": "Cloud & DevOps",
                "cloud": "Cloud & DevOps",
                "security": "Cyber Security",
                "cybersecurity": "Cyber Security",
                "infrastructure": "IT Systems & Infrastructure",
                "networking": "IT Systems & Infrastructure",
                "ui/ux": "UI/UX & Product Design",
                "design": "UI/UX & Product Design",
            }
            low = v_clean.lower()
            for key, mapped in alias_map.items():
                if key in low:
                    return mapped
            return classify_career_category(v_clean, "")
        return "Software Engineering"

    @field_validator("work_mode", mode="before")
    @classmethod
    def check_work_mode(cls, v: Optional[str]) -> str:
        if not v or not isinstance(v, str) or not v.strip():
            return "Hybrid"
        low = v.strip().lower()
        if "remote" in low:
            return "Remote"
        if "on-site" in low or "onsite" in low or "office" in low:
            return "On-site"
        if "hybrid" in low:
            return "Hybrid"
        return "Hybrid"

    @field_validator("currency", mode="before")
    @classmethod
    def check_currency(cls, v: Optional[str]) -> Optional[str]:
        if v is None or (isinstance(v, str) and not v.strip()):
            return None
        val_upper = str(v).strip().upper()
        if val_upper not in VALID_CURRENCIES:
            return None
        return val_upper


class BaseLLMClient(abc.ABC):
    """Abstract interface for structured job extraction backends."""
    model_version: str = "base-0.0"
    extraction_method: str = "llm"

    @abc.abstractmethod
    def extract(self, raw_title: str, description_text: str) -> ExtractedJobPayload:
        """Extracts structured fields from raw title and description."""
        raise NotImplementedError


class MockLLMClient(BaseLLMClient):
    """Deterministic, offline-safe extractor combining live_parser + normalizers."""
    model_version = "deterministic-hybrid-v1"
    extraction_method = "hybrid"

    def extract(self, raw_title: str, description_text: str) -> ExtractedJobPayload:
        combined = f"{raw_title} {description_text}".strip()
        norm_title = normalize_job_title(raw_title) or raw_title
        category = classify_career_category(raw_title, description_text)
        exp_min, exp_max = extract_experience_bounds(combined)
        seniority = classify_seniority(raw_title, description_text, exp_min)
        work_mode = classify_work_mode(combined)
        sal_min, sal_max, currency, _ = extract_salary_bounds(combined)
        raw_skills = extract_skills_from_text(combined)
        norm_skills = sorted({normalize_skill_name(s_name) for s_name, _ in raw_skills if s_name})

        return ExtractedJobPayload(
            job_title=norm_title,
            career_category=category,
            seniority_level=seniority,
            work_mode=work_mode,
            experience_min=exp_min,
            experience_max=exp_max,
            salary_min=sal_min,
            salary_max=sal_max,
            currency=currency,
            skills=norm_skills,
            confidence_score=0.90 if norm_skills else 0.75,
            raw_evidence_span=combined[:240],
        )


class OpenAICompatibleLLMClient(BaseLLMClient):
    """Optional HTTP client for OpenAI-compatible JSON extraction endpoints."""

    def __init__(
        self,
        api_key: Optional[str] = None,
        endpoint: Optional[str] = None,
        model_version: Optional[str] = None,
    ):
        settings = get_llm_settings()
        self.api_key = api_key or settings.api_key
        self.endpoint = endpoint or settings.endpoint
        self.model_version = model_version or settings.model
        self.extraction_method = "llm"

    def extract(self, raw_title: str, description_text: str) -> ExtractedJobPayload:
        if not self.api_key:
            raise RuntimeError("TECHSCAPE_LLM_API_KEY is not configured.")
        allowed_cats = ", ".join(sorted(VALID_CAREER_CATEGORIES))
        allowed_modes = ", ".join(sorted(VALID_WORK_MODES))
        prompt = (
            "Extract Sri Lankan IT job attributes as valid JSON with keys: "
            "job_title (string), career_category (one of: " + allowed_cats + "), "
            "seniority_level (one of: Intern, Junior, Mid, Senior, Lead), "
            "work_mode (one of: " + allowed_modes + "), "
            "experience_min (number or null), experience_max (number or null), "
            "salary_min (number or null), salary_max (number or null), "
            "currency ('LKR', 'USD', or null), skills (array of strings), "
            "confidence_score (0.0-1.0), raw_evidence_span (string).\n"
            f"Title: {raw_title}\nDescription: {description_text[:2000]}"
        )
        body = json.dumps(
            {
                "model": self.model_version,
                "messages": [{"role": "user", "content": prompt}],
                "response_format": {"type": "json_object"},
                "temperature": 0.0,
            }
        ).encode("utf-8")
        req = urllib.request.Request(
            self.endpoint,
            data=body,
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {self.api_key}",
            },
        )
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        content = data["choices"][0]["message"]["content"]
        return ExtractedJobPayload.model_validate_json(content)


def get_default_llm_client() -> BaseLLMClient:
    """Returns configured LLM client, defaulting to offline-safe MockLLMClient."""
    settings = get_llm_settings()
    if settings.is_live_enabled:
        return OpenAICompatibleLLMClient(
            api_key=settings.api_key,
            endpoint=settings.endpoint,
            model_version=settings.model,
        )
    return MockLLMClient()


def persist_extraction_audit(
    session: Session,
    job_id: str,
    payload: ExtractedJobPayload,
    extraction_method: str,
    model_version: str,
    version_number: int = 1,
) -> AIExtraction:
    """Persists a validated ExtractedJobPayload into the ai_extractions audit table."""
    audit_row = AIExtraction(
        extraction_id=f"ext_{uuid.uuid4().hex[:12]}",
        job_id=job_id,
        version_number=version_number,
        extraction_method=extraction_method,
        model_version=model_version,
        extracted_payload_json=payload.model_dump_json(),
        confidence_score=payload.confidence_score,
        raw_evidence_span=payload.raw_evidence_span,
        review_status="auto_accepted" if payload.confidence_score >= 0.80 else "pending_review",
    )
    session.add(audit_row)
    session.flush()
    return audit_row


def extract_and_audit_job(
    session: Session,
    job_id: str,
    raw_title: str,
    description_text: str,
    version_number: int = 1,
    client: Optional[BaseLLMClient] = None,
) -> AIExtraction:
    """Runs extraction, validates via Pydantic, and persists an AIExtraction audit row."""
    llm = client or get_default_llm_client()
    payload = llm.extract(raw_title, description_text)
    return persist_extraction_audit(
        session=session,
        job_id=job_id,
        payload=payload,
        extraction_method=llm.extraction_method,
        model_version=llm.model_version,
        version_number=version_number,
    )


PROVENANCE_FIELDS = {"job_id", "date_posted", "company", "source", "source_url", "collection_date"}
REPAIRABLE_FIELDS = {
    "job_title",
    "career_category",
    "seniority_level",
    "work_mode",
    "experience_min",
    "experience_max",
    "salary_min",
    "salary_max",
    "currency",
}


def classify_it_relevance(
    raw_title: str,
    description_text: str = "",
    client: Optional[BaseLLMClient] = None,
) -> Tuple[bool, str]:
    """
    Uses a live LLM (when configured) to classify whether a borderline posting
    is a genuine Information Technology (IT) role. Falls back to is_strictly_it_job().
    """
    llm = client or get_default_llm_client()
    if isinstance(llm, OpenAICompatibleLLMClient) and llm.api_key:
        prompt = (
            "Determine whether this Sri Lankan job posting is a genuine Information Technology (IT) "
            "or software/data/cyber/cloud/infrastructure role (not FMCG/factory QA, accounting, or general admin). "
            'Respond ONLY with JSON: {"is_it_role": true or false, "reason": "short explanation"}.\n'
            f"Title: {raw_title}\nDescription: {description_text[:1500]}"
        )
        body = json.dumps(
            {
                "model": llm.model_version,
                "messages": [{"role": "user", "content": prompt}],
                "response_format": {"type": "json_object"},
                "temperature": 0.0,
            }
        ).encode("utf-8")
        req = urllib.request.Request(
            llm.endpoint,
            data=body,
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {llm.api_key}",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=12) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            parsed = json.loads(data["choices"][0]["message"]["content"])
            return bool(parsed.get("is_it_role", False)), str(parsed.get("reason", "llm_classified"))
        except Exception as exc:
            return is_strictly_it_job(raw_title, description_text), f"fallback_after_error:{exc}"

    return is_strictly_it_job(raw_title, description_text), "deterministic_rule"


def repair_failed_record(
    raw_record: Dict[str, Any],
    errors: List[Any],
    client: BaseLLMClient,
) -> Optional[Tuple[Dict[str, Any], ExtractedJobPayload]]:
    """
    Attempts AI repair on a record that failed RawJobIngestionSchema validation,
    strictly enforcing zero-fabrication: provenance errors are never repaired.
    Returns (repaired_record, extracted_payload) or None if unrepairable.
    """
    error_fields = {
        str(getattr(e, "field", None) or (e.get("field") if isinstance(e, dict) else ""))
        for e in errors
    }
    if not error_fields or (error_fields & PROVENANCE_FIELDS):
        return None
    if not error_fields.issubset(REPAIRABLE_FIELDS):
        return None

    raw_title = str(raw_record.get("original_title") or raw_record.get("job_title") or "")
    desc_text = str(
        raw_record.get("description_text")
        or raw_record.get("raw_text")
        or raw_record.get("description")
        or ""
    )
    try:
        payload = client.extract(raw_title, desc_text)
    except Exception:
        return None

    repaired = dict(raw_record)
    if "job_title" in error_fields:
        repaired["job_title"] = payload.job_title
    if "career_category" in error_fields:
        repaired["career_category"] = payload.career_category
    if "seniority_level" in error_fields:
        repaired["seniority_level"] = payload.seniority_level
    if "work_mode" in error_fields:
        repaired["work_mode"] = payload.work_mode
    if "experience_min" in error_fields:
        repaired["experience_min"] = payload.experience_min
    if "experience_max" in error_fields:
        repaired["experience_max"] = payload.experience_max
    if "salary_min" in error_fields:
        repaired["salary_min"] = payload.salary_min
    if "salary_max" in error_fields:
        repaired["salary_max"] = payload.salary_max
    if "currency" in error_fields:
        repaired["currency"] = payload.currency

    return repaired, payload
